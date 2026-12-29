<template>
  <svg class="space-map-canvas" :viewBox="viewBox">
    <definitions />
    <g :transform="`rotate(${mapRotationDeg})`">
      <use
        v-for="slot in draftSlots"
        :key="`draft-${slot.q}x${slot.r}`"
        xlink:href="#space-hex"
        :transform="`translate(${hexCenter(slot).x * spread}, ${hexCenter(slot).y * spread})`"
        fill="transparent"
        stroke="currentColor"
        stroke-width="0.03"
        opacity="0.3"
        pointer-events="none"
      />
      <Sector
        v-for="center in this.sectors"
        :center="center"
        :key="`${center.q}x{center.r}`"
        :contentRotation="mapRotationDeg"
        :style="`transform: translate(${hexCenter(center).x * spread}px, ${hexCenter(center).y * spread}px) rotate(${
          rotation(center) * 60
        }deg);`"
      />
      <SpaceHex
        v-for="hex in looseHexes"
        :key="hex.toString()"
        :transform="`translate(${displayedHexCenter(hex).x}, ${displayedHexCenter(hex).y})`"
        :hex="hex"
        :isCenter="false"
        :contentRotation="mapRotationDeg"
      />
      <!-- Moweyds Power Rings, drawn as one layer on top of every hex rather than inside the hex
           that carries them. The ring is stroked ON the hex border, so half its width lies in the
           neighbouring cells: from inside a hex it survives only on the sides whose neighbours were
           painted earlier, and the sides painted later cut it down to half thickness (SVG has no
           z-index - paint order is document order). That is why a ring on a sector hex used to look
           lopsided while one on a loose hex - always drawn after every sector - looked right. Here
           every ring is painted last, so all six sides come out the same. -->
      <use
        v-for="ring in powerRings"
        :key="`power-ring-${ring.key}`"
        xlink:href="#space-hex"
        :class="['space-hex-power-ring', ring.planet]"
        :transform="ring.transform"
        pointer-events="none"
      />
      <text
        v-for="label in deepSpaceLabels"
        :key="`ds-${label.id}`"
        class="sector-name"
        data-sector-type="deep-space"
        :transform="`translate(${label.x}, ${label.y}) rotate(${-mapRotationDeg})`"
        x="0"
        y="0"
        dy="0.35"
      >
        {{ label.id }}
      </text>
      <circle
        v-for="(s, i) in highlightedSectors"
        :key="i"
        r="1"
        :style="`fill: ${i === 0 ? 'red' : 'back'}; transform: translate(${hexCenter(s).x * 1.01}px, ${
          hexCenter(s).y * 1.01
        }px)`"
      />
    </g>
    <FactionWheel
      class="faction-wheel"
      :transform="`translate(${bounds.left + 2.9 * wheelScaleRatio}, ${
        bounds.top + 2.9 * wheelScaleRatio
      }) scale(${wheelScale})`"
    />
    <!-- Safari versions that ignore transforms on nested svg elements still transform SVG groups. -->
    <g
      v-if="showCharts"
      class="space-map__chart-button"
      aria-label="Statistics"
      v-b-modal.chart-button
      role="button"
      :transform="`translate(${bounds.right - 1.9}, ${bounds.top + 1.4}) scale(0.1)`"
    >
      <svg viewBox="0 0 512 512" :height="(155 / 211) * 22" width="22" x="-11" y="-8">
        <rect width="512" height="512" fill="transparent" />
        <path
          d="M32,480h480v32H0V0h32v96h32v32H32v64h32v32H32v64h32v32H32v64h32v32H32V480z M96,336c0-26.5,21.484-48,48-48 c4.984,0,9.688,0.969,14.219,2.375l41.844-55.813C194.984,226.969,192,217.813,192,208c0-26.5,21.5-48,48-48s48,21.5,48,48 c0,5-0.969,9.688-2.391,14.219l55.797,41.844C349.031,259,358.156,256,368,256c2,0,3.875,0.344,5.812,0.594L429.5,145.25 c-8.312-8.625-13.5-20.313-13.5-33.25c0-26.5,21.5-48,48-48s48,21.5,48,48s-21.5,48-48,48c-2,0-3.875-0.344-5.812-0.594 L402.531,270.75C410.844,279.375,416,291.062,416,304c0,26.5-21.5,48-48,48s-48-21.5-48-48c0-4.969,0.969-9.688,2.375-14.219 l-55.797-41.844C258.969,253,249.828,256,240,256c-4.984,0-9.688-0.969-14.203-2.375l-41.859,55.781 C189.016,317.031,192,326.156,192,336c0,26.5-21.484,48-48,48S96,362.5,96,336z M448,112c0,8.844,7.156,16,16,16s16-7.156,16-16 s-7.156-16-16-16S448,103.156,448,112z M352,304c0,8.844,7.156,16,16,16s16-7.156,16-16s-7.156-16-16-16S352,295.156,352,304z M224,208c0,8.844,7.156,16,16,16s16-7.156,16-16s-7.156-16-16-16S224,199.156,224,208z M128,336c0,8.844,7.156,16,16,16 s16-7.156,16-16s-7.156-16-16-16S128,327.156,128,336z"
        />
      </svg>
    </g>
    <rect
      v-for="(planet, i) in terraformingColors"
      :key="planet"
      :class="['lost-fleet-terraform-swatch', 'planet-fill', planet]"
      width="0.9"
      height="0.9"
      :x="bounds.right - 7.5 + i * 1.05"
      :y="bounds.top + 0.3"
      v-b-tooltip.hover
      :title="`Terraforming board color ${i + 1}`"
      stroke="#1a1a1a"
      stroke-width="0.07"
    />
    <g
      v-for="(color, i) in colorLegend"
      :key="i"
      :transform="`translate(${bounds.left + 0.6}, ${bounds.top + 8 + 2 * i}) scale(.8)`"
    >
      <rect width="2" height="2" class="color-legend leech" :class="color.class" />
      <text class="color-legend" transform="translate(1, 1.55)">{{ color.text }}</text>
    </g>
  </svg>
</template>

<script lang="ts">
import Engine, {
  classifySectorId,
  Expansion,
  GaiaHex,
  hasExpansion,
  LostFleetSectorType,
  Phase,
  Planet,
  SpaceMap as SpaceMapData,
} from "@gaia-project/engine";
import { lostFleetTerraformingBoard } from "@gaia-project/engine/src/factions";
import { findDeepSpaceNotches, findInterspaceHoles } from "@gaia-project/engine/src/lost-fleet-map";
import { CubeCoordinates, Hex } from "hexagrid";
import Vue from "vue";
import { Component } from "vue-property-decorator";
import type { MapMode } from "../data/actions";
import { MapModeType } from "../data/actions";
import { deepSpaceOffset, displayedHexCenter, HEX_SPREAD, hexCenter } from "../graphics/hex";
import { factionPiecePlanet } from "../graphics/utils";
import { gameSeed, isBeforeRound1 } from "../logic/utils";
import FactionWheel from "./FactionWheel.vue";
import Sector from "./Sector.vue";
import SpaceHex from "./SpaceHex.vue";
import Definitions from "./definitions/Definitions.vue";

type Point = { x: number; y: number };

// Rendered (post scale(0.65)) footprint of FactionWheel.vue's content, relative to its own
// translate anchor: the 7-planet ring is the dominant width contributor in the base game (local x
// in [-2.93, 2.93], +1 for the planet circles' own radius) and drives WHEEL_WIDTH_BASE. In Lost
// Fleet, Asteroid/Protoplanet sit in their own column to the right of the ring instead of a 3rd/4th
// slot below it (FactionWheel.vue's extraPlanetSlots): that column reaches local x = ring radius
// (3) + margin (2.1) + its own circle radius (1) = 6.1, wider than the base ring, so Lost Fleet
// needs its own, larger WHEEL_WIDTH_LOST_FLEET. Height is still ring-vs-below-wheel-row dominated
// either way. See SpaceMap.spec.ts's "keeps the wheel ... in the left sidebar" test for the
// derivation. Both scale linearly with `wheelScale` below (measured at the reference scale 0.65).
const WHEEL_SCALE_REFERENCE = 0.65;
const WHEEL_WIDTH_BASE = 5.8;
const WHEEL_WIDTH_LOST_FLEET = 7;
const WHEEL_HEIGHT = 8.3;

// Local (pre-scale) content extents of FactionWheel.vue relative to its own (0,0) origin - the same
// footprint SpaceMap.spec.ts's wheel-clearance test measures against. Lost Fleet's Asteroid/
// Protoplanet column pushes the right edge to 6.1 (ring radius 3 + margin 2.1 + circle radius 1);
// the bottom keeps a small margin below the Gaia/Transdim row. Used by `wheelScale` to grow the
// rendered wheel until it just fills the frame's reserved top-left pocket without overlapping a hex.
// Includes the overlapping planet-art toggle (hit area x -1.6..1.6, y 6.15..8.1).
const WHEEL_LOCAL = { left: -4.25, right: 6.1, top: -4, bottom: 8.1 };
// Matches the template's `translate(bounds.left + WHEEL_ANCHOR_OFFSET * ratio, ...)` origin offset.
const WHEEL_ANCHOR_OFFSET = 2.9;

// Rendered footprint of the top-right UI, relative to `bounds.right`: the Tinkeroids/Moweyds
// terraforming swatches (visible pre-round-1) are wider than the chart-history icon (visible once
// every seat has a faction) - the two are never both meant to be the binding constraint at once,
// so `bounds` just reserves whichever is currently on screen.
const RIGHT_SWATCH_WIDTH = 7.5;
const RIGHT_ICON_WIDTH = 3;
const RIGHT_BAND_HEIGHT = 2.5;

// Small safety gap kept between a hex's own edge (radius 1) and the nearest UI content edge, on
// top of the content's own measured footprint.
const CLEARANCE = 0.3;

// translate() offset used by the color-legend template loop, plus its own per-item rendered size
// (a 2x2 rect at scale(.8)).
const LEGEND_TOP_OFFSET = 8;
const LEGEND_ITEM_HEIGHT = 2;
const LEGEND_ITEM_SIZE = 1.6;

/** The largest x among points whose y falls within [top, top + height], i.e. how far right hexes
 * reach into the given top band - the constraint on how much left-side room is actually free. */
function bandMinX(points: Point[], top: number, height: number): number {
  let min = Infinity;
  for (const p of points) {
    if (p.y <= top + height) {
      min = Math.min(min, p.x);
    }
  }
  return min;
}

/** Mirror of `bandMinX` for the right side. */
function bandMaxX(points: Point[], top: number, height: number): number {
  let max = -Infinity;
  for (const p of points) {
    if (p.y <= top + height) {
      max = Math.max(max, p.x);
    }
  }
  return max;
}

@Component<SpaceMap>({
  components: {
    FactionWheel,
    Definitions,
    Sector,
    SpaceHex,
  },
})
export default class SpaceMap extends Vue {
  hexCenter(hex: CubeCoordinates) {
    return hexCenter(hex);
  }

  displayedHexCenter(hex: GaiaHex) {
    return displayedHexCenter(hex, this.map.grid);
  }

  /** Exposed for the template, which places sectors and loose hexes at the same 1% spread. */
  get spread(): number {
    return HEX_SPREAD;
  }

  /**
   * One entry per hex carrying a Moweyds Power Ring, positioned exactly the way the hex itself is:
   * a loose hex through the plain spread translate the template gives it, a sector hex through its
   * sector's `translate ... rotate ... translate` chain (the <Sector> placement above, then
   * Sector.vue's own per-hex `centerOffset`). A sector holds every hex within 2 of its center - the
   * radius-2 hexagon Sector.vue lists - so that is how a hex finds the sector drawing it.
   */
  get powerRings(): { key: string; transform: string; planet: Planet }[] {
    const rings: { key: string; transform: string; planet: Planet }[] = [];
    for (const hex of this.map.grid.values()) {
      const player = hex.data.powerRing;
      if (player === undefined || player === null) {
        continue;
      }
      rings.push({
        key: hex.toString(),
        transform: this.hexTransform(hex),
        planet: factionPiecePlanet(this.engine.player(player).faction),
      });
    }
    return rings;
  }

  /** Where `hex` ends up on screen, as an SVG transform in the rotated board's own coordinates. */
  private hexTransform(hex: GaiaHex): string {
    const spread = (point: Point) => `translate(${point.x * HEX_SPREAD}, ${point.y * HEX_SPREAD})`;
    if (classifySectorId(hex.data.sector) !== LostFleetSectorType.Space) {
      const point = this.displayedHexCenter(hex);
      return `translate(${point.x}, ${point.y})`;
    }
    const center = this.sectors.find((sector) => this.map.distance(sector, hex) <= 2);
    if (!center) {
      return spread(hexCenter(hex));
    }
    const offset = hexCenter({ q: hex.q - center.q, r: hex.r - center.r });
    return `${spread(hexCenter(center))} rotate(${this.rotation(center) * 60}) translate(${offset.x}, ${offset.y})`;
  }

  get highlightedSectors(): CubeCoordinates[] {
    return this.$store.state.context.highlighted.sectors;
  }

  get sectors(): CubeCoordinates[] {
    return this.map.configuration().centers;
  }

  get draftSlots(): CubeCoordinates[] {
    if (!this.isLostFleet || !this.engine.options.customBoardSetup || this.engine.phase !== Phase.SetupBoard) return [];
    const centers = this.sectors;
    return [
      ...centers.flatMap((center) => Hex.hexagon(2).map((hex) => new Hex(center.q + hex.q, center.r + hex.r))),
      ...findInterspaceHoles(centers),
      ...findDeepSpaceNotches(centers).flat(),
    ].filter((cell) => !this.map.grid.get(cell));
  }

  get looseHexes(): GaiaHex[] {
    return Array.from(this.map.grid.values())
      .filter((hex) => classifySectorId(hex.data.sector) !== LostFleetSectorType.Space)
      .sort((a, b) => a.q - b.q || a.r - b.r || a.s - b.s);
  }

  /**
   * One label per physical Deep Space tile (3 mutually-adjacent hexes sharing a `DS<id>_<0-2>`
   * sector id), centered on the centroid of its 3 hexes rather than pinned to one of them - a
   * single hex within the tile can hold a planet, and the old per-hex badge (anchored to hex 0)
   * sat right on top of it. Styled via the same `.sector-name` class as the big Space-sector
   * numbers (task: "match sector label styling"), not the small badge font.
   */
  get deepSpaceLabels(): { id: string; x: number; y: number }[] {
    const groups = new Map<string, GaiaHex[]>();
    for (const hex of this.looseHexes) {
      if (classifySectorId(hex.data.sector) === LostFleetSectorType.DeepSpace) {
        const id = hex.data.sector.split("_")[0].replace(/^DS/, "");
        const list = groups.get(id);
        if (list) {
          list.push(hex);
        } else {
          groups.set(id, [hex]);
        }
      }
    }
    return Array.from(groups.entries()).map(([id, hexes]) => {
      const centers = hexes.map((h) => this.displayedHexCenter(h));
      const x = centers.reduce((sum, c) => sum + c.x, 0) / centers.length;
      const y = centers.reduce((sum, c) => sum + c.y, 0) / centers.length;
      return { id, x, y };
    });
  }

  rotation(center: CubeCoordinates) {
    return this.$store.state.context.rotation.get(`${center.q}x${center.r}`) || 0;
  }

  get engine(): Engine {
    return this.$store.state.data;
  }

  get showCharts(): boolean {
    return !this.engine.players.some((p) => !p.faction);
  }

  get map(): SpaceMapData {
    return this.engine.map;
  }

  get isLostFleet(): boolean {
    return hasExpansion(this.engine.expansions, Expansion.LostFleet);
  }

  /**
   * The Tinkeroids/Moweyds shared terraforming-color row (RULES_CLARIFICATIONS.md §B5), shown as 7
   * plain bordered squares in the map's top-right corner, visible only through round-1 setup
   * (initial mine/ship placement) - once round 1 actually begins, the terraforming board has done
   * its job (every relevant player's cost-3 colors are locked onto their own faction board) and
   * these squares would just be redundant map clutter for the rest of the game. The setup-preview
   * screen's own scratch engine never advances past round 0 (see `isBeforeRound1`'s doc comment),
   * so the squares stay visible there unconditionally.
   */
  get terraformingColors(): Planet[] {
    if (!this.isLostFleet || !isBeforeRound1(this.engine) || this.engine.players.every((player) => !!player.faction)) {
      return [];
    }
    const seed = gameSeed(this.engine);
    return this.engine.lostFleetTerraformingRow ?? (seed ? lostFleetTerraformingBoard(seed) : []);
  }

  /**
   * Whole-board rotation (hex-grid-aligned, i.e. a multiple of 60deg so every hex/sector still
   * looks "upright" like a physically-rotated tile - same visual language as the existing
   * per-sector rotation), chosen per player count so the board's longest diagonal runs from the
   * bottom-left to the top-right of the rendered viewBox, instead of minimizing raw bounding-box
   * width (the previous approach, which actually made the reserved wheel gutter WORSE - see
   * below). Measured once against the fixed (seed-independent) Lost Fleet sector-center + loose-hex
   * layout for each player count (`engine/map-geom-tmp.ts`-style brute-force diagonal + per-rotation
   * bbox check, not guessed): 3p's longest diagonal is closest to that 45deg orientation at 0deg
   * (was wrongly rotated 120deg before, which is ~38deg further off); 4p's is closest at 60deg (was
   * 0deg before, ~53deg further off). 2p's board is exactly 6-fold symmetric (identical bbox at
   * every rotation), so 60deg is a free improvement in diagonal alignment with no width/height cost
   * either way.
   *
   * This pays off beyond just the diagonal look: `bounds()` below only widens the viewBox past the
   * tight hex bbox when the wheel doesn't already fit in the naturally-empty top-left corner. Under
   * the old rotations, 3p/4p had NO such corner (diagonal ran closer to vertical), so the wheel
   * forced a full extra ~5.5-unit gutter down the entire left edge - which read as a permanent
   * reserved column since the wheel itself only occupies the top few units of that band. Under these
   * rotations, the diagonal orientation opens up a real top-left pocket that's already
   * wheel-sized, so that gutter drops to 0 and the final viewBox is smaller in BOTH dimensions than
   * before, despite the raw (unpadded) hex bounding box being nominally wider. 2p has no such corner
   * at any rotation (it's the compact, fully-symmetric board) and keeps the same fixed gutter as
   * before - not a regression, just nothing to exploit there.
   */
  get mapRotationDeg(): number {
    if (this.engine.automa) return 30;
    if (!this.isLostFleet) {
      return 0;
    }
    return this.engine.players.length === 3 ? 0 : 60;
  }

  /**
   * The left-gutter width the *frame* reserves for the wheel, expressed as a scale relative to
   * `WHEEL_SCALE_REFERENCE`. This is fixed per player count on purpose: it - not the rendered wheel
   * size - is what `bounds` uses to size (and, for 2p, symmetrically center) the map, so growing the
   * rendered wheel to fill its pocket (see `wheelScale`) never shifts or shrinks the map. 2p Lost
   * Fleet reserves a smaller gutter (0.4) because its board is fully 6-fold symmetric (see
   * `mapRotationDeg`) - any left gutter is mirrored to the right, so an oversized reserve would eat
   * into the whole board's scale. 3p/4p's diagonal rotation opens a natural wheel-sized pocket at the
   * reference scale, so they reserve the full reference gutter.
   */
  get wheelReserveScale(): number {
    return this.isLostFleet && this.engine.players.length === 2 ? 0.4 : WHEEL_SCALE_REFERENCE;
  }

  get wheelReserveRatio(): number {
    return this.wheelReserveScale / WHEEL_SCALE_REFERENCE;
  }

  /**
   * The wheel's actual render scale: the largest scale whose rendered footprint (WHEEL_LOCAL,
   * anchored exactly as the template places it) still fits inside the frame's reserved top-left
   * pocket without overlapping any hex (each inflated by its own 1-unit radius) or spilling past the
   * frame. This keeps the color wheel "as big as possible" for every board while leaving the
   * centered, same-size map (driven by `wheelReserveScale`, not this) completely untouched - the
   * wheel just fills whatever slack the fixed reservation left over. Never returns less than
   * `wheelReserveScale`, which fits by construction.
   */
  get wheelScale(): number {
    if (!this.isLostFleet) {
      return WHEEL_SCALE_REFERENCE;
    }
    const b = this.bounds;
    const points = this.rotatedPoints;
    const reserve = this.wheelReserveScale;
    if (points.length === 0) {
      return reserve;
    }
    const fits = (s: number): boolean => {
      const anchor = WHEEL_ANCHOR_OFFSET * (s / WHEEL_SCALE_REFERENCE);
      const left = b.left + anchor + WHEEL_LOCAL.left * s;
      const right = b.left + anchor + WHEEL_LOCAL.right * s;
      const top = b.top + anchor + WHEEL_LOCAL.top * s;
      const bottom = b.top + anchor + WHEEL_LOCAL.bottom * s;
      if (right > b.right || bottom > b.bottom) {
        return false;
      }
      for (const p of points) {
        if (p.x + 1 > left && p.x - 1 < right && p.y + 1 > top && p.y - 1 < bottom) {
          return false;
        }
      }
      return true;
    };
    if (!fits(reserve)) {
      return reserve;
    }
    let lo = reserve;
    let hi = 1.2;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  get wheelScaleRatio(): number {
    return this.wheelScale / WHEEL_SCALE_REFERENCE;
  }

  /**
   * Bounding box of every hex on the board (in rendered units, i.e. hexCenter * 1.01 like the
   * template's transforms, rotated by mapRotationDeg to match what's actually rendered), padded by
   * one hex radius, plus just enough extra room on the left (faction wheel + color legend) and
   * right (terraforming swatches / chart icon) for that UI to avoid overlapping hexes.
   *
   * This replaces a flat, always-on 5.6-unit left sidebar that reserved the same width for the
   * map's entire height, even though the wheel only occupies the top corner - on the taller Lost
   * Fleet 3p/4p layouts that wasted real width the map could otherwise fill (task: "map has too
   * much reserved white space"). Combined with `mapRotationDeg`'s diagonal-alignment rotation
   * (which opens a wheel-sized natural pocket for 3p/4p) and `wheelScale`'s smaller wheel for 2p
   * (which has no such pocket at any rotation), this band-limited reservation now sits close to 0
   * for every player count instead of a flat ~5.5 units.
   */
  /** Every hex center, rotated by `mapRotationDeg` to match what's actually rendered - used by
   * `bounds` so hex positions agree with what's actually on screen. */
  get rotatedPoints(): Point[] {
    const rad = (this.mapRotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const points: Point[] = [];
    for (const hex of [...this.map.grid.values(), ...this.draftSlots]) {
      const c = hexCenter(hex);
      const offset = "data" in hex ? deepSpaceOffset(hex as GaiaHex, this.map.grid) : { x: 0, y: 0 };
      const x = c.x * HEX_SPREAD + offset.x;
      const y = c.y * HEX_SPREAD + offset.y;
      points.push({ x: x * cos - y * sin, y: x * sin + y * cos });
    }
    return points;
  }

  get bounds(): { left: number; top: number; right: number; bottom: number } {
    const points = this.rotatedPoints;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    if (minX > maxX) {
      // no hexes (e.g. map not generated yet) - keep the old base-game frame
      return { left: -13, top: -11.5, right: 13, bottom: 12.5 };
    }
    // The compact 2p Lost Fleet board can safely use a slimmer horizontal frame. Together with its
    // slightly smaller wheel, this recovers enough scale for the map to stay at least as large after
    // adding the requested mobile page gutter.
    const horizontalHexPad = this.isLostFleet && this.engine.players.length === 2 ? 1.15 : 1.3;
    const verticalHexPad = 1.3;
    const tightLeft = minX - horizontalHexPad;
    const tightRight = maxX + horizontalHexPad;
    const top = minY - verticalHexPad;
    const bottom = maxY + verticalHexPad;

    // A hex's own edge sits `hexRadius` (1 unit) away from its center in every direction, so (a)
    // a hex just below a band's cutoff can still poke its top edge up into that band - query the
    // band with its height extended by hexRadius to catch those - and (b) once a band-relevant
    // hex's x is found, the content's near edge must clear that hex's OWN edge (bandX -+ radius),
    // plus a small extra CLEARANCE margin, not just clear the hex's bare center.
    const hexRadius = 1;

    const wheelWidth = (this.isLostFleet ? WHEEL_WIDTH_LOST_FLEET : WHEEL_WIDTH_BASE) * this.wheelReserveRatio;
    const wheelHeight = WHEEL_HEIGHT * this.wheelReserveRatio;
    const legendCount = this.colorLegend.length;
    const legendBottom =
      legendCount > 0 ? LEGEND_TOP_OFFSET + (legendCount - 1) * LEGEND_ITEM_HEIGHT + LEGEND_ITEM_SIZE : 0;
    const leftBandHeight = Math.max(wheelHeight, legendBottom);
    const leftLimit = bandMinX(points, top, leftBandHeight + hexRadius) - hexRadius - CLEARANCE - wheelWidth;
    const left = Math.min(tightLeft, leftLimit);

    const rightWidth = this.terraformingColors.length > 0 ? RIGHT_SWATCH_WIDTH : this.showCharts ? RIGHT_ICON_WIDTH : 0;
    const rightLimitTop = bandMaxX(points, top, RIGHT_BAND_HEIGHT + hexRadius) + hexRadius + CLEARANCE + rightWidth;

    const right = Math.max(tightRight, rightWidth > 0 ? rightLimitTop : tightRight);

    if (this.isLostFleet && this.engine.players.length === 2) {
      // The 2p hex field is symmetric around x=0. Frame the wheel/UI constraints symmetrically too,
      // so the board stays visually centered instead of carrying a one-sided wheel gutter.
      const halfWidth = Math.max(Math.abs(left), Math.abs(right));
      return { left: -halfWidth, top, right: halfWidth, bottom };
    }

    return { left, top, right, bottom };
  }

  get viewBox(): string {
    const b = this.bounds;
    return `${b.left} ${b.top} ${b.right - b.left} ${b.bottom - b.top}`;
  }

  get mapModes(): MapMode[] {
    return this.$store.getters.mapModes;
  }

  get colorLegend(): { class: string; text: string }[] {
    if (this.mapModes.find((m) => m.type === MapModeType.leech || m.type == MapModeType.federations)) {
      return Array.from({ length: 5 }, (_, i) => ({ class: `power${i + 1}`, text: String(i + 1) }));
    }
    return [];
  }
}
</script>

<style lang="scss">
.line-chart-icon {
  fill: currentColor;
  stroke: none;
}

// The Power Ring overlay (see the template) - styled here rather than in SpaceHex.vue because that
// is where the elements now live. Stroked on the hex border itself, so it reads as the hex's own
// glowing rim instead of a second, smaller hexagon inside a planet.
.space-hex-power-ring {
  fill: none;
  stroke-width: 0.2;
  pointer-events: none;
  opacity: 0.98;
  filter: drop-shadow(0 0 0.18px rgba(255, 255, 255, 0.55));

  &.a {
    stroke: var(--asteroid);
  }

  &.p {
    stroke: var(--protoplanet);
  }

  &:not(.a):not(.p) {
    stroke: #f7d35c;
  }
}

.color-legend {
  stroke: black;
  stroke-width: 0.1px;
  font-size: 1.5px;
  text-anchor: middle;
}
text.color-legend {
  fill: white;
  stroke: white;
}
</style>
