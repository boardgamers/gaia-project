<template>
  <g>
    <use xlink:href="#info" :transform="`scale(0.11) translate(-8,-8)`" />
    <circle class="rules-button" r="1.6" v-b-modal="'rules'" />
    <circle :r="r" fill="none" />
    <g
      v-for="i in planetPositions"
      :key="i"
      class="faction-wheel-planet"
      :data-planet="ringPlanet(i)"
      :transform="translate(r, i)"
    >
      <circle
        v-if="!artUrl(ringPlanet(i))"
        :r="1"
        :class="['planet-fill', ringPlanet(i)]"
        :style="`stroke-width: ${strokeWidth(ringPlanet(i))}`"
      />
      <template v-else>
        <image class="wheel-planet-art" :href="artUrl(ringPlanet(i))" x="-1" y="-1" width="2" height="2" />
        <circle
          class="wheel-art-outline"
          :class="ringPlanet(i)"
          r="1"
          fill="none"
          :style="`stroke-width: ${strokeWidth(ringPlanet(i))}`"
        />
      </template>
      <text
        :class="{ 'wheel-art-count': !!artUrl(ringPlanet(i)) }"
        :style="`font-size: 1.2px; text-anchor: middle; dominant-baseline: central; fill: ${planetFill(ringPlanet(i))}`"
      >
        {{ remainingPlanets(ringPlanet(i)) }}
      </text>
      <circle :r="1" style="cursor: pointer; opacity: 0" @click="togglePlanetHighlight(ringPlanet(i))" />
    </g>
    <g v-for="i in planetPositions" :key="`I${i}`" :transform="translate(1.4, i)">
      <text style="font-size: 0.75pt; text-anchor: middle; dominant-baseline: central; pointer-events: none">
        {{ factionInitial(ringPlanet(i)) }}
      </text>
    </g>
    <g
      v-for="slot in extraPlanetSlots"
      :key="slot.planet"
      class="faction-wheel-planet faction-wheel-extra-planet"
      :data-planet="slot.planet"
      :transform="`translate(${slot.x}, ${slot.y})`"
    >
      <circle
        v-if="!artUrl(slot.planet)"
        :r="1"
        :class="['planet-fill', slot.planet]"
        :style="`stroke-width: ${strokeWidth(slot.planet)}`"
      />
      <template v-else>
        <image class="wheel-planet-art" :href="artUrl(slot.planet)" x="-1" y="-1" width="2" height="2" />
        <circle class="wheel-art-outline" r="1" fill="none" :style="`stroke-width: ${strokeWidth(slot.planet)}`" />
      </template>
      <text
        :class="{ 'wheel-art-count': !!artUrl(slot.planet) }"
        :style="`font-size: 1.1px; text-anchor: middle; dominant-baseline: central; fill: ${planetFill(slot.planet)}`"
      >
        {{ remainingPlanets(slot.planet) }}
      </text>
      <circle :r="1" style="cursor: pointer; opacity: 0" @click="togglePlanetHighlight(slot.planet)" />
    </g>
    <g
      class="planet-art-control"
      transform="translate(0, 7.15)"
      role="button"
      tabindex="0"
      aria-label="Illustrated planets"
      :aria-pressed="illustratedPlanets ? 'true' : 'false'"
      @click="setPlanetArtwork(!illustratedPlanets)"
      @keydown.enter.prevent="setPlanetArtwork(!illustratedPlanets)"
      @keydown.space.prevent="setPlanetArtwork(!illustratedPlanets)"
    >
      <title>{{ illustratedPlanets ? "Switch to flat planets" : "Switch to illustrated planets" }}</title>
      <rect class="planet-art-hit-area" x="-1.6" y="-1" width="3.2" height="1.95" rx="0.4" />
      <!-- Draw the alternative behind the larger current style. Both form one toggle. -->
      <g
        v-for="(illustrated, index) in [!illustratedPlanets, illustratedPlanets]"
        :key="index"
        :class="index === 1 ? 'planet-art-current' : 'planet-art-alternative'"
        :transform="index === 1 ? 'translate(-0.3, 0.05) scale(0.85)' : 'translate(0.75, -0.35) scale(0.55)'"
        aria-hidden="true"
        pointer-events="none"
      >
        <circle class="planet-art-backing" r="1" />
        <image v-if="illustrated" :href="gaiaArtUrl" x="-1" y="-1" width="2" height="2" />
        <circle v-else class="planet-fill g" r="0.93" />
        <circle class="planet-art-rim" r="1" />
      </g>
    </g>
  </g>
</template>

<script lang="ts">
import Engine, { factionPlanet, Planet } from "@gaia-project/engine";
import Vue from "vue";
import { Component } from "vue-property-decorator";
import type { MapMode } from "../data/actions";
import { remainingPlanets } from "../data/planets";
import { planetArtUrl } from "../graphics/planet-art";
import { planetFill } from "../graphics/utils";
import { radiusTranslate } from "../logic/utils";

const ringPlanets = [
  Planet.Terra,
  Planet.Oxide,
  Planet.Volcanic,
  Planet.Desert,
  Planet.Swamp,
  Planet.Titanium,
  Planet.Ice,
];

const standardExtraPlanets = [Planet.Gaia, Planet.Transdim];
const lostFleetExtraPlanets = [Planet.Asteroid, Planet.Protoplanet];

@Component
export default class FactionWheel extends Vue {
  get r() {
    return 3;
  }

  get planetPositions(): number[] {
    return [0, 1, 2, 3, 4, 5, 6];
  }

  translate(radius: number, index: number) {
    return radiusTranslate(radius, index, 7);
  }

  get gameData(): Engine {
    return this.$store.state.data;
  }

  get illustratedPlanets(): boolean {
    return this.$store.state.preferences.illustratedPlanets === true;
  }

  get gaiaArtUrl(): string | undefined {
    return planetArtUrl(Planet.Gaia);
  }

  artUrl(planet: Planet): string | undefined {
    return this.illustratedPlanets ? planetArtUrl(planet) : undefined;
  }

  setPlanetArtwork(illustrated: boolean) {
    if (this.illustratedPlanets !== illustrated) void this.$store.dispatch("updatePlanetArtwork", illustrated);
  }

  remainingPlanets(planet: Planet) {
    return remainingPlanets(planet, this.gameData);
  }

  strokeWidth(planet: Planet) {
    if (this.gameData.players.some((p) => p.faction && factionPlanet(p.faction) === planet)) {
      return "0.2px; stroke-dasharray:.5 .2";
    }

    return "0.05px";
  }

  get extraPlanetSlots(): Array<{ planet: Planet; x: number; y: number }> {
    // Circle markers (matching the ring's own planet circles). Gaia/Transdim sit in a row below
    // the wheel; the ring's own lowest circles reach y = r*cos(25.71deg) + 1 (their own radius) =
    // ~3.7 at r=3, so the below-wheel row's circle centers need to clear that by more than 1 (its
    // own radius) - use a visible margin instead of the bare minimum so they never look like
    // they're touching.
    const spacing = 2.6;
    const belowY = this.r + 2.1;
    const below = standardExtraPlanets.map((planet, index) => ({
      planet,
      x: -((standardExtraPlanets.length - 1) * spacing) / 2 + index * spacing,
      y: belowY,
    }));

    if (!this.gameData.options.lostFleet) {
      return below;
    }

    // Lost Fleet's Asteroid/Protoplanet sit in their own column to the right of the wheel instead
    // of a 3rd/4th slot below it - keeps the below-wheel row to the 2 standard planets and gives
    // the map sidebar back the width the old 2-column grid used. The ring's own rightmost circles
    // reach x = r*sin(77.14deg) + 1 = ~3.9 at r=3; same margin approach as belowY above.
    const rightX = this.r + 2.1;
    const right = lostFleetExtraPlanets.map((planet, index) => ({
      planet,
      x: rightX,
      y: -((lostFleetExtraPlanets.length - 1) * spacing) / 2 + index * spacing,
    }));

    return [...below, ...right];
  }

  factionInitial(planet: Planet): string {
    const player = this.gameData.players.find((p) => p.faction && factionPlanet(p.faction) === planet);
    return player ? player.faction.substr(0, 1).toUpperCase() : "";
  }

  ringPlanet(pos: number): Planet {
    const data = this.gameData;
    const player = this.$store.state.player?.index ?? data.currentPlayer;
    const faction = data.player(player)?.faction;
    if (faction != null) {
      // own faction - or current player's faction - should be at the top when it belongs to the
      // standard 7-planet ring; Lost Fleet's Asteroid/Protoplanet stay in the extra row below.
      const planet = factionPlanet(faction);
      const offset = ringPlanets.indexOf(planet);
      if (offset >= 0) {
        return ringPlanets[(pos + offset) % ringPlanets.length];
      }
    }
    return ringPlanets[pos];
  }

  planetFill(planet: Planet) {
    return this.artUrl(planet) ? "white" : planetFill(planet);
  }

  togglePlanetHighlight(planet: Planet) {
    this.$store.commit("toggleMapMode", { type: "planetType", planet } as MapMode);
  }
}
</script>
<style lang="scss" scoped>
circle {
  stroke-width: 0.05px;
  stroke: black;
}

.rules-button {
  cursor: pointer;
  opacity: 0;
}

.wheel-art-outline.v {
  stroke: var(--volcanic);
}

.wheel-art-count {
  paint-order: stroke;
  stroke: #162133;
  stroke-width: 0.23px;
  pointer-events: none;
}

.planet-art-control {
  cursor: pointer;
  // The global 3px HTML focus outline scales into several planet diameters in SVG.
  // Use the local-unit focus ring on the hit area below instead.
  &:focus,
  &:focus-visible {
    outline: none !important;
  }

  .planet-art-hit-area {
    fill: transparent;
    stroke: none;
    pointer-events: all;
  }

  .planet-art-backing {
    fill: #162133;
    stroke: none;
  }

  .planet-art-rim {
    fill: none;
    stroke: #a7b3c5;
    stroke-width: 0.07px;
  }

  .planet-art-current .planet-art-rim {
    stroke: #e5edf7;
    stroke-width: 0.1px;
  }

  &:hover .planet-art-current .planet-art-rim,
  &:focus-visible .planet-art-current .planet-art-rim {
    stroke: #ffd970;
    stroke-width: 0.16px;
  }

  &:focus-visible .planet-art-hit-area {
    stroke: #ffd970;
    stroke-width: 0.08px;
  }
}
</style>
