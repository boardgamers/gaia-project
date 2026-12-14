# BGS asynchronous multiplayer handoff undo

BGS owns the undo window, its deadline, and the human/async authorization. The wrapper's synchronous
`canUndoMove(before, after, player)` adds Gaia's information-safety checks; it does not offer undo on
its own. Solo undo continues to use ordinary replay.

## Engine rollback

Gaia's ordinary `replay` rebuilds the public log, cancels private queues, retains automation counters,
and runs automatic moves. That is not an exact rollback. A successful completed wrapper `move` now
records a **single, private `undoCheckpoint`** for an eligible handoff. Its snapshot contains the entire
pre-submission position (including command caches, private audit trails, counters and submission
indices). The prior checkpoint is omitted: snapshots never nest and storage is bounded to one position.
The checkpoint itself is transport bookkeeping, not a game-state field restored by undo.

Eligibility fails closed unless both positions are unstripped, unfinished multiplayer games, the
submitter was acting and no longer is, no player in either roster is dropped, history grew without
replacing its prefix, and every appended entry is the submitter's. Sealed-auction bidding/resolution, Automa, queued choices, and changed opponent
plan records are excluded. Public Lost Fleet choices are treated like other open-information actions.
A saved state without a matching checkpoint is not eligible (including pre-upgrade saves, until their
next qualifying submission).

The checkpoint fingerprints the resulting position. Any intervening state, settings, or queue change
invalidates it. A stale checkpoint at the requested boundary rejects replay rather than falling back:
BGS does not recheck eligibility when consuming a grant, and settings updates do not clear that grant.
Transient `messages` are deliberately excluded from that fingerprint: BGS drains them
after checking eligibility but before saving the state later passed to `replay`. At the authorized
history boundary, replay restores the snapshot without running automation again. Both recording and
eligibility verify lossless JSON/Engine rehydration. Other replay boundaries keep the existing behavior.

`stripSecret` removes the entire checkpoint and marks its output `undoStripped`; public snapshots cannot
be passed back as trusted undo inputs. No checkpoint is exported in analysis positions.

## Viewer

`platform-undo.ts` combines protocol 0.11's boolean callback with parent-only `undo:available` messages
and newer `undo:state` events. Missing deadlines preserve an already received deadline; explicit `null`
means untimed solo undo. The shared take-back button shows seconds remaining, disappears on expiry,
and disables synchronously after a request. Deadline refreshes keep that request locked until an
unavailable message or a host state/log response arrives. The launcher checks the real clock again before sending
`viewer.undo()`. Timers and message listeners are removed on destruction.

`old-ui` inherits the same Game component, launcher and take-back control. The browser smoke script
exercises both bundles at mobile and desktop widths:

```sh
node viewer/scripts/undo-smoke.mjs
UNDO_SCREENSHOT=/tmp/moon-<session>-gaia-undo.png node viewer/scripts/undo-smoke.mjs
```

Build the engine, viewer and old-ui packages first. The optional screenshot captures the timed desktop
control. Engine unit tests compare every serialized position field after undo, excluding only the private
checkpoint bookkeeping; viewer tests cover merging, expiry, sender validation and request locking.
