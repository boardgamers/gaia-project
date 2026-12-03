import { expect } from "chai";
import Engine from "./src/engine";
import { Phase } from "./src/enums";
import { automation, PremoveCommand } from "./src/premoves";
import {
  analysisMove,
  automove,
  createAnalysis,
  logSlice,
  move,
  moveAI,
  replay,
  setPlayerSettings,
  stripSecret,
  toSave,
} from "./wrapper";

const setup = Engine.parseMoves(`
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
let request = 0;
function game() {
  return new Engine(setup);
}
function json(engine: Engine): Engine {
  return JSON.parse(JSON.stringify(engine));
}
function command(engine: Engine, seat: number, moves: string[]): PremoveCommand {
  return {
    type: "premoves",
    requestId: `history-${++request}`,
    moves,
    revision: engine.automation?.plans[seat]?.revision ?? 0,
    round: engine.round,
    turn: engine.automation?.turns[seat] ?? 0,
  };
}
function queue(engine: Engine, seat: number, moves: string[]) {
  return move(engine, command(engine, seat, moves), seat);
}

describe("private manual-submission history checkpoints", () => {
  it("keeps old saves without a checkpoint until an accepted manual submission", () => {
    for (const withAutomation of [false, true]) {
      let engine = game();
      if (withAutomation) automation(engine);
      engine = Engine.fromData(json(engine));
      automove(engine);
      expect(engine.automation.lastSubmittedMove).to.equal(undefined);
      expect(stripSecret(engine, 0).automation.lastSubmittedMove).to.equal(undefined);
      expect(logSlice(engine).state.automation.lastSubmittedMove).to.equal(undefined);
      const history = [...engine.moveHistory];
      engine = move(json(engine), "terrans up nav.", 0);
      expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: history.length });
      expect(engine.moveHistory).to.deep.equal(new Engine([...setup, "terrans up nav."]).moveHistory);
    }
  });

  it("includes the submitted move, automatic leech and multiple later premoves across reloads", () => {
    let engine = game();
    engine.players[1].data.knowledge = 8;
    engine = queue(engine, 1, ["nevlas up nav.", "nevlas up gaia."]);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 1: setup.length });
    const queueOnly = logSlice(toSave(engine), { player: 1, start: setup.length });
    expect(queueOnly.log).to.deep.equal([]);
    expect(queueOnly.state.automation.lastSubmittedMove).to.deep.equal({ 1: setup.length });

    engine = move(json(engine), "terrans build ts -1x2.", 0);
    expect(engine.moveHistory.slice(setup.length).map((entry) => entry.split(" (")[0])).to.deep.equal([
      "terrans build ts -1x2.",
      "nevlas charge 1pw",
      "nevlas up nav",
    ]);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: setup.length, 1: setup.length });

    const secondManual = engine.moveHistory.length;
    engine = move(json(engine), "terrans pass booster8", 0);
    expect(engine.automation.plans[1].moves).to.deep.equal([]);
    expect(engine.moveHistory[secondManual]).to.contain("terrans pass booster8");
    expect(engine.moveHistory[secondManual + 1]).to.contain("nevlas up gaia");
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: secondManual, 1: setup.length });

    const saved = json(engine);
    engine = Engine.fromData(saved);
    setPlayerSettings(engine, 1, { autoCharge: "2", autoIncome: true });
    automove(engine);
    stripSecret(engine, 0);
    stripSecret(engine, 1);
    logSlice(engine);
    expect(engine.automation.lastSubmittedMove).to.deep.equal(saved.automation.lastSubmittedMove);

    const nextPlan = engine.moveHistory.length;
    engine = queue(engine, 1, ["nevlas pass booster3"]);
    expect(engine.moveHistory[nextPlan]).to.contain("nevlas pass booster3");
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: secondManual, 1: nextPlan });
  });

  it("captures an immediately executed multi-turn plan before any automatic moves", () => {
    let engine = game();
    engine.players[1].data.knowledge = 8;
    engine = move(engine, "terrans pass booster4", 0);
    const boundary = engine.moveHistory.length;
    engine = queue(engine, 1, ["nevlas up nav.", "nevlas up gaia."]);
    expect(engine.moveHistory).to.have.length(boundary + 2);
    expect(engine.automation.plans[1].moves).to.deep.equal([]);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: setup.length, 1: boundary });
  });

  it("does not create or reset checkpoints when resolving automatic leech alone", () => {
    for (const checkpoint of [undefined, { 0: 3, 1: 4 }]) {
      const engine = new Engine([...setup, "terrans build ts -1x2."]);
      if (checkpoint) automation(engine).lastSubmittedMove = { ...checkpoint };
      automove(engine);
      expect(engine.moveHistory).to.have.length(setup.length + 2);
      expect(engine.automation.lastSubmittedMove).to.deep.equal(checkpoint);
    }
  });

  it("does not move the submission boundary when a queued turn later becomes illegal", () => {
    let engine = queue(game(), 1, ["nevlas up nav."]);
    engine.players[1].data.knowledge = 0;
    engine = move(json(engine), "terrans up nav.", 0);
    expect(engine.automation.plans[1].notice.kind).to.equal("stopped");
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: setup.length, 1: setup.length });
  });

  it("does not reset either seat's checkpoint when a bot plays", () => {
    let engine = move(new Engine([setup[0]]), "p1 faction terrans", 0);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 1 });
    engine = moveAI(json(engine), 1);
    expect(engine.moveHistory).to.have.length(3);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 1 });
    engine = moveAI(json(engine), 0);
    expect(engine.moveHistory).to.have.length(4);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 1 });
  });

  it("does not advance on partial previews, but records the completed submission", () => {
    const engine = move(new Engine(setup.slice(0, -1)), setup[setup.length - 1], 0);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: setup.length - 1 });
    const partial = move(json(engine), "terrans build ts -1x2", 0);
    expect(partial.newTurn).to.equal(false);
    expect(toSave(partial)).to.equal(undefined);
    expect(partial.automation.lastSubmittedMove).to.deep.equal(engine.automation.lastSubmittedMove);

    const completed = move(json(engine), "terrans build ts -1x2.", 0);
    expect(completed.newTurn).to.equal(true);
    expect(toSave(completed).automation.lastSubmittedMove).to.deep.equal({ 0: setup.length });
  });

  it("leaves checkpoints unchanged on invalid manual moves and empty requests", () => {
    const engine = game();
    automation(engine).lastSubmittedMove = { 0: 3, 1: 4 };
    for (const [text, seat] of [
      ["nevlas up nav.", 0],
      ["terrans build m 100x100.", 0],
      ["nevlas up nav.", 1],
      ["terrans resumeCharges", 0],
    ] as [string, number][]) {
      const copy = Engine.fromData(json(engine));
      expect(() => move(copy, text, seat)).to.throw();
      expect(copy.automation.lastSubmittedMove).to.deep.equal({ 0: 3, 1: 4 });
    }
    const empty = move(json(engine), "", 0);
    expect(toSave(empty)).to.equal(undefined);
    expect(empty.automation.lastSubmittedMove).to.deep.equal({ 0: 3, 1: 4 });
  });

  it("leaves checkpoints unchanged on failed queue validation", () => {
    const engine = game();
    automation(engine).lastSubmittedMove = { 0: 3, 1: 4 };
    const valid = command(engine, 0, ["terrans up nav."]);
    const invalid = [
      { ...valid, requestId: "" },
      { ...valid, revision: 1 },
      { ...valid, turn: 1 },
      { ...valid, round: 2 },
      { ...valid, moves: ["nevlas up nav."] },
      { ...valid, moves: ["terrans build m 100x100."] },
      { ...valid, moves: ["terrans spend 1q for 1o"] },
      { ...valid, type: "unknown" },
    ];
    for (const submission of invalid) {
      const copy = Engine.fromData(json(engine));
      expect(() => move(copy, submission as PremoveCommand, 0)).to.throw();
      expect(copy.automation.lastSubmittedMove).to.deep.equal({ 0: 3, 1: 4 });
      expect(copy.moveHistory).to.deep.equal(engine.moveHistory);
    }
    const spectator = Engine.fromData(json(engine));
    expect(() => move(spectator, valid, -1)).to.throw();
    expect(spectator.automation.lastSubmittedMove).to.deep.equal({ 0: 3, 1: 4 });
  });

  it("keeps the latest checkpoint on duplicate plan retries, including after a later manual move", () => {
    let engine = game();
    const plan = command(engine, 0, ["terrans up nav."]);
    engine = move(engine, plan, 0);
    engine = move(json(engine), plan, 0);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: setup.length });
    engine = move(json(engine), "nevlas up nav.", 1);
    const boundary = engine.moveHistory.length;
    engine = move(json(engine), "terrans build ts -1x2.", 0);
    const history = [...engine.moveHistory];
    engine = move(json(engine), plan, 0);
    expect(engine.automation.lastSubmittedMove[0]).to.equal(boundary);
    expect(engine.moveHistory).to.deep.equal(history);
  });

  it("treats suffix and full queue cancellations as submissions, but not cancellation retries", () => {
    let engine = new Engine(setup.slice(0, 4));
    const plan = command(engine, 0, ["terrans build m -4x-1", "terrans booster booster3"]);
    plan.timings = [
      { round: 0, phase: Phase.SetupBuilding },
      { round: 0, phase: Phase.SetupBooster },
    ];
    engine = move(engine, plan, 0);
    engine = move(json(engine), "nevlas build m -1x0", 1);
    engine = queue(engine, 0, ["terrans build m -4x-1"]);
    expect(engine.automation.lastSubmittedMove[0]).to.equal(5);
    engine = move(json(engine), "nevlas build m 0x-4", 1);
    expect(engine.moveHistory).to.have.length(7);
    expect(engine.automation.lastSubmittedMove[0]).to.equal(5);
    const cancel = command(engine, 0, []);
    engine = move(json(engine), cancel, 0);
    expect(engine.automation.lastSubmittedMove[0]).to.equal(7);
    engine = move(json(engine), "nevlas booster booster7", 1);
    engine = move(json(engine), cancel, 0);
    expect(engine.automation.lastSubmittedMove[0]).to.equal(7);
    expect(engine.moveHistory).to.have.length(8);
  });

  it("round-trips checkpoints and exposes only the requesting seat, including index zero", () => {
    const engine = game();
    automation(engine).lastSubmittedMove = { 0: 0, 1: setup.length };
    const saved = JSON.stringify(engine);
    const restored = Engine.fromData(JSON.parse(saved));
    expect(restored.automation.lastSubmittedMove).to.deep.equal({ 0: 0, 1: setup.length });
    for (const source of [engine, json(engine)]) {
      expect(stripSecret(source, 0).automation.lastSubmittedMove).to.deep.equal({ 0: 0 });
      expect(stripSecret(source, 1).automation.lastSubmittedMove).to.deep.equal({ 1: setup.length });
      expect(stripSecret(source).automation.lastSubmittedMove).to.deep.equal({});
      expect(stripSecret(source, -1).automation.lastSubmittedMove).to.deep.equal({});
      expect(stripSecret(source, 2).automation.lastSubmittedMove).to.deep.equal({});
      expect(logSlice(source, { player: 1 }).state.automation.lastSubmittedMove).to.deep.equal({ 1: setup.length });
      expect(logSlice(source).state.automation.lastSubmittedMove).to.deep.equal({});
      expect(stripSecret(source).moveHistory).to.deep.equal(engine.moveHistory);
    }
    expect(JSON.stringify(engine)).to.equal(saved);
  });

  it("does not carry live checkpoints into analysis positions or analysis moves", () => {
    const engine = game();
    automation(engine).lastSubmittedMove = { 0: 3, 1: 4 };
    expect(createAnalysis(engine, { to: setup.length, sourceEnded: false }).automation).to.equal(undefined);
    expect(analysisMove(engine, "terrans up nav.", 0).automation).to.equal(undefined);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 3, 1: 4 });
  });

  it("preserves valid replay boundaries, including the end, and discards future checkpoints on undo", async () => {
    let engine = move(game(), "terrans up nav.", 0);
    engine = move(json(engine), "nevlas up nav.", 1);
    engine = queue(engine, 0, []);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 11, 1: 10 });
    const full = await replay(json(engine));
    expect(full.automation.lastSubmittedMove).to.deep.equal({ 0: 11, 1: 10 });
    const undone = await replay(json(engine), { to: 10 });
    expect(undone.automation.lastSubmittedMove).to.deep.equal({ 1: 10 });
    const earlier = await replay(json(engine), { to: 9 });
    expect(earlier.automation.lastSubmittedMove).to.deep.equal({});
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 11, 1: 10 });
  });

  it("discards future checkpoints before replay's automatic moves can reuse their indices", async () => {
    let engine = move(game(), "terrans build ts -1x2.", 0);
    engine = queue(engine, 1, []);
    expect(engine.moveHistory).to.have.length(11);
    expect(engine.automation.lastSubmittedMove).to.deep.equal({ 0: 9, 1: 11 });
    const undone = await replay(json(engine), { to: 10 });
    expect(undone.moveHistory).to.have.length(11);
    expect(undone.automation.lastSubmittedMove).to.deep.equal({ 0: 9 });
  });
});
