import { expect } from "chai";
import Engine, { AuctionVariant } from "./src/engine";
import { Command, Phase, Round } from "./src/enums";
import { finishExhaustedRound } from "./src/move/phase";
import { applyAiAction, parseAiHint, pendingAiAction, replay } from "./wrapper";

function handicap(randomFactions: boolean): Engine {
  const game = new Engine(["init 3 ai-handicap-seed"], { auction: AuctionVariant.AiHandicap, randomFactions });
  game.generateAvailableCommandsIfNeeded();
  if (!randomFactions) {
    for (let seat = 0; seat < 3; seat++) {
      expect(game.availableCommands[0].name).equals(Command.ChooseFaction);
      game.move(`p${seat + 1} faction ${game.availableCommands[0].data[0]}`);
      game.generateAvailableCommandsIfNeeded();
    }
  }
  return game;
}

describe("AI faction handicaps", () => {
  for (const random of [false, true]) {
    it(`assigns ${random ? "random" : "picked"} factions, validates and replays the handicap`, async () => {
      const game = handicap(random);
      expect(game.phase).equals(Phase.SetupHandicap);
      expect(game.setup).has.length(3);
      expect(game.players.map((pl) => pl.faction)).deep.equals(game.setup);
      expect(game.players.map((pl) => pl.data.bid)).deep.equals([0, 0, 0]);
      expect(game.availableCommands).deep.equals([
        { name: Command.SetHandicap, player: 0, data: { factions: game.setup } },
      ]);
      if (random) expect(game.moveHistory).has.length(1);
      const pairs = game.setup.map((f, index) => `${f} ${[0, 4, 17][index]}`);
      for (const invalid of [
        pairs.slice(1).join(" "),
        `${game.setup[0]} -1 ${pairs.slice(1).join(" ")}`,
        `${game.setup[0]} 101 ${pairs.slice(1).join(" ")}`,
        `${game.setup[0]} 2.5 ${pairs.slice(1).join(" ")}`,
        `${game.setup[0]} 1 ${game.setup[0]} 2 ${pairs[2]}`,
      ]) {
        expect(() => game.move(`p1 setHandicap ${invalid}`)).to.throw();
      }
      game.move(`${random ? "setHandicap" : "p1 setHandicap"} ${pairs.join(" ")}`);
      game.generateAvailableCommandsIfNeeded();
      expect(game.phase).equals(Phase.SetupBuilding);
      expect(game.players.map((pl) => pl.data.bid)).deep.equals([0, 4, 17]);
      expect(game.moveHistory.some((line) => line.includes("setHandicap"))).equals(true);
      const restored = await replay(game);
      expect(restored.phase).equals(game.phase);
      expect(restored.setup).deep.equals(game.setup);
      expect(restored.players.map((pl) => pl.data.bid)).deep.equals([0, 4, 17]);

      // The ordinary final-scoring path (not an upfront charge) subtracts each stored bid.
      game.round = Round.LastRound;
      game.phase = Phase.RoundMove;
      game.turnOrder = [];
      game.passedPlayers = game.players.map((pl) => pl.player);
      const before = game.players.map((pl) => pl.data.victoryPoints);
      expect(finishExhaustedRound(game)).equals(true);
      expect(game.phase).equals(Phase.EndGame);
      // Final research/resources/scoring may add points, but the bid is logged as a VP deduction.
      for (const bid of [4, 17]) {
        expect(game.advancedLog.some((entry) => entry.changes?.[Command.Bid]?.vp === -bid)).equals(true);
      }
      expect(before).has.length(3);
    });
  }

  it("passes a full, stripped synthetic state and applies normalized AI valuations", () => {
    const game = handicap(true);
    const action = pendingAiAction(JSON.parse(JSON.stringify(game)));
    expect(action.kind).equals("apply");
    expect(action.key).equals(`handicap:${game.setup.join(",")}`);
    expect(action.state.phase).equals(Phase.SetupSilentBid);
    expect(action.state.setup).deep.equals(game.setup);
    expect(action.state.tiles).deep.equals(JSON.parse(JSON.stringify(game.tiles)));
    expect(action.state.map).deep.equals(JSON.parse(JSON.stringify(game.map)));
    expect(action.state.availableCommands[0].data.bids[0].bid).has.length(101);
    expect(action.state).not.equals(game);
    expect(applyAiAction(game, ["nonsense"])).equals(null);
    const result = applyAiAction(game, [
      "nonsense",
      `p1 silentBid ${game.setup.map((f, i) => `${f} ${[12, 19, 150][i]}`).join(" ")}`,
    ]);
    expect(result.phase).equals(Phase.SetupBuilding);
    expect(result.players.map((pl) => pl.data.bid)).deep.equals([0, 7, 100]);
  });

  it("returns safe hints in sealed and classic auctions", () => {
    const silent = new Engine(
      [
        "init 3 ai-hint",
        "p1 banFaction terrans",
        "p2 banFaction lantids",
        "p3 banFaction hadsch-hallas",
        "p1 faction itars",
        "p2 faction xenos",
        "p3 faction taklons",
        "p2 silentBid itars 10 xenos 8 taklons 2",
      ],
      { auction: AuctionVariant.Silent }
    );
    const pending = pendingAiAction(silent);
    expect(pending.kind).equals("hint");
    expect(pending.state.moveHistory.join(" ")).not.includes("itars 10 xenos 8");
    expect(
      pending.state.silentAuctionBids.filter((bid) => bid.player === 1).every((bid) => bid.max === undefined)
    ).equals(true);
    expect(parseAiHint(silent, [`silentBid itars 4 xenos 0 taklons 8`])).deep.equals({
      mode: "silent",
      unit: "vp",
      bids: { itars: 4, xenos: 0, taklons: 8 },
    });
    const classic = new Engine(["init 3 classic-hint", "p1 faction itars", "p2 faction xenos", "p3 faction taklons"], {
      auction: AuctionVariant.ChooseBid,
    });
    const action = pendingAiAction(classic);
    expect(action.kind).equals("hint");
    expect(action.state.phase).equals(Phase.SetupSilentBid);
    expect(action.state.availableCommands[0].name).equals(Command.SilentBid);
    expect(parseAiHint(classic, ["not a bid"])).equals(null);
    expect(pendingAiAction(handicap(true)).kind).equals("apply");
    const ordinary = new Engine(["init 3 ordinary-hint"], {});
    expect(pendingAiAction(ordinary)).equals(null);
  });

  it("provides a preference-split hint with its budget", () => {
    const game = new Engine(
      [
        "init 4 split-hint",
        "p1 faction itars",
        "p2 faction taklons",
        "p3 faction xenos",
        "p4 faction terrans",
        "p2 preferenceBid itars 10 taklons 10 xenos 10 terrans 10",
      ],
      { auction: AuctionVariant.PreferenceSplit, auctionBudget: 40 }
    );
    const action = pendingAiAction(game);
    expect(action.key).equals(`preference-split:${game.setup.join(",")}:40`);
    expect(action.state.moveHistory.join(" ")).not.includes("itars 10 taklons 10");
    expect(parseAiHint(game, ["p1 preferenceBid itars 20 taklons 12 xenos 6 terrans 2"])).deep.equals({
      mode: "preference-split",
      unit: "points",
      budget: 40,
      bids: { itars: 20, taklons: 12, xenos: 6, terrans: 2 },
    });
    expect(parseAiHint(game, ["preferenceBid itars 20"])).equals(null);
  });

  it("normalizes redundant trailing endturn in recorded moveHistory and replays identically", () => {
    const game = new Engine(["init 2 endturn-log-test", "p1 faction terrans", "p2 faction xenos"]);
    while (game.phase !== Phase.RoundMove) {
      game.generateAvailableCommandsIfNeeded();
      const cmd = game.availableCommands[0];
      const actor = game.player(game.playerToMove).faction ?? `p${game.playerToMove + 1}`;
      if (cmd.name === Command.Build) {
        game.move(`${actor} build ${cmd.data.buildings[0].building} ${cmd.data.buildings[0].coordinates}`);
      } else if (cmd.name === Command.ChooseRoundBooster) {
        game.move(`${actor} booster ${cmd.data.boosters[0]}`);
      } else {
        throw new Error(`Unexpected setup command ${cmd.name}`);
      }
    }
    const before = game.moveHistory.length;
    game.move("terrans up nav. endturn");
    const recorded = game.moveHistory[before];
    expect(recorded).not.includes("endturn");
    expect(recorded).to.match(/\.$/);
    const replayed = new Engine(game.moveHistory, game.options);
    expect(replayed.moveHistory).deep.equals(game.moveHistory);
    expect(replayed.playerToMove).equals(game.playerToMove);
  });
});
