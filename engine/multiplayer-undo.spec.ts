import { expect } from "chai";
import Engine, { AuctionVariant } from "./src/engine";
import { Command } from "./src/enums";
import { undoPosition } from "./src/multiplayer-undo";
import {
  canUndoMove,
  currentPlayer,
  init,
  logLength,
  messages,
  move,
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
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function game() {
  return new Engine(setup);
}
function queue(engine: Engine, seat: number, moves: string[]) {
  return move(
    json(engine),
    {
      type: "premoves",
      requestId: "undo-test",
      moves,
      revision: engine.automation?.plans[seat]?.revision ?? 0,
      round: engine.round,
      turn: engine.automation?.turns[seat] ?? 0,
    },
    seat
  );
}
async function allowed(before: Engine, command: string, seat: number) {
  const savedBefore = json(before);
  const after = move(json(before), command, seat);
  expect(toSave(after), command).not.to.equal(undefined);
  expect(canUndoMove(before, after, seat), command).to.equal(true);
  expect(canUndoMove(json(before), json(after), seat), `${command} (worker JSON)`).to.equal(true);
  const savedAfter = json(after);
  const restored = await replay(json(after), { to: logLength(before) });
  // Only the private single-offer checkpoint is excluded; ALL game fields, command caches,
  // automation counters, submission indices and private plan audit trails must match exactly.
  expect(undoPosition(restored), command).to.deep.equal(undoPosition(before));
  expect(json(before)).to.deep.equal(savedBefore);
  expect(json(after)).to.deep.equal(savedAfter);
  return after;
}

describe("BGS multiplayer handoff undo", () => {
  it("restores exact saved state for faction and starting-mine handoffs", async () => {
    await allowed(await init(2, [], {}, "undo"), "p1 faction terrans", 0);
    await allowed(new Engine(setup.slice(0, 3)), setup[3], 0);
    await allowed(new Engine(setup.slice(0, 6)), setup[6], 0);
    await allowed(new Engine(setup.slice(0, 7)), setup[7], 1);
  });

  it("restores research, passing, and successive handoffs including wrapper bookkeeping", async () => {
    let state = await allowed(game(), "terrans up nav.", 0);
    state = await allowed(state, "nevlas up nav.", 1);
    await allowed(state, "terrans pass booster8", 0);
    const after = await allowed(game(), "p1 up nav.", 0);
    expect((after as any).undoCheckpoint.before.undoCheckpoint).to.equal(undefined);
  });

  it("blocks partial turns and moves where the submitter is still an active actor", () => {
    const before = new Engine(setup.slice(0, 4));
    const after = move(json(before), setup[4], 1); // p2 must place its second mine
    expect(currentPlayer(after)).to.equal(1);
    expect(canUndoMove(before, after, 1)).to.equal(false);
    const partial = move(json(game()), "terrans up nav", 0);
    expect(canUndoMove(game(), partial, 0)).to.equal(false);
  });

  it("blocks premove-only saves, opponent premoves and even queues that have not executed", () => {
    const before = game();
    const queued = queue(before, 1, ["nevlas up nav."]);
    expect(logLength(queued)).to.equal(logLength(before));
    expect(toSave(queued)).not.to.equal(undefined);
    expect(canUndoMove(before, queued, 1)).to.equal(false);
    const after = move(json(queued), "terrans up nav.", 0);
    expect(after.moveHistory.slice(logLength(queued)).some((entry) => entry.startsWith("nevlas "))).to.equal(true);
    expect(canUndoMove(queued, after, 0)).to.equal(false);
    // The move is unaffordable, so no opponent history line is appended; its queued choice
    // must not be silently erased by the ordinary replay cancellation path either.
    const blocked = queue(game(), 1, ["nevlas up nav."]);
    blocked.players[1].data.knowledge = 0;
    const blockedAfter = move(json(blocked), "terrans up nav.", 0);
    expect(canUndoMove(blocked, blockedAfter, 0)).to.equal(false);
  });

  it("blocks automatic opponent leech decisions even when they are free", () => {
    const before = game();
    const after = move(json(before), "terrans build ts -1x2.", 0);
    expect(after.moveHistory.slice(logLength(before)).some((entry) => entry.startsWith("nevlas charge"))).to.equal(
      true
    );
    expect(canUndoMove(before, after, 0)).to.equal(false);
  });

  for (const auction of [AuctionVariant.Silent, AuctionVariant.PreferenceSplit]) {
    it(`blocks ${auction} collection, replacement without log growth, and resolution`, () => {
      let state = new Engine(
        [
          "init 3 compact-sealed-bids",
          ...(auction === AuctionVariant.Silent
            ? ["p1 banFaction terrans", "p2 banFaction lantids", "p3 banFaction hadsch-hallas"]
            : []),
          "p1 faction itars",
          "p2 faction xenos",
          "p3 faction taklons",
        ],
        { auction, auctionBudget: 60 }
      );
      const command = auction === AuctionVariant.Silent ? "silentBid" : "preferenceBid";
      for (const [seat, amounts] of [
        [1, "20 xenos 20 taklons 20"],
        [0, "21 xenos 19 taklons 20"],
        [1, "19 xenos 21 taklons 20"],
        [2, "18 xenos 22 taklons 20"],
      ] as [number, string][]) {
        const before = json(state);
        state = move(json(state), `p${seat + 1} ${command} itars ${amounts}`, seat);
        expect(canUndoMove(before, state, seat)).to.equal(false);
        if (seat === 1 && amounts.startsWith("19")) expect(logLength(state)).to.equal(logLength(before));
      }
    });
  }

  it("fails closed on malformed/stripped/ended games and invalid seats without mutating inputs", async () => {
    const before = game();
    const after = await allowed(before, "terrans up nav.", 0);
    for (const seat of [-1, 2, 0.5, NaN, undefined]) expect(canUndoMove(before, after, seat)).to.equal(false);
    for (const bad of [
      null,
      undefined,
      {},
      { ...json(before), players: [] },
      { ...json(before), moveHistory: [] },
      { ...json(before), ended: true },
      { ...json(before), map: null },
      stripSecret(before, 0),
    ]) {
      expect(canUndoMove(bad as Engine, after, 0)).to.equal(false);
    }
    for (const bad of [
      { ...json(after), ended: true },
      { ...json(after), players: json(after.players).slice(0, 1) },
      stripSecret(after, 0),
    ]) {
      expect(canUndoMove(before, bad, 0)).to.equal(false);
    }
    expect((stripSecret(after, 0) as any).undoCheckpoint).to.equal(undefined);
    expect((stripSecret(after) as any).undoCheckpoint).to.equal(undefined);
    const changed = json(after);
    changed.moveHistory[0] = "init 2 different-secret-seed";
    expect(canUndoMove(before, changed, 0)).to.equal(false);
    changed.moveHistory = json(after.moveHistory);
    changed.options.automaSeed = "changed-secret";
    expect(canUndoMove(before, changed, 0)).to.equal(false);
  });

  it("survives BGS draining transient messages between eligibility and replay", async () => {
    const before = game();
    const after = await allowed(before, "terrans up nav.", 0);
    (after as any).messages = ["Round notification"];
    expect(canUndoMove(before, json(after), 0)).to.equal(true);
    const persisted = messages(json(after)).data;
    const restored = await replay(json(persisted), { to: logLength(before) });
    expect(undoPosition(restored)).to.deep.equal(undoPosition(before));
  });

  it("invalidates an offer after settings, queue edits, or an unexplained state mutation", async () => {
    const before = game();
    const after = await allowed(before, "terrans up nav.", 0);
    const changed = json(after);
    setPlayerSettings(changed, 1, { autoCharge: "0" });
    expect(canUndoMove(before, changed, 0)).to.equal(false);
    await replay(changed, { to: logLength(before) }).then(
      () => {
        throw new Error("A stale BGS grant must not fall through to ordinary replay");
      },
      (error) => expect(error.message).to.equal("This undo offer is no longer current")
    );
    expect(canUndoMove(before, queue(after, 0, []), 0)).to.equal(false);
    const corrupted = json(after);
    corrupted.players[0].data.victoryPoints++;
    expect(canUndoMove(before, corrupted, 0)).to.equal(false);
  });

  it("rejects the final saved pass that actually ends the game", () => {
    let state = game();
    for (const seat of [0, 1]) setPlayerSettings(state, seat, { autoIncome: true });
    for (let turn = 0; turn < 12; turn++) {
      state.generateAvailableCommandsIfNeeded();
      const seat = currentPlayer(state) as number;
      const pass = state.findAvailableCommand(seat, Command.Pass);
      const before = json(state);
      state = move(json(state), `p${seat + 1} pass ${pass.data.boosters[0] ?? ""}`.trim(), seat);
      if (state.ended) {
        expect(before.ended).to.equal(false);
        expect(logLength(state)).to.be.greaterThan(logLength(before));
        expect(canUndoMove(before, state, seat)).to.equal(false);
        return;
      }
    }
    throw new Error("Expected six rounds of legal passes to end the game");
  });

  it("does not grant multiplayer undo for solo Automa, including private-deck changes", async () => {
    const before = await init(1, [], {}, "solo-undo");
    const after = json(before);
    after.moveHistory.push("p1 faction terrans");
    expect(canUndoMove(before, after, 0)).to.equal(false);
    expect(canUndoMove(stripSecret(before, 0), stripSecret(after, 0), 0)).to.equal(false);
  });
});
