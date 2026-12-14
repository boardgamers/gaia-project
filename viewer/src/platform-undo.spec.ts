import { expect, it } from "vitest";
import {
  isPlatformUndoActive,
  listenPlatformUndoMessages,
  mergePlatformUndo,
  nextCountdownTickMs,
  parsePlatformUndoMessage,
  remainingUndoSeconds,
} from "./platform-undo";

it("merges a protocol boolean with a deadline in either arrival order", () => {
  const timed = mergePlatformUndo(undefined, true, 5000);
  expect(mergePlatformUndo(timed, true)).toEqual(timed);
  expect(mergePlatformUndo(mergePlatformUndo(undefined, true), true, 5000)).toEqual(timed);
  expect(mergePlatformUndo(timed, false)).toEqual({ available: false, expiresAt: null });
  expect(mergePlatformUndo(timed, true, null).expiresAt).toBeNull();
  expect(mergePlatformUndo(undefined, true).expiresAt).toBeNull();
});

it("parses both host message shapes and ignores malformed data", () => {
  expect(parsePlatformUndoMessage({ type: "undo:state", available: true, expiresAt: 5000 })).toEqual({
    available: true,
    expiresAt: 5000,
  });
  expect(parsePlatformUndoMessage({ type: "undo:available", available: false })).toEqual({
    available: false,
    expiresAt: null,
  });
  expect(parsePlatformUndoMessage({ type: "undo:state", available: true, expiresAt: "wrong" })).toEqual({
    available: true,
  });
  expect(parsePlatformUndoMessage({ type: "undo:available", available: "true" })).toBeNull();
});

it("counts down at whole-second boundaries and expires, while solo undo remains untimed", () => {
  const timed = mergePlatformUndo(undefined, true, 5000);
  expect(remainingUndoSeconds(timed, 3001)).toBe(2);
  expect(remainingUndoSeconds(timed, 4000)).toBe(1);
  expect(nextCountdownTickMs(5000, 3001)).toBe(1019);
  expect(remainingUndoSeconds(timed, 5000)).toBe(0);
  expect(isPlatformUndoActive(timed, 5000)).toBe(false);
  expect(nextCountdownTickMs(5000, 5000)).toBeNull();
  const solo = mergePlatformUndo(undefined, true);
  expect(isPlatformUndoActive(solo, 1000000)).toBe(true);
  expect(remainingUndoSeconds(solo, 1000000)).toBeNull();
});

it("accepts only the embedding parent's messages and detaches on cleanup", () => {
  const parent = {} as Window;
  let listener: (event: MessageEvent) => void = () => {};
  const received: unknown[] = [];
  const win = {
    parent,
    addEventListener(_type: string, callback: EventListenerOrEventListenerObject) {
      listener = callback as (event: MessageEvent) => void;
    },
    removeEventListener(_type: string, callback: EventListenerOrEventListenerObject) {
      if (listener === callback) listener = () => {};
    },
  } as unknown as Window;
  const remove = listenPlatformUndoMessages(win, (available, expiresAt) => received.push([available, expiresAt]));
  listener({
    source: {} as Window,
    data: { type: "undo:available", available: true, expiresAt: 5000 },
  } as MessageEvent);
  expect(received).toEqual([]);
  listener({ source: parent, data: { type: "undo:available", available: true, expiresAt: 5000 } } as MessageEvent);
  expect(received).toEqual([[true, 5000]]);
  remove();
  listener({ source: parent, data: { type: "undo:available", available: false } } as MessageEvent);
  expect(received).toHaveLength(1);
});
