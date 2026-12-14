import { expect } from "chai";
import finishedGame from "./fixtures/Beta-2.json";
import Engine from "./src/engine";
import { Command } from "./src/enums";
import lostFleetHistory from "./src/fuzz/known-issues/base-001-taklons-roundincome-double-brainstone.json";
import { undoPosition } from "./src/multiplayer-undo";
import { automove, canUndoMove, currentPlayer, dropPlayer, logLength, move, replay } from "./wrapper";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

async function reversible(before: Engine, command: string, seat: number): Promise<Engine> {
  const original = undoPosition(before);
  const after = move(clone(before), command, seat);
  expect(logLength(after), command).to.be.greaterThan(logLength(before));
  expect(canUndoMove(before, after, seat), command).to.equal(true);
  expect(canUndoMove(clone(before), clone(after), seat), `${command} after JSON transport`).to.equal(true);
  const restored = await replay(clone(after), { to: logLength(before) });
  expect(undoPosition(restored), command).to.deep.equal(original);
  expect(undoPosition(before), `${command} did not mutate before`).to.deep.equal(original);
  return after;
}

const standard = Engine.parseMoves(`
  init 2 randomSeed
  p1 faction terrans
  p2 faction bescods
  p1 build m -1x2
  p2 build m -1x-1
  p2 build m 3x-2
  p1 build m -4x2
  p2 booster booster3
  p1 booster booster7
  p1 up gaia.
  p2 build ts -1x-1.
  p1 build m -1x0.
  p2 charge 2pw
`);

const concurrentSetup = [
  "init 4 concurrent-charge-test",
  "p1 faction terrans",
  "p2 faction nevlas",
  "p3 faction firaks",
  "p4 faction hadsch-hallas",
  "p1 build m 8A2",
  "p2 build m 8B1",
  "p3 build m 8B3",
  "p4 build m 7B5",
  "p4 build m 1A2",
  "p3 build m 7A4",
  "p2 build m 5A2",
  "p1 build m 4A4",
  "p4 booster booster2",
  "p3 booster booster4",
  "p2 booster booster5",
  "p1 booster booster6",
  "hadsch-hallas income 2t",
];

describe("multiplayer undo across real action families", () => {
  it("restores power actions and upgrades that award tech without losing any state", async () => {
    await reversible(new Engine(standard.slice(0, 10)), "p2 build ts -1x-1.", 1);
    await reversible(new Engine(standard), "p2 burn 3. action power7. endturn", 1);
    const techHistory = Engine.parseMoves(`
      init 2 randomSeed
      p1 faction bescods
      p2 faction hadsch-hallas
      p1 build m 3x-2
      p2 build m -2x-4
      p2 build m -5x0
      p1 build m -2x-5
      p2 booster booster4
      p1 booster booster3
      p1 build ts -2x-5.
      p2 charge 1pw
    `);
    await reversible(new Engine(techHistory), "p2 build ts -2x-4.", 1);
    await reversible(
      new Engine([...techHistory, "p2 build ts -2x-4.", "p1 charge 2pw"]),
      "p1 build lab -2x-5. tech nav. up nav.",
      0
    );
  });

  it("restores real federation formation and its satellite/award bookkeeping", async () => {
    const { moves, options } = lostFleetHistory;
    await reversible(new Engine(moves.slice(0, 71), options), moves[71], 1);
  });

  it("restores Lost Fleet exploration, artifact decisions, spaceship actions, and specials", async () => {
    const { moves, options } = lostFleetHistory;
    for (const [index, seat] of [
      [11, 0],
      [14, 0],
      [15, 1],
      [21, 2],
      [31, 2],
      [32, 0],
      [43, 0],
      [69, 2],
    ] as [number, number][]) {
      // Each prefix is a real independently replayable position, preceding the known late-round regression.
      await reversible(new Engine(moves.slice(0, index), options), moves[index], seat);
    }
  });

  it("rejects a three-player handoff when an uninvolved third seat is dropped", async () => {
    const { moves, options } = lostFleetHistory;
    const healthy = new Engine(moves.slice(0, 11), options);
    const command = moves[11]; // seat 0 explores, then hands off to seat 1
    const healthyAfter = await reversible(healthy, command, 0);
    const before = await dropPlayer(clone(healthy), 2);
    expect(before.ended).to.equal(false);
    expect(currentPlayer(before)).to.equal(0);
    const after = move(clone(before), command, 0);
    expect(currentPlayer(after)).to.equal(1);
    expect(after.players[2].dropped).to.equal(true);
    expect(canUndoMove(before, after, 0)).to.equal(false);
    expect(canUndoMove(clone(before), clone(after), 0)).to.equal(false);
    // Reject changes in either direction too, not only a persistently dropped roster.
    expect(canUndoMove(healthy, after, 0)).to.equal(false);
    expect(canUndoMove(before, healthyAfter, 0)).to.equal(false);
  });

  it("permits an owned handoff with independent pending charges, but not a later opponent decision", async () => {
    const before = new Engine(concurrentSetup, { concurrentCharges: true });
    before.players.forEach((player) => {
      player.settings.autoChargePower = "ask";
    });
    const after = await reversible(before, "terrans build ts 8A2.", 0);
    expect(currentPlayer(after)).to.deep.equal([1, 3]);
    const engine = Engine.fromData(clone(after));
    const command = engine.findAvailableCommand(1, Command.ChargePower);
    const decided = move(clone(after), `p2 decline ${command.data.offers[0].offer} @${command.data.requestId}`, 1);
    expect(logLength(decided)).to.be.greaterThan(logLength(after));
    expect(canUndoMove(before, decided, 0)).to.equal(false);
  });

  it("refuses an actual ended game and a real private Automa draw", async () => {
    const before = new Engine(standard.slice(0, 2));
    const ended = await dropPlayer(clone(before), 0);
    expect(ended.ended).to.equal(true);
    expect(canUndoMove(before, ended, 0)).to.equal(false);
    // This is a real completed six-round fixture, not a state with `ended` patched in by the test.
    const completed = Engine.fromData(clone(finishedGame) as any);
    expect(completed.ended).to.equal(true);
    expect(canUndoMove(completed, completed, 0)).to.equal(false);

    const solo = new Engine(["init 1 solo-regression"], {
      automaFaction: "taklons" as any,
      automaSeed: "private-regression-seed",
      automaDifficulty: "automa",
    });
    solo.move("p1 faction hadsch-hallas");
    automove(solo);
    // Set up the board through legal commands, never by injecting a deck or altering the turn/phase.
    while (!solo.round) {
      solo.generateAvailableCommands();
      const available = solo.availableCommands[0];
      if (available.name === Command.Build) {
        const build = available.data.buildings[0];
        solo.move(`p1 build ${build.building} ${build.coordinates}`);
      } else if (available.name === Command.ChooseRoundBooster) {
        solo.move(`p1 booster ${available.data.boosters[0]}`);
      } else throw new Error(`Unexpected solo setup ${available.name}`);
      // The setup progression/automa draw is driven through ordinary automatic moves.
      automove(solo);
    }
    const afterDraw = move(clone(solo), "p1 up nav.", 0);
    expect(afterDraw.moveHistory.slice(logLength(solo)).some((entry) => /automa \d+,\d+/.test(entry))).to.equal(true);
    expect(afterDraw.automa.deck).to.have.length.lessThan(solo.automa.deck.length);
    expect(canUndoMove(solo, afterDraw, 0)).to.equal(false);
  });
});
