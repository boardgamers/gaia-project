export interface PlatformUndoState {
  available: boolean;
  expiresAt: number | null;
}

export const EMPTY_PLATFORM_UNDO: PlatformUndoState = { available: false, expiresAt: null };

/** A boolean protocol callback must not erase a deadline supplied by the host message. */
export function mergePlatformUndo(
  current: PlatformUndoState | undefined,
  available: boolean,
  expiresAt?: number | null
): PlatformUndoState {
  if (!available) return EMPTY_PLATFORM_UNDO;
  return {
    available: true,
    expiresAt:
      typeof expiresAt === "number" && Number.isFinite(expiresAt)
        ? expiresAt
        : expiresAt === null
          ? null
          : current?.available
            ? current.expiresAt
            : null,
  };
}

export function parsePlatformUndoMessage(data: unknown): { available: boolean; expiresAt?: number | null } | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (record.type !== "undo:available" && record.type !== "undo:state") return null;
  if (typeof record.available !== "boolean") return null;
  if (!record.available) return { available: false, expiresAt: null };
  if (record.expiresAt === null || (typeof record.expiresAt === "number" && Number.isFinite(record.expiresAt))) {
    return { available: true, expiresAt: record.expiresAt as number | null };
  }
  return { available: true };
}

export function isPlatformUndoActive(undo: PlatformUndoState | undefined, now = Date.now()): boolean {
  return !!undo?.available && (undo.expiresAt === null || undo.expiresAt > now);
}

export function remainingUndoSeconds(undo: PlatformUndoState | undefined, now = Date.now()): number | null {
  if (!undo?.available) return 0;
  if (undo.expiresAt === null) return null;
  return Math.max(0, Math.ceil((undo.expiresAt - now) / 1000));
}

export function nextCountdownTickMs(expiresAt: number, now = Date.now()): number | null {
  const left = expiresAt - now;
  if (left <= 0) return null;
  const remainder = left % 1000;
  return Math.min(remainder || 1000, left) + 20;
}

/** Only the embedding parent may control the undo offer, never other message senders. */
export function listenPlatformUndoMessages(
  win: Pick<Window, "addEventListener" | "removeEventListener" | "parent">,
  onUpdate: (available: boolean, expiresAt?: number | null) => void
): () => void {
  const listener = (event: MessageEvent) => {
    if (event.source !== win.parent) return;
    const parsed = parsePlatformUndoMessage(event.data);
    if (parsed) onUpdate(parsed.available, parsed.expiresAt);
  };
  win.addEventListener("message", listener);
  return () => win.removeEventListener("message", listener);
}
