import { expect } from "chai";
import { PlayerEnum } from ".";
import Beta2 from "./fixtures/Beta-2.json";
import Engine, { AuctionVariant } from "./src/engine";
import { Command, Faction, Phase } from "./src/enums";
import { factionVariantBoard } from "./src/faction-boards";
import {
  analysisMove,
  automove,
  canLaunchAnalysisMode,
  createAnalysis,
  init,
  move,
  moveAI,
  playerSettings,
  replay,
  setPlayerSettings,
  toSave,
} from "./wrapper";

describe("wrapper", () => {
  it("only enables independent charges when selected in setup", async () => {
    const standard = await init(4, [], {}, "charge-option-default");
    const disabled = await init(4, [], { concurrentCharges: false }, "charge-option-off");
    const enabled = await init(4, [], { concurrentCharges: true }, "charge-option-on");

    expect(standard.options.concurrentCharges).not.to.equal(true);
    expect(disabled.options.concurrentCharges).to.equal(false);
    expect(enabled.options.concurrentCharges).to.equal(true);
  });

  describe("automove", () => {
    describe("Tinkeroids tile choices", () => {
      const roundOne = () =>
        new Engine(
          Engine.parseMoves(`
            init 2 dropped-tinkeroids
            p1 faction tinkeroids
            p2 faction terrans
            terrans build m 4A6
            terrans build m 1B5
            tinkeroids build PI IS2
            terrans booster booster5
            tinkeroids booster booster6
          `),
          { lostFleet: true }
        );

      it("lets a dropped Tinkeroids player choose a tile and pass in every round", () => {
        let engine = roundOne();
        engine.players[0].dropped = true;
        setPlayerSettings(engine, 1, { autoIncome: true });
        automove(engine);

        for (let round = 1; round <= 6; round++) {
          expect(engine.round).to.equal(round);
          expect(engine.phase).to.equal(Phase.RoundMove);
          expect(engine.playerToMove).to.equal(PlayerEnum.Player2);
          expect(engine.passedPlayers).to.deep.equal([PlayerEnum.Player1]);
          const pass = engine.findAvailableCommand(PlayerEnum.Player2, Command.Pass);
          const booster = pass.data.boosters[0];
          engine = move(JSON.parse(JSON.stringify(engine)), `terrans pass${booster ? ` ${booster}` : ""}`, 1);
        }

        expect(engine.ended).to.equal(true);
        const choices = engine.moveHistory.filter((move) => move.startsWith("tinkeroids chooseTinkeringTile "));
        expect(choices).to.have.length(6);
        expect(new Set(choices.map((move) => move.split(/[ .]/)[2])).size).to.equal(6);
      });

      it("leaves the tinkering tile choice to an active player", () => {
        const engine = roundOne();
        const moves = [...engine.moveHistory];
        automove(engine);

        expect(engine.moveHistory).to.deep.equal(moves);
        expect(engine.findAvailableCommand(PlayerEnum.Player1, Command.ChooseTinkeringTile)).to.not.equal(undefined);
      });
    });

    it("should automatically charge 1pw", () => {
      const moves = Engine.parseMoves(`
        init 2 randomSeed
        p1 faction terrans
        p2 faction nevlas
        terrans build m -1x2
        nevlas build m -1x0
        nevlas build m 0x-4
        terrans build m -4x-1
        nevlas booster booster7
        terrans booster booster3
        terrans build ts -1x2.
      `);

      const engine = new Engine(moves);

      automove(engine);

      expect(engine.moveHistory.length).to.equal(moves.length + 1);
      expect(engine.moveHistory.slice(-1).pop()).to.equal("nevlas charge 1pw (2/4/0/0 ⇒ 1/5/0/0)");
    });

    it("should not automatically charge 2pw", () => {
      const engine = new Engine(moves2pw);

      expect(engine.moveHistory.length).to.equal(moves2pw.length);
    });

    it("should automatically charge 2pw when the setting is set", () => {
      const engine = new Engine(moves2pw.slice(0, 5));

      setPlayerSettings(engine, 0, { autoCharge: "2" });

      engine.loadMoves(moves2pw.slice(5));

      automove(engine);

      expect(engine.moveHistory.length).to.equal(moves2pw.length + 1);
      expect(engine.moveHistory.slice(-1).pop()).to.equal("terrans charge 2pw (4/4/0/0 ⇒ 2/6/0/0)");
    });

    it("should automatically decline 2pw when the setting is set to 0", () => {
      const engine = new Engine(moves2pw.slice(0, 5));

      setPlayerSettings(engine, 0, { autoCharge: "decline-cost" });

      engine.loadMoves(moves2pw.slice(5));

      automove(engine);

      expect(engine.moveHistory.length).to.equal(moves2pw.length + 1);
      expect(engine.moveHistory.slice(-1).pop()).to.equal("terrans decline 2pw");
    });

    it("should be able to automatically charge 2 pw and move brainstone at the same time with correct settings", () => {
      const engine = new Engine(move2pwAndBrainstone);

      setPlayerSettings(engine, 0, { autoCharge: "2", autoBrainstone: true });

      automove(engine);

      expect(engine.moveHistory.length).to.equal(move2pwAndBrainstone.length + 1);
      expect(engine.moveHistory.slice(-1)[0]).to.equal("taklons charge 2pw. brainstone area2 (2,B/4/0/0 ⇒ 1/5,B/0/0)");
    });

    it("should NOT be able to automatically charge 2 pw and move brainstone if only autobrainstone is set", () => {
      const engine = new Engine(move2pwAndBrainstone);

      setPlayerSettings(engine, 0, { autoCharge: "1", autoBrainstone: true });

      automove(engine);

      expect(engine.moveHistory.length).to.equal(move2pwAndBrainstone.length);
    });

    it("should be able to automatically move the brainstone if the player manually charges power", () => {
      const engine = new Engine(move2pwAndBrainstone);

      setPlayerSettings(engine, 0, { autoCharge: "1", autoBrainstone: true });

      const newEngine = move(engine, "taklons charge 2pw", 0);

      expect(newEngine.moveHistory.length).to.equal(move2pwAndBrainstone.length + 1);
      expect(newEngine.automation.lastSubmittedMove).to.deep.equal({ 0: move2pwAndBrainstone.length });
      expect(newEngine.moveHistory.slice(-1)[0]).to.equal(
        "taklons charge 2pw. brainstone area2 (2,B/4/0/0 ⇒ 1/5,B/0/0)"
      );
    });
  });

  describe("move completion", () => {
    it("should add research info to move history", () => {
      const moves = Engine.parseMoves(`
        init 2 randomSeed
        p1 faction terrans
        p2 faction nevlas
        terrans build m -1x2
        nevlas build m -1x0
        nevlas build m 0x-4
        terrans build m -4x-1
        nevlas booster booster7
        terrans booster booster3
      `);

      const engine = new Engine(moves);

      const newEngine = move(engine, "terrans up gaia", PlayerEnum.Player1);

      expect(newEngine.moveHistory.length).to.equal(moves.length + 1);
      expect(newEngine.moveHistory.slice(-1).pop()).to.equal("terrans up gaia (1 ⇒ 2) (4/4/0/0 ⇒ 7/4/0/0)");
    });

    it("should add returned booster to move history", () => {
      const moves = Engine.parseMoves(`
        init 2 randomSeed
        p1 faction terrans
        p2 faction nevlas
        terrans build m -1x2
        nevlas build m -1x0
        nevlas build m 0x-4
        terrans build m -4x-1
        nevlas booster booster7
        terrans booster booster3
      `);

      const engine = new Engine(moves);

      const newEngine = move(engine, "terrans pass booster4", PlayerEnum.Player1);

      expect(newEngine.moveHistory.length).to.equal(moves.length + 1);
      expect(newEngine.moveHistory.slice(-1).pop()).to.equal("terrans pass booster4 returning booster3");
    });
  });

  describe("replay", () => {
    it("should replay a game with beta variants", () => {
      expect(() => replay(Engine.fromData(Beta2))).to.not.throw();
    });

    it("should keep player settings", async () => {
      const moves = Engine.parseMoves(`
        init 2 randomSeed
        p1 faction terrans
        p2 faction nevlas
        terrans build m -1x2
        nevlas build m -1x0
        nevlas build m 0x-4
        terrans build m -4x-1
        nevlas booster booster7
        terrans booster booster3
      `);
      const settings = {
        autoCharge: "3",
        autoChargeTargetSpendablePower: "2",
        autoChargeMaxPassedRoundLeech: "1",
        autoIncome: true,
        autoBrainstone: true,
        itarsAutoChargeToArea3: true,
      };
      const engine = new Engine(moves);
      setPlayerSettings(engine, PlayerEnum.Player1, settings);
      setPlayerSettings(engine, PlayerEnum.Player2, { autoCharge: "decline-cost" });

      // Like undoing a move on the platform, which hands the wrapper serialized data
      const data = JSON.parse(JSON.stringify(move(engine, "terrans up nav.", PlayerEnum.Player1)));
      const replayed = await replay(data, { to: moves.length });

      expect(replayed.moveHistory.length).to.equal(moves.length);
      expect(playerSettings(replayed, PlayerEnum.Player1)).to.deep.equal(settings);
      expect(playerSettings(replayed, PlayerEnum.Player2).autoCharge).to.equal("decline-cost");
    });

    it("should automatically charge 2pw after replaying when the setting is set", async () => {
      const engine = new Engine(moves2pw.slice(0, 5));
      setPlayerSettings(engine, PlayerEnum.Player1, { autoCharge: "2" });
      engine.loadMoves(moves2pw.slice(5));

      const replayed = await replay(JSON.parse(JSON.stringify(engine)));

      expect(replayed.moveHistory.length).to.equal(moves2pw.length + 1);
      expect(replayed.moveHistory.slice(-1).pop()).to.equal("terrans charge 2pw (4/4/0/0 ⇒ 2/6/0/0)");
    });

    it("should load the faction picked again after replaying to the faction selection", async () => {
      const engine = new Engine(
        Engine.parseMoves(`
          init 2 randomSeed
          p1 faction terrans
          p2 faction nevlas
          terrans build m -1x2
        `),
        { factionVariant: "beta" }
      );
      expect(engine.player(PlayerEnum.Player1).variant.board).to.not.be.undefined;

      const replayed = await replay(JSON.parse(JSON.stringify(engine)), { to: 1 });
      expect(replayed.players.map((pl) => pl.variant)).to.deep.equal([null, null]);

      replayed.move("p1 faction gleens");
      replayed.move("p2 faction nevlas");
      const gleens = factionVariantBoard(replayed.factionCustomization, Faction.Gleens);
      expect(gleens).to.not.be.null;
      expect(replayed.player(PlayerEnum.Player1).variant).to.deep.equal({
        board: gleens.board,
        version: gleens.version,
      });
    });
  });

  describe("moveAI with a bot service", () => {
    const g = globalThis as any;
    const realFetch = g.fetch;
    let requests: any[];
    const service = (answer: () => unknown) => {
      requests = [];
      g.fetch = async (_url: string, init: any) => {
        requests.push(JSON.parse(init.body));
        return answer();
      };
    };
    const reply = (lines: string[]) => ({ ok: true, json: async () => ({ lines }) });
    const newGame = () => JSON.parse(JSON.stringify(new Engine(["init 2 randomSeed"])));

    afterEach(() => {
      g.fetch = realFetch;
    });

    it("plays the first move the engine accepts", async () => {
      service(() => reply(["p1 faction nobody", "p1 faction terrans"]));
      const engine = await moveAI(newGame(), 0, "http://bot");

      expect(engine.moveHistory).to.deep.equal(["init 2 randomSeed", "p1 faction terrans"]);
      expect(requests[0].player).to.equal(0);
      expect(requests[0].state.moveHistory).to.equal(undefined);
    });

    it("lets the built-in bot move when the service fails", async () => {
      for (const answer of [
        () => Promise.reject(new Error("refused")),
        () => ({ ok: false, status: 503, text: async () => "down" }),
        () => reply(["p1 faction nobody"]),
      ]) {
        service(answer);
        const engine = await moveAI(newGame(), 0, "http://bot");

        expect(engine.moveHistory.length).to.equal(2);
      }
    });
  });

  describe("moveAI", () => {
    it("should make a move for the current player, given serialized data", () => {
      const engine = new Engine(["init 2 randomSeed"]);
      engine.generateAvailableCommandsIfNeeded();

      const data = JSON.parse(JSON.stringify(engine));
      const newEngine = moveAI(data, 0);

      expect(newEngine.moveHistory.length).to.equal(2);
      expect(newEngine.playerToMove).to.equal(1);
    });

    it("should return a saveable state", () => {
      const engine = new Engine(["init 2 randomSeed"]);
      engine.generateAvailableCommandsIfNeeded();

      const newEngine = moveAI(JSON.parse(JSON.stringify(engine)), 0);

      expect(toSave(newEngine)).to.not.equal(undefined);
    });

    it("should do nothing when it is not the player's turn", () => {
      const engine = new Engine(["init 2 randomSeed"]);
      engine.generateAvailableCommandsIfNeeded();

      const newEngine = moveAI(JSON.parse(JSON.stringify(engine)), 1);

      expect(newEngine.moveHistory.length).to.equal(1);
    });

    it("should let bots play a full game through the wrapper", function () {
      this.timeout(60000);

      let engine = new Engine(["init 2 randomSeed"]);

      // like on the platform, players have auto-charge settings
      for (let player = 0; player < engine.players.length; player++) {
        engine = setPlayerSettings(engine, player, { autoCharge: "1" });
      }
      engine.generateAvailableCommandsIfNeeded();

      let moves = 0;
      while (!engine.ended && moves < 2000) {
        const historyLength = engine.moveHistory.length;

        // the platform hands the wrapper serialized data
        engine = moveAI(JSON.parse(JSON.stringify(engine)), engine.playerToMove);

        if (engine.moveHistory.length === historyLength) {
          // the current player cannot move: it played itself into a dead end.
          // On the platform it would be dropped by the other players
          engine.players[engine.playerToMove].dropped = true;
          automove(engine);
        }
        moves++;
      }

      expect(engine.ended).to.be.true;
    });
  });
});

const moves2pw = Engine.parseMoves(`
  init 4 randomSeed
  p1 faction terrans
  p2 faction xenos
  p3 faction geodens
  p4 faction nevlas
  p1 build m -1x6
  p2 build m -3x-1
  p3 build m -4x1
  p4 build m -1x3
  p4 build m 1x4
  p3 build m -9x6
  p2 build m 1x5
  p1 build m -5x4
  p2 build m -8x5
  p4 booster booster1
  p3 booster booster2
  p2 booster booster3
  p1 booster booster4
  p1 build ts -1x6.
  p2 charge 1pw
  p4 charge 1pw
  p2 build ts 1x5.
  p4 charge 1pw
`);

const move2pwAndBrainstone = Engine.parseMoves(`
  init 2 Curious-supply-341
  p1 faction taklons
  p2 faction itars
  taklons build m 1B1
  itars build m 2B0
  itars build m 4A11
  taklons build m 2B3
  itars booster booster2
  taklons booster booster7
  taklons build ts 2B3.
  itars charge 1pw
  itars build ts 2B0.
`);

describe("saved analyses", () => {
  const history = Engine.parseMoves(`
    init 2 randomSeed
    p1 faction terrans
    p2 faction nevlas
    terrans build m -1x2
    nevlas build m -1x0
    nevlas build m 0x-4
    terrans build m -4x-1
    nevlas booster booster7
    terrans booster booster3
    terrans build ts -1x2.
  `);
  it("copies a public position without plans or automatic charging", () => {
    const source = new Engine(history);
    const original = JSON.stringify(source);
    const copy = createAnalysis(source, { to: history.length, sourceEnded: false });
    expect(copy.moveHistory).to.deep.equal(source.moveHistory);
    expect(copy.automation).to.equal(undefined);
    expect(copy.phase).to.equal(Phase.RoundLeech);
    const result = analysisMove(copy, "nevlas charge 1pw", 1);
    expect(result.moveHistory.length).to.equal(copy.moveHistory.length + 1);
    expect(JSON.stringify(source)).to.equal(original);
    expect(() => analysisMove(copy, { type: "premoves" } as any, 1)).to.throw("Premoves");
  });
  it("leaves opponent charging and the following turn manual, with selected-seat validation", () => {
    const source = new Engine(history);
    const copy = createAnalysis(source, { to: history.length - 1, sourceEnded: false });
    setPlayerSettings(copy, 1, { autoCharge: "3", autoIncome: true });
    const built = analysisMove(copy, "terrans build ts -1x2.", 0);
    expect(built.moveHistory).to.have.length(copy.moveHistory.length + 1);
    expect(built.phase).to.equal(Phase.RoundLeech);
    expect(built.playerToMove).to.equal(1);
    expect(() => analysisMove(built, "nevlas charge 1pw", 0)).to.throw("You may only play your own moves");
    const charged = analysisMove(built, "nevlas charge 1pw", 1);
    expect(charged.moveHistory).to.have.length(built.moveHistory.length + 1);
    expect(charged.phase).to.equal(Phase.RoundMove);
    expect(charged.playerToMove).to.equal(1);
    expect(built.phase).to.equal(Phase.RoundLeech);
  });

  it("allows public faction selection after sector rotation (Master-of-Orion-20)", () => {
    const source = new Engine(["init 4 Master-of-Orion-20", "p4 rotate -2x-3 4 -5x2 4"], {
      advancedRules: true,
      concurrentCharges: true,
    });
    const original = JSON.stringify(source);
    expect(source.phase).to.equal(Phase.SetupFaction);
    expect(canLaunchAnalysisMode(JSON.parse(original))).to.equal(true);
    let copy = createAnalysis(source, { to: source.moveHistory.length, sourceEnded: false });
    expect(copy.map.configuration()).to.deep.equal(source.map.configuration());
    expect(canLaunchAnalysisMode(copy)).to.equal(true);
    for (const [seat, faction] of ["terrans", "nevlas", "xenos", "hadsch-hallas"].entries()) {
      copy = analysisMove(copy, `p${seat + 1} faction ${faction}`, seat);
    }
    expect(copy.phase).to.equal(Phase.SetupBuilding);
    expect(canLaunchAnalysisMode(copy)).to.equal(true);
    expect(JSON.stringify(source)).to.equal(original);
  });

  for (const lostFleet of [false, true]) {
    it(`allows initial and partial faction picks (${lostFleet ? "Lost Fleet" : "base"})`, () => {
      const source = new Engine(["init 2 analysis-faction-pick"], { lostFleet });
      expect(canLaunchAnalysisMode(source)).to.equal(true);
      source.move("p1 faction terrans");
      expect(canLaunchAnalysisMode(source)).to.equal(true);
      const copy = createAnalysis(source, { to: source.moveHistory.length, sourceEnded: false });
      expect(copy.players[0].faction).to.equal(Faction.Terrans);
      expect(copy.players[1].faction).not.to.exist;
      expect(analysisMove(copy, "p2 faction nevlas", 1).phase).to.equal(Phase.SetupBuilding);
      expect(source.players[1].faction).not.to.exist;
    });
  }

  it("allows rewinding an active game to public faction selection without future picks or plans", () => {
    const source = new Engine(history);
    source.automation = {
      version: 1,
      plans: { 0: { moves: ["terrans up nav"], revision: 1, round: 1 } },
      turns: [],
      increments: [],
      liveUpdate: false,
    };
    const original = JSON.stringify(source);
    expect(canLaunchAnalysisMode(source)).to.equal(true);
    const copy = createAnalysis(source, { to: 1, sourceEnded: false });
    expect(copy.phase).to.equal(Phase.SetupFaction);
    expect(canLaunchAnalysisMode(copy)).to.equal(true);
    expect(copy.moveHistory).to.deep.equal(history.slice(0, 1));
    expect(copy.players.every((player) => !player.faction && !player.variant)).to.equal(true);
    expect(copy.automation).to.equal(undefined);
    // All seats in an analysis are playable; changing the lineup must not use a future faction's board.
    const first = analysisMove(copy, "p1 faction itars", 0);
    const second = analysisMove(first, "p2 faction xenos", 1);
    expect(second.players.map((player) => player.faction)).to.deep.equal([Faction.Itars, Faction.Xenos]);
    expect(second.phase).to.equal(Phase.SetupBuilding);
    expect(JSON.stringify(source)).to.equal(original);
  });

  for (const auction of [AuctionVariant.Silent, AuctionVariant.PreferenceSplit]) {
    it(`keeps live and historical ${auction} bids blocked while permitting public picks`, () => {
      const command = auction === AuctionVariant.Silent ? "silentBid" : "preferenceBid";
      const picks = [
        "init 3 analysis-private-bids",
        ...(auction === AuctionVariant.Silent
          ? ["p1 banFaction terrans", "p2 banFaction lantids", "p3 banFaction hadsch-hallas"]
          : []),
        "p1 faction itars",
        "p2 faction xenos",
        "p3 faction taklons",
      ];
      const bids = [0, 1, 2].map((seat) => `p${seat + 1} ${command} itars 20 xenos 20 taklons 20`);
      const options = { auction, auctionBudget: 60 };
      const beforeLastPick = new Engine(picks.slice(0, -1), options);
      expect(beforeLastPick.phase).to.equal(Phase.SetupFaction);
      expect(canLaunchAnalysisMode(beforeLastPick)).to.equal(true);
      for (const count of [0, 1, 2]) {
        expect(canLaunchAnalysisMode(new Engine([...picks, ...bids.slice(0, count)], options))).to.equal(false);
      }
      const revealed = new Engine([...picks, ...bids], options);
      expect(canLaunchAnalysisMode(revealed)).to.equal(true);
      const hiddenCopy = createAnalysis(revealed, { to: picks.length + 1, sourceEnded: false });
      expect(canLaunchAnalysisMode(hiddenCopy)).to.equal(false);
      const publicCopy = createAnalysis(revealed, { to: picks.length - 1, sourceEnded: false });
      expect(canLaunchAnalysisMode(publicCopy)).to.equal(true);
      expect(publicCopy.moveHistory.some((move) => move.includes(command))).to.equal(false);
      expect(publicCopy.silentAuctionBids ?? []).to.deep.equal([]);
      expect(publicCopy.preferenceSplitBids ?? []).to.deep.equal([]);
      expect(publicCopy.players.every((player) => player.data.bid === 0)).to.equal(true);
    });
  }
  it("starts every player with default settings", () => {
    const source = new Engine(history);
    setPlayerSettings(source, 0, { autoCharge: "2", autoIncome: true });
    const copy = createAnalysis(source, { to: history.length, sourceEnded: false });
    expect(playerSettings(copy, 0)).to.deep.equal(playerSettings(new Engine(history), 0));
  });
  it("can branch before the auction once the source has ended", () => {
    const copy = createAnalysis(new Engine(history), { to: 1, sourceEnded: true });
    expect(copy.moveHistory.length).to.equal(1);
    expect(copy.ended).to.equal(false);
  });
});
