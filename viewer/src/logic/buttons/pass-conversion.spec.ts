import Engine, { Booster, Building, Command, Faction, PlayerEnum, Resource, Round } from "@gaia-project/engine";
import { expect } from "chai";
import { passWithBalTaksConversion } from "../pass-conversion";
import { passButton } from "./pass";
import type { CommandController } from "./types";

const setup = `init 2 randomSeed
p1 faction terrans
p2 faction baltaks
p1 build m -4x2
p2 build m -4x0
p2 build m -1x-3
p1 build m -1x2
p2 booster booster4
p1 booster booster3
p1 pass booster5`;

function game() {
  const engine = new Engine(Engine.parseMoves(setup));
  const player = engine.player(PlayerEnum.Player2);
  return { engine, player };
}

const controller = { analysisMode: true, autoChargePreference: () => "ask" } as CommandController;

function button(engine: Engine) {
  const player = engine.player(PlayerEnum.Player2);
  return passButton(controller, engine, player, {
    name: Command.Pass,
    player: PlayerEnum.Player2,
    data: { boosters: ["booster3"] },
  } as Parameters<typeof passButton>[3]);
}

describe("Bal T'aks viewer pass composition", () => {
  it("converts every available former and leaves the booster choice and confirmation intact", () => {
    const { engine, player } = game();
    player.data.gaiaformers = 3;
    const pick = button(engine);
    expect(pick.command).to.equal("spend 3gf for 3q. pass");
    expect(pick.buttons[0].command).to.equal("booster3");
    expect(pick.buttons[0].buttons[0].command).to.equal("");
    const before = player.data.qics;
    engine.move(`baltaks ${pick.command} ${pick.buttons[0].command}`);
    expect(player.data.qics).to.equal(before + 4); // 3 from conversion, 1 from next-round income
    expect(player.data.gaiaformersInGaia).to.equal(0); // round transition returns the converted formers
    expect(player.data.gaiaformersUsedForOther).to.equal(0);
  });

  it("converts only available formers, not those deployed, in Gaia or used for asteroids", () => {
    const { engine, player } = game();
    player.data.gaiaformers = 5;
    player.data.buildings[Building.GaiaFormer] = 1;
    player.data.gaiaformersInGaia = 1;
    player.data.gaiaformersUsedForAsteroid = 1;
    expect(player.data.getResources(Resource.GaiaFormer)).to.equal(2);
    expect(button(engine).command).to.equal("spend 2gf for 2q. pass");
    player.data.gaiaformersInGaia = 3;
    expect(button(engine).command).to.equal("pass");
    expect(button(engine).warning?.body.map((w) => w.message)).to.not.include("Gaiaformers are not yet converted.");
    expect(button(engine).warning?.body.some((w) => w.message.startsWith("Special action is not yet used:"))).to.equal(
      true
    );
  });

  it("does not repeat queued free-action conversions in a partial turn", () => {
    const { engine, player } = game();
    player.data.gaiaformers = 3;
    engine.move("baltaks spend 1gf for 1q. up sci");
    expect(player.data.gaiaformersUsedForOther).to.equal(1);
    expect(button(engine).command).to.equal("spend 2gf for 2q. pass");
    // A partial turn is not a second move: the viewer resubmits the entire draft, including the
    // chosen free action, to a clean engine. Only the two unspent formers belong in the new prefix.
    const fresh = game();
    fresh.player.data.gaiaformers = 3;
    const beforeQ = fresh.player.data.qics;
    fresh.engine.move(`baltaks spend 1gf for 1q. ${button(engine).command} booster3`);
    expect(fresh.engine.moveHistory.some((move) => move.includes("spend 2gf for 2q. pass booster3"))).to.equal(true);
    expect(fresh.player.data.qics).to.equal(beforeQ + 4); // 3 converted and 1 from next-round income
    expect(fresh.player.data.gaiaformersUsedForOther).to.equal(0);
  });

  it("leaves other factions and zero-available Bal T'aks untouched", () => {
    const { engine, player } = game();
    player.data.gaiaformersInGaia = player.data.gaiaformers;
    expect(button(engine).command).to.equal("pass");
    player.faction = Faction.Terrans;
    player.data.gaiaformersInGaia = 0;
    expect(button(engine).command).to.equal("pass");
  });

  it("keeps the Lost Fleet former booster score and returns converted formers after Gaia phase", () => {
    const { engine, player } = game();
    player.getRoundBooster(Booster.LostFleetFormer);
    player.data.gaiaformers = 3;
    player.data.gaiaformersUsedForAsteroid = 1;
    const beforeVp = player.data.victoryPoints;
    const beforeQ = player.data.qics;
    const pass = passWithBalTaksConversion(player, "pass booster3");
    expect(pass).to.equal("spend 2gf for 2q. pass booster3");
    engine.move(`baltaks ${pass}`);
    expect(player.data.victoryPoints - beforeVp).to.equal(6);
    expect(player.data.qics).to.be.greaterThan(beforeQ);
    expect(player.data.gaiaformersInGaia).to.equal(0);
    expect(player.data.gaiaformersUsedForOther).to.equal(0);
  });

  it("composes an explicit move from a pre-fix saved game without rewriting its prior pass history", () => {
    const original = game().engine;
    const saved = JSON.parse(JSON.stringify(original));
    saved.version = "4.17.14";
    const engine = Engine.fromData(saved);
    const player = engine.player(PlayerEnum.Player2);
    const history = [...engine.moveHistory];
    expect(passWithBalTaksConversion(player, "pass booster3")).to.equal("spend 1gf for 1q. pass booster3");
    expect(engine.moveHistory).to.deep.equal(history);
  });

  it("does not reinterpret historical Bal T'aks pass moves without a conversion", () => {
    const { engine, player } = game();
    const oldPass = "baltaks pass booster3";
    engine.move(oldPass);
    expect(engine.moveHistory.some((move) => move.startsWith(oldPass))).to.equal(true);
    const replay = new Engine([...Engine.parseMoves(setup), oldPass]);
    expect(replay.player(PlayerEnum.Player2).data.qics).to.equal(player.data.qics);
    expect(replay.player(PlayerEnum.Player2).data.gaiaformersInGaia).to.equal(0);
  });

  it("uses the same explicit conversion before final-round pass without a booster", () => {
    const { engine, player } = game();
    engine.round = Round.LastRound;
    player.data.gaiaformers = 2;
    const pass = passButton(controller, engine, player, {
      name: Command.Pass,
      player: PlayerEnum.Player2,
      data: { boosters: [] },
    } as Parameters<typeof passButton>[3]);
    expect(pass.command).to.equal("spend 2gf for 2q. pass");
    expect(pass.buttons[0].command).to.equal("");
    expect(passWithBalTaksConversion(player, "pass")).to.equal(pass.command);
  });
});
