import Engine, { AuctionVariant, Faction, Phase } from "@gaia-project/engine";
import { expect } from "chai";
import fs from "fs";
import type { HistoryEntry } from "../data/log";
import { makeHistory } from "../data/log";
import {
  buildHistorySteps,
  emptyHistoryFilters,
  filterHistory,
  historyExpandLabel,
  historyStepLabel,
  sliceHistoryByStep,
  submissionHistoryStart,
} from "./history";
import { recentMoves } from "./recent";

function fixture() {
  const engine = new Engine();
  engine.players = [{ faction: Faction.Terrans }, { faction: Faction.Itars }] as any;
  engine.moveHistory = [
    "p1 faction terrans",
    "p2 faction itars",
    "terrans build m 1A0",
    "itars spend 3pw for 1o. build m 2A0. endturn",
    "terrans build ts 1A0",
    "itars build lab 2A0. tech terra. up terra",
    "itars build m 3A0",
    "terrans automa 1 [build m 4A0; up sci]",
  ];
  const chronological: HistoryEntry[] = engine.moveHistory.map((move, moveIndex) => ({
    move,
    moveIndex,
    faction: move.startsWith("itars") ? Faction.Itars : move.startsWith("terrans") ? Faction.Terrans : null,
    round: moveIndex < 2 ? 0 : moveIndex < 6 ? 1 : 2,
    turn: Math.floor(moveIndex / 2) + 1,
    color: "white",
    textColor: "black",
    changes: [{ source: "build", changes: "-1o" }],
  }));
  const heading = (round: number): HistoryEntry => ({
    phase: Phase.RoundStart,
    round,
    turn: 0,
    color: "white",
    textColor: "black",
    changes: [],
  });
  chronological.splice(6, 0, heading(2));
  chronological.splice(2, 0, heading(1));
  return { engine, history: chronological.reverse() };
}

const indices = (history: HistoryEntry[]) =>
  history.filter((entry) => entry.moveIndex !== undefined).map((entry) => entry.moveIndex);

describe("history filters", () => {
  it("includes every player's automated moves after the submission boundary", () => {
    const { engine, history } = fixture();
    const result = filterHistory(history, engine, emptyHistoryFilters(), 3);
    expect(indices(result)).to.deep.equal([7, 6, 5, 4, 3]);
    expect(result.filter((entry) => entry.phase === Phase.RoundStart).map((entry) => entry.round)).to.deep.equal([
      2, 1,
    ]);
    // Filtering never changes the original events, replay indices, turns or resource snapshots.
    expect(result[0]).to.equal(history[0]);
  });

  it("combines the submission interval with one or several actors", () => {
    const { engine, history } = fixture();
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), actors: [1] }, 3))).to.deep.equal([
      6, 5, 3,
    ]);
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), actors: [0, 1] }, 3))).to.deep.equal([
      7, 6, 5, 4, 3,
    ]);
  });

  it("finds mines built in one round without matching upgrades or other rounds", () => {
    const { engine, history } = fixture();
    const result = filterHistory(history, engine, {
      ...emptyHistoryFilters(),
      round: "1",
      action: "build",
      building: "m",
    });
    expect(indices(result)).to.deep.equal([3, 2]);
    expect(result.find((entry) => entry.moveIndex === 3).changes).to.deep.equal([{ source: "build", changes: "-1o" }]);
    expect(result.some((entry) => entry.phase === Phase.RoundStart && entry.round === 2)).to.equal(false);
  });

  it("matches commands in compound turns and Automa moves, not rendered reward descriptions", () => {
    const { engine, history } = fixture();
    history.find((entry) => entry.moveIndex === 4).move += " (up sci, build m bonus)";
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), action: "research" }))).to.deep.equal([
      7, 5,
    ]);
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), action: "upgrade" }))).to.deep.equal([
      5, 4,
    ]);
    expect(
      indices(filterHistory(history, engine, { ...emptyHistoryFilters(), action: "build", building: "m" }))
    ).to.deep.equal([7, 6, 3, 2]);
  });

  it("counts the mine placed on the Lost Planet as a built mine", () => {
    const { engine, history } = fixture();
    const moveIndex = engine.moveHistory.push("terrans lostPlanet 5A0") - 1;
    history.unshift({ ...history[0], moveIndex, move: engine.moveHistory[moveIndex] });
    const result = filterHistory(history, engine, {
      ...emptyHistoryFilters(),
      action: "build",
      building: "m",
      round: "2",
    });
    expect(indices(result)).to.deep.equal([8, 7, 6]);
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), action: "upgrade" }))).not.to.include(8);
  });

  it("filters by the original round.turn and supports round zero and pre-faction seats", () => {
    const { engine, history } = fixture();
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), turn: "1.3" }))).to.deep.equal([5, 4]);
    expect(
      indices(filterHistory(history, engine, { ...emptyHistoryFilters(), actors: [1], round: "0" }))
    ).to.deep.equal([1]);
  });

  it("attributes setup to the explicit seat even when an auction reassigns the faction", () => {
    const engine = new Engine(
      ["init 2 djfjjv4k", "p1 faction geodens", "p2 faction itars", "p1 bid itars 0", "p2 bid geodens 0"],
      { auction: AuctionVariant.ChooseBid }
    );
    expect(engine.players[0].faction).to.equal(Faction.Itars);
    expect(engine.players[1].faction).to.equal(Faction.Geodens);
    const history = makeHistory(
      engine,
      recentMoves(0, engine.advancedLog, engine.moveHistory),
      false,
      undefined,
      false
    );
    expect(
      indices(filterHistory(history, engine, { ...emptyHistoryFilters(), actors: [0], action: "setup", round: "0" }))
    ).to.deep.equal([3, 1]);
    expect(indices(filterHistory(history, engine, { ...emptyHistoryFilters(), actors: [1] }))).to.deep.equal([4, 2]);
  });

  it("returns no orphan headings when there are no matches or no new moves", () => {
    const { engine, history } = fixture();
    expect(filterHistory(history, engine, { ...emptyHistoryFilters(), action: "federation" })).to.deep.equal([]);
    expect(filterHistory(history, engine, emptyHistoryFilters(), engine.moveHistory.length)).to.deep.equal([]);
  });

  it("keeps income/resource rows for the selected actor but not as false action matches", () => {
    const { engine, history } = fixture();
    const income: HistoryEntry = {
      round: 2,
      turn: 0,
      faction: Faction.Itars,
      move: "itars",
      changes: [{ source: "income", changes: "1o" }],
      color: "white",
      textColor: "black",
    };
    history.splice(2, 0, income);
    expect(filterHistory(history, engine, { ...emptyHistoryFilters(), actors: [1] })).to.include(income);
    expect(
      filterHistory(history, engine, { ...emptyHistoryFilters(), action: "build" }, undefined, "itars build m 4A0")
    ).not.to.include(income);
  });
});

describe("submission history boundary", () => {
  it("uses only this seat's persisted valid marker, including zero and an empty pending interval", () => {
    const { engine } = fixture();
    engine.automation = {
      version: 1,
      plans: {},
      increments: [],
      turns: [],
      liveUpdate: false,
      lastSubmittedMove: { 0: 0, 1: engine.moveHistory.length },
    };
    expect(submissionHistoryStart(engine, 0)).to.equal(0);
    expect(submissionHistoryStart(engine, 1)).to.equal(engine.moveHistory.length);
    expect(submissionHistoryStart(engine)).to.equal(undefined);
    expect(submissionHistoryStart(engine, -1)).to.equal(undefined);
    expect(submissionHistoryStart(engine, 2)).to.equal(undefined);
  });

  it("falls back safely for old engines, malformed markers and replay before a submission", () => {
    const { engine } = fixture();
    expect(submissionHistoryStart(engine, 0)).to.equal(undefined);
    engine.automation = { version: 1, plans: {}, increments: [], turns: [], liveUpdate: false, lastSubmittedMove: {} };
    for (const invalid of [-1, 0.5, 100, NaN, "3", null]) {
      engine.automation.lastSubmittedMove[0] = invalid as number;
      expect(submissionHistoryStart(engine, 0)).to.equal(undefined);
    }
  });
});

describe("progressive history steps", () => {
  it("starts at last turn, then expands to last submission, current round, previous round, and entire game", () => {
    const { engine, history } = fixture();
    // Add a round-2 income row before move 6 (just like a real game) so Round 2 > Last submission > Last turn.
    const round2Income: HistoryEntry = {
      round: 2,
      turn: 0,
      faction: Faction.Itars,
      move: "itars",
      changes: [{ source: "income", changes: "1o" }],
      color: "white",
      textColor: "black",
    };
    history.splice(2, 0, round2Income);

    const steps = buildHistorySteps(history, engine, 0, 7, 6);
    expect(steps.map((s) => s.id)).to.deep.equal(["hidden", "turn", "submission", "round:2", "round:1", "all"]);
    expect(steps.map(historyStepLabel)).to.deep.equal([
      "Log",
      "Last turn",
      "Last submission",
      "Round 2",
      "Rounds 1–2",
      "Entire game",
    ]);
    expect(historyExpandLabel(steps[2], steps[1])).to.equal("Last submission");
    expect(historyExpandLabel(steps[3], steps[2])).to.equal("Round 2");
    expect(historyExpandLabel(steps[4], steps[3])).to.equal("Round 1");
    expect(historyExpandLabel(steps[5], steps[4])).to.equal("Setup");

    // Verify strictly increasing content rows along the ladder.
    const counts = steps.map((step) => sliceHistoryByStep(history, step, engine).filter((e) => !e.phase).length);
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).to.be.greaterThan(counts[i - 1]);
    }
  });

  it("omits last submission when it reveals nothing beyond last turn and skips rounds already covered", () => {
    const { engine, history } = fixture();
    // Turn already starts at move 5 (in round 1), so round 2 (6..7) is already covered and skipped.
    // Submission at move 6 is newer than turn (5) and must not appear before turn.
    const steps = buildHistorySteps(history, engine, 0, 5, 6);
    expect(steps.map((s) => s.id)).to.deep.equal(["hidden", "turn", "round:1", "all"]);
  });

  it("defaults spectators in active games to the latest turn instead of the entire game", () => {
    const engine = Engine.fromData(
      JSON.parse(fs.readFileSync("../engine/fixtures/Wavely-triangle-5324.data.json", "utf8"))
    );
    const full = makeHistory(engine, recentMoves(0, engine.advancedLog, engine.moveHistory), false, undefined, false);
    const steps = buildHistorySteps(full, engine, undefined, -1, undefined);
    expect(steps.map((s) => s.id)).to.deep.equal([
      "hidden",
      "turn",
      "round:5",
      "round:4",
      "round:3",
      "round:2",
      "round:1",
      "all",
    ]);
    const defaultSlice = sliceHistoryByStep(full, steps[1], engine).filter((e) => !e.phase);
    expect(defaultSlice.length).to.be.greaterThan(0);
    expect(defaultSlice.length).to.be.lessThan(15);
  });

  it("defaults finished games to end scoring and expands round-by-round instead of dumping the whole log", () => {
    const engine = Engine.fromData(JSON.parse(fs.readFileSync("../engine/fixtures/Beta-2.json", "utf8")));
    const full = makeHistory(engine, recentMoves(0, engine.advancedLog, engine.moveHistory), false, undefined, false);

    // Spectator in finished game: End scoring -> Round 6 -> Round 5 -> ... -> Entire game
    const spectatorSteps = buildHistorySteps(full, engine, undefined, -1, undefined);
    expect(spectatorSteps.map((s) => s.id)).to.deep.equal([
      "hidden",
      "endScoring",
      "round:6",
      "round:5",
      "round:4",
      "round:3",
      "round:2",
      "round:1",
      "all",
    ]);
    const endRows = sliceHistoryByStep(full, spectatorSteps[1], engine);
    expect(endRows.length).to.equal(5); // 4 player scoring rows + End scoring header
    expect(endRows.some((e) => e.phase === Phase.EndGame)).to.equal(true);
    expect(endRows.some((e) => e.moveIndex !== undefined)).to.equal(false);

    // Seated player in finished game: End scoring -> Last turn -> Round 6 -> ... -> Entire game
    const recent = recentMoves(0, engine.advancedLog, engine.moveHistory);
    const seatedSteps = buildHistorySteps(full, engine, 0, recent.index, undefined);
    expect(seatedSteps[0].id).to.equal("hidden");
    expect(seatedSteps[1].id).to.equal("endScoring");
    expect(seatedSteps[2].id).to.equal("turn");
    expect(seatedSteps[3].id).to.equal("round:6");
    expect(seatedSteps[seatedSteps.length - 1].id).to.equal("all");
  });

  it("handles early resignation finished games without end-scoring entries without dumping the full log", () => {
    const engine = Engine.fromData(
      JSON.parse(fs.readFileSync("../engine/fixtures/Wavely-triangle-5324.data.json", "utf8"))
    );
    engine.phase = Phase.EndGame;
    const full = makeHistory(engine, recentMoves(0, engine.advancedLog, engine.moveHistory), false, undefined, false);
    const steps = buildHistorySteps(full, engine, undefined, -1, undefined);
    expect(steps[1].id).to.equal("turn");
    expect(steps[2].id).to.equal("round:5");
  });
});
