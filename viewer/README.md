# gaia-viewer

A Vue.js / SVG UI for Gaia Project

## Play online at

Check out [boardgamers.space](https://boardgamers.space/boardgame/gaia-project)!

## Build and Run

In the viewer's folder:

```bash
pnpm install
npm run serve
```

And open localhost:8080 in the browser.

You can change [src/self-contained.ts](src/self-contained.ts) to change the initial setup: number of players, factions...

## History

The log uses a compact progressive expand/collapse ladder so mobile and finished games stay clean:

- **Active games** default to **Last turn** (since your previous own turn, or the latest turn for
  spectators).
- **Finished games** default to **End scoring** rather than dumping the entire game log at once.
- Stepping **+** (or clicking the footer action) expands one level at a time: **Last submission**
  (when the engine's saved `automation.lastSubmittedMove` checkpoint precedes automated moves/premoves),
  then the current round, then each earlier round, and finally **Entire game** (including setup).
- Stepping **−** collapses back along the exact same ladder all the way to hiding the log; clicking
  the header toggle hides or restores the log in one tap. Visibility is remembered: new turns and
  incoming game updates never reopen a collapsed log. Opening it explicitly saves the open state.
  Only visibility is persisted, not filters or expansion depth.

The `automation.lastSubmittedMove` checkpoint lives in server game state and advances only on manual
turn or plan submissions, not on premoves, bot turns, automatic charging, refreshes or reopening.
Toggle **Filter** in the header bar to combine players/factions, round, turn, action and building
type while preserving original turn numbers, resource totals and click-to-replay targets. `Y` toggles
between the default view and the entire game, and `H` toggles log visibility; inputs keep their own keys.

### Persisted log visibility on BGS

`hideLog` is a boolean preference (default `false`). All show/hide controls dispatch
`updateHideLog`; the launcher sends `viewer.updatePreference("hideLog", value)` via the BGS protocol.
Incoming host preference snapshots are authoritative, with a missing/nonboolean value defaulting
to open. Standalone previews use the guarded local-storage key `gaia-hide-log` instead.

**Release requirement:** before publishing this preference, register the following checkbox in
Gaia Project GameInfo version 3's existing complete `preferences` array (read fresh, preserve every
existing entry, then PUT only `{ preferences: ... }`):

```json
{ "name": "hideLog", "label": "Collapse move log", "type": "checkbox", "default": false }
```

BGS only saves declared preferences. Signed-in accounts retain the choice across visits; guests use
BGS's session preference state. Registration is required for account persistence and is separate
from the viewer build. The same preference applies to both viewer layouts.

Registered and verified on Gaia v3 (38 preferences) with viewer **5.23.8** and alternate viewer
**1.2.52**. Hosted spectator checks verified that collapsing survives replay updates, viewer-layout
switches and locale changes; reopening also carries across viewer-layout switches. Account-save
persistence uses BGS's declared-preference mechanism; a signed-in save/reload was not exercised.

Both the engine and viewer changes must be released to enable submission-based history on BGS;
the viewer alone still provides the filters and last-turn fallback. The alternate viewer inherits
the same history controls. After building the engine and packaging both viewers,
`npm run test:history:browser` checks both published bundles with a real queued plan, combined filters,
desktop/mobile layouts and locale switching.

## Offline pass-and-play

The hosted viewer can run multiple hot-seat games entirely on a single phone:

1. While online, open the app and choose **Offline games** (or open `?offline=1`).
2. Wait until the green banner says **App available offline**. On a phone, add Fight Club to the
   home screen for the most reliable way to launch it later.
3. Choose **New game**. Offline creation uses the same Lost Fleet setup preview, sector rotation,
   player count, faction-selection, ban-phase, and official center-sector controls as online creation,
   without lobby seats or invitations. It defaults to **Silent Auction** with the **Ban phase** enabled.
4. Create as many local games as needed and choose one from the offline lobby before passing the
   phone around. In airplane mode, opening the installed app falls back to this local lobby.

The first visit must be online so the browser can download and cache the web app. After that, the
app shell and game assets are cached, while each game's latest state is saved synchronously in this
browser profile after every command. A refresh, accidental close, or phone restart resumes the same
game, including a turn that was only partly entered. The original single-game save from v5.31.0 is
automatically imported into the offline lobby. Browser/site-data deletion also deletes the local
library, so use **Export backup** when a separate recoverable copy matters. Hosted multiplayer games
remain server-backed and are not copied into offline mode.

## Include in other projects

For now there are three ways to include the viewer:

- By importing individual components: If you want to integrate into an existing Vue APP, for example
- Through `index.ts`, the default export is the `launch` function: The viewer will create its own Vue App on the given selector
- Through `unpkg.com/@gaia-project/viewer`, which will set `window.gaiaViewer` or `global.gaiaViewer`. Here is an example:

```html
<script src="//unpkg.com/vue@^2/dist/vue.min.js"></script>
<script src="//unpkg.com/bootstrap-vue@^2/dist/bootstrap-vue.min.js"></script>

<script source="//unpkg.com/@gaia-project/viewer">
<link type="text/css" rel="stylesheet" href="//unpkg.com/@gaia-project/viewer/dist/package/viewer.css">
```

If you want something else, contact us.

### launch function

The default export, and `window.gaiaViewer.launch` / `global.gaiaViewer.launch` when included via a `script` tag, is a function taking a css selector as an argument. When executed, it instantiates a Game on the aformentioned element, and returns an `EventEmitter` that can be communicated with.

The EventEmitter has this interface:

```js
// Give the new game data to the viewer
emitter.emit("state", gameData);
// Update preferences
emitter.emit("preferences", { noFactionFill: true });
// Set player - choose either. If no player is set, then everyone can play
// in the same window
emitter.emit("player", { auth: "xxx" });
emitter.emit("player", { index: 0 });
// Listen for move actions
emitter.on("move", (move) => {
  /* send move to backend and give back result */
});
// Signals that a player's name was clicked
emitter.on("player:clicked", ({ name, index, auth }) => {
  /* ... */
});
```

If you want a self-contained game which plays in the browser with no interaction with your code, you can do:

```js
// via <script>
window.gaiaViewer.launchSelfContained("#my-selector");

// via import
import { launchSelfContained } from "@gaia-project/viewer";
```

## Shared accessibility preference

The BGS `colorBlind` boolean is shared across games and defaults to false. The viewer applies it live to the distinctive red/green planet borders. Declare `colorBlind` as a checkbox in the game metadata; the platform displays the global control instead of a per-game option. Sound follows the shared `sound` preference independently.
