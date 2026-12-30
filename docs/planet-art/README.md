# Planet artwork preview

Twelve standalone, transparent SVGs in [`viewer/src/assets/planets/`](../../viewer/src/assets/planets/) were extracted from the user-supplied sheets. `Gaia Planets.svg` supplies Ice, Terra, Desert, Titanium, Swamp, Oxide, Volcanic, Gaia and Transdim. `Gaia Planets w asteroids proto.svg` adds Asteroid (pink asteroid cluster) and Protoplanet (slate-blue sphere with cyan wisps). The updated `Gaia Planets.svg` also supplies Lost Planet (charcoal disk with white orbital ring and a faceted cube). **The dark circular artwork is Titanium and the purple artwork is Transdim** (corrected after the initial preview). The current assets use the complete twelve-drawing `Gaia Planets chroma brightness enhanced.svg` sheet, with its supplied brighter colours. The source sheets are **not** included here.

[`preview.png`](preview.png) shows the **actual Vue viewer** in a four-player round-4 game with the red Hadsch Hallas faction on turn. The game is replayed through move 214 of the checked-in `viewer/src/logic/charts/testdata/adv-tech-game-ended/test-case.json` fixture. The **overlapping Gaia planets** below the faction wheel switch the map, wheel, and Gaia scoring/research icons together. The current style is larger in front; click or press Enter/Space to swap it with the smaller alternative behind. There are no visible text labels, but an accessible label and tooltip describe the control. Flat is the default. The twelve SVGs are inlined into the IIFE so they work on BGS without any `public/` asset paths. All planet types now have illustrated artwork, including Lost Planet on the map, player-board counter, and unclaimed navigation-level-5 reward. Flat mode remains available for every planet. The volcanic illustration keeps an orange circular outline. [`gaia-scoring.png`](gaia-scoring.png) separately shows the updated Gaia research level 5 and Gaia final-scoring icons on a viewer setup that includes that final tile.

To regenerate all current standalone assets:

```bash
python3 docs/planet-art/extract.py --enhanced '/path/to/Gaia Planets chroma brightness enhanced.svg'
```

Historical extraction modes for the earlier sheets (the screenshots above predate the brightness refresh):

```bash
# Original nine-drawing edition (not the updated twelve-drawing sheet):
python3 docs/planet-art/extract.py '/path/to/original/Gaia Planets.svg'
# Add only the two Lost Fleet illustrations, leaving the original nine unchanged:
python3 docs/planet-art/extract.py --new-planets '/path/to/Gaia Planets w asteroids proto.svg'
# Add only Lost Planet from the updated twelve-drawing sheet:
python3 docs/planet-art/extract.py --lost-planet '/path/to/updated/Gaia Planets.svg'
```

To view the real midgame position locally:

```bash
cd viewer && npm run serve
# open http://localhost:8080/planet-art/midgame.html
```

`midgame.html` reads `midgame.json` (the fixture's options plus the first 214 moves), sets the local illustrated preference and redirects to the viewer's existing replay-state URL. The live game still runs through the normal Vue viewer and rules engine. Use the wheel control to switch back to Flat. This preview does not fetch another player's BGS game or require their credentials.

## BGS preference registration

The control dispatches `updatePlanetArtwork` and the hosted launcher sends `viewer.updatePreference("illustratedPlanets", value)` via `@boardgamers/protocol`. The host's `preferences` event is canonical; a standalone preview also remembers the choice in local storage. **Durable BGS account storage requires a declared checkbox on Gaia Project GameInfo version 3.** A BGS admin must read that version's existing complete `preferences` array, append the following entry (without removing any existing preferences), and PUT the whole array to `/api/admin/gameinfo/gaia-project/3` using a scoped admin token:

```json
{ "name": "illustratedPlanets", "label": "Illustrated planets", "type": "checkbox", "default": false }
```

A preferences-only PUT leaves the engine and viewer version fields unchanged. **Registered and verified on Gaia v3 (37 preferences) alongside viewer 5.23.4 on 2026-12-29.** BGS persists declared preferences for signed-in accounts; guests only keep an in-memory BGS preference for their session. Do not expose the admin token to the viewer.

To regenerate the position from the checked-in fixture:

```bash
python3 - <<'PY'
import json
from pathlib import Path
fixture = json.loads(Path('viewer/src/logic/charts/testdata/adv-tech-game-ended/test-case.json').read_text())
data = {'options': fixture['options'], 'moveHistory': fixture['moveHistory'][:214]}
Path('viewer/public/planet-art/midgame.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')
PY
```
