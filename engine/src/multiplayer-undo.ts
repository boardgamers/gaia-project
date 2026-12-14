import crypto from "crypto";
import { isEqual } from "lodash";
import Engine from "./engine";
import { Phase } from "./enums";

/** Server-only, single-handoff rollback data. Never nest checkpoints or send them to a viewer. */
export type UndoCheckpoint = {
  player: number;
  to: number;
  before: Record<string, any>;
  afterHash: string;
};

type UndoData = Engine & { undoCheckpoint?: UndoCheckpoint; undoStripped?: boolean; noSave?: boolean };

/** The checkpoint is transport bookkeeping, not part of the position it restores. */
export function undoPosition(engine: Engine): Record<string, any> {
  // Omit the old snapshot BEFORE serializing: do not repeatedly traverse a full prior position.
  const { undoCheckpoint: _checkpoint, ...position } = engine instanceof Engine ? engine.toJSON() : engine;
  return JSON.parse(JSON.stringify(position));
}

function fingerprint(engine: Engine): string {
  // Sort object keys: Mongo/worker serialization need not preserve insertion order.
  const sorted = (value: any): any =>
    Array.isArray(value)
      ? value.map(sorted)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, sorted(value[key])])
          )
        : value;
  const position = undoPosition(engine);
  // BGS drains notifications after canUndoMove but before persisting the state used by replay.
  delete position.messages;
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(sorted(position)))
    .digest("hex");
}

function valid(data: UndoData, player: number): boolean {
  return !!(
    data &&
    !data.undoStripped &&
    data.ended === false &&
    data.newTurn === true &&
    !data.automa &&
    !data.noSave &&
    Array.isArray(data.players) &&
    data.players.length >= 2 &&
    data.players.length <= 4 &&
    Number.isInteger(player) &&
    player >= 0 &&
    player < data.players.length &&
    // A dropped seat anywhere in the roster makes this a different multiplayer decision context,
    // even if neither the submitter nor the next actor is that seat.
    data.players.every((p, seat) => p && p.player === seat && p.data && !p.isAutoma && !p.dropped) &&
    data.map &&
    data.options &&
    (data.availableCommands === null || Array.isArray(data.availableCommands)) &&
    Array.isArray(data.moveHistory) &&
    data.moveHistory.length > 0 &&
    data.moveHistory.every((entry) => typeof entry === "string") &&
    /^init [2-4] \S+/.test(data.moveHistory[0]) &&
    Object.values(Phase).includes(data.phase)
  );
}

export function isUndoHandoff(
  before: UndoData,
  after: UndoData,
  player: number,
  currentPlayer: (engine: Engine) => number | number[] | undefined
): boolean {
  if (!valid(before, player) || !valid(after, player) || before.players.length !== after.players.length) return false;
  const sealed = [Phase.SetupSilentBid, Phase.SetupPreferenceBid];
  if (sealed.includes(before.phase) || sealed.includes(after.phase)) return false;
  const actors = (data: Engine) => {
    const current = currentPlayer(Engine.fromData(undoPosition(data)));
    return Array.isArray(current) ? current : current === undefined ? [] : [current];
  };
  const next = actors(after);
  if (!actors(before).includes(player) || next.includes(player) || !next.length) return false;
  if (next.some((seat) => !after.players[seat] || after.players[seat].dropped)) return false;
  const to = before.moveHistory.length;
  if (after.moveHistory.length <= to || !isEqual(before.moveHistory, after.moveHistory.slice(0, to))) return false;
  for (const entry of after.moveHistory.slice(to)) {
    const [actor] = entry.trim().split(/\s+/);
    if (actor !== `p${player + 1}` && actor !== before.players[player].faction) return false;
    if (/\b(?:silentBid|preferenceBid)\b/.test(entry)) return false;
  }
  // All seeded setup is public in multiplayer. Automa (the only secret deck) is excluded above.
  // Also reject auction resolution or changes to seeds/configuration outside the submitted move.
  for (const key of [
    "options",
    "silentAuctionBids",
    "silentAuctionLog",
    "preferenceSplitBids",
    "preferenceSplitResult",
  ]) {
    if (!isEqual(before[key], after[key])) return false;
  }
  // Ordinary replay cancels queues. Do not authorize an undo that would erase any queued choice,
  // even a blocked queue that didn't append a history entry. Retained audit trails must not change.
  for (const data of [before, after]) {
    if (Object.values(data.automation?.plans ?? {}).some((plan) => plan.moves.length > 0)) return false;
  }
  for (let seat = 0; seat < before.players.length; seat++) {
    if (seat !== player && !isEqual(before.automation?.plans?.[seat], after.automation?.plans?.[seat])) return false;
  }
  return true;
}

/** Called only by the wrapper after a successful completed submission. Bounded to one position. */
export function recordUndoCheckpoint(
  before: Engine,
  after: Engine,
  player: number,
  currentPlayer: (engine: Engine) => number | number[] | undefined
) {
  delete (after as UndoData).undoCheckpoint;
  try {
    if (!isUndoHandoff(undoPosition(before) as Engine, undoPosition(after) as Engine, player, currentPlayer)) return;
    const position = undoPosition(before);
    // Fail closed on old/malformed state that cannot survive normal engine rehydration exactly.
    if (!isEqual(undoPosition(Engine.fromData(JSON.parse(JSON.stringify(position)))), position)) return;
    (after as UndoData).undoCheckpoint = {
      player,
      to: before.moveHistory.length,
      before: position,
      afterHash: fingerprint(after),
    };
  } catch {
    // Undo eligibility must never turn a valid move into a failed save.
  }
}

/** The hash invalidates the checkpoint after any intervening queue, settings or player mutation. */
export function restoreUndoCheckpoint(engine: Engine, to: number): Engine | undefined {
  const checkpoint = (engine as UndoData).undoCheckpoint;
  if (!checkpoint || checkpoint.to !== to) return;
  // BGS does not re-run canUndoMove when consuming a grant, and settings updates do not
  // clear the grant. Never silently fall through to ordinary replay for a stale checkpoint.
  if ((engine as UndoData).undoStripped || checkpoint.afterHash !== fingerprint(engine)) {
    throw new Error("This undo offer is no longer current");
  }
  const restored = Engine.fromData(JSON.parse(JSON.stringify(checkpoint.before)));
  if (!isEqual(undoPosition(restored), checkpoint.before)) throw new Error("Cannot restore this undo checkpoint");
  return restored;
}

export function canUndoHandoff(
  before: Engine,
  after: Engine,
  player: number,
  currentPlayer: (engine: Engine) => number | number[] | undefined
): boolean {
  try {
    if (!isUndoHandoff(undoPosition(before) as Engine, undoPosition(after) as Engine, player, currentPlayer))
      return false;
    if ((after as UndoData).undoCheckpoint?.player !== player) return false;
    const restored = restoreUndoCheckpoint(after, before.moveHistory.length);
    return !!restored && isEqual(undoPosition(restored), undoPosition(before));
  } catch {
    return false;
  }
}
