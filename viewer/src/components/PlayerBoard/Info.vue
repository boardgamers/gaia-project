<template>
  <g class="board-info">
    <rect
      x="-0.5"
      y="-0.5"
      width="19.5"
      height="8"
      rx="0.1"
      ry="0.1"
      fill="#ffffff37"
      stroke="black"
      stroke-width="0.07"
    />
    <!-- Resources / Income -->
    <g transform="translate(0, 3)">
      <g>
        <g v-if="!player.isAutoma">
          <text class="board-text">R</text>
          <g transform="translate(2.2, 0)">
            <Resource kind="c" :count="data.credits" transform="scale(0.1)" />
            <text :class="['board-text', { 'max-resource': data.ores >= 30 }]" transform="translate(1,0) scale(0.7)"
              >/30
            </text>
          </g>
          <g transform="translate(5.5, 0)">
            <Resource kind="o" :count="data.ores" transform="scale(0.1)" />
            <text :class="['board-text', { 'max-resource': data.ores >= 15 }]" transform="translate(1,0) scale(0.7)"
              >/15
            </text>
          </g>
          <g transform="translate(9, 0)">
            <Resource kind="k" :count="data.knowledge" transform="scale(0.1)" />
            <text
              :class="['board-text', { 'max-resource': data.knowledge >= 15 }]"
              transform="translate(1,0) scale(0.7)"
              >/15
            </text>
          </g>
          <Resource kind="q" :count="data.qics" :center-left="true" transform="translate(12.5,0) scale(0.1)" />
        </g>
        <g
          v-if="!preview && !player.isAutoma"
          v-b-tooltip.hover
          title="Charge network - number of upgradable buildings by other players within charging distance"
          :transform="`translate(33.5,${height - 16.6}) scale(.08)`"
        >
          <image
            xlink:href="../../assets/other/network.svg"
            :height="(155 / 211) * 22"
            width="22"
            x="0"
            y="0"
            transform="scale(2)"
            @click="toggleMapMode('leech')"
            style="cursor: pointer"
          />
          <text class="board-text" transform="translate(22,38) scale(10)" text-anchor="middle">
            {{ leechNetwork }}
          </text>
        </g>
        <g v-if="!preview && !player.isAutoma" :transform="`translate(34.7,${height - 6.8}) scale(.1)`">
          <Undo v-if="canUndo" transform="translate(-8, -8) scale(.9)" />
          <use v-else xlink:href="#info" v-b-tooltip.hover.click.html="buttonTooltip" style="cursor: pointer" />
        </g>
        <g transform="translate(15, -3) scale(0.2)">
          <VictoryPoint width="15" height="15" />
          <text class="vp-text" x="7" y="10">{{ data.victoryPoints }}</text>
          <g transform="translate(13.5,2)" v-if="data.bid">
            <circle r="3" fill="white" stroke="black" stroke-width="0.2" />
            <text style="text-anchor: middle; dominant-baseline: central; font-size: 5px">-{{ data.bid }}</text>
          </g>
          <g transform="translate(11, 15)" v-if="showIncome && income('vp') > 0">
            <text class="board-text" transform="scale(4)">+{{ income("vp") }}</text>
          </g>
        </g>
        <ExplorationSupply transform="translate(15.5, 0.65)" :data="data" :engine="engine" :automa="player.isAutoma" />
        <g
          data-board-stat="satellites"
          :transform="isLostFleet ? 'translate(15.5, 2.05)' : 'translate(15.2, 1.4)'"
          v-b-tooltip
          title="Satellites and space stations, satellites left "
        >
          <image
            xlink:href="../../assets/other/satellite.svg"
            :height="(155 / 211) * 22"
            width="22"
            x="-11"
            y="-8"
            transform="scale(0.07)"
          />
          <text class="board-text" :transform="`translate(${isLostFleet ? 0.95 : 1},0) scale(0.8)`">
            {{ statPair(data.satellites + data.buildings.sp, satellitesLeft) }}
          </text>
        </g>
        <g
          data-board-stat="sectors"
          :transform="isLostFleet ? 'translate(10.35, 3.5)' : 'translate(12.4, 3.5)'"
          v-b-tooltip
          :title="
            isLostFleet
              ? 'Space sectors with a colonized planet. Click to highlight colonized Space sectors.'
              : 'Sectors with a colonized planet'
          "
        >
          <image
            xlink:href="../../assets/conditions/sector.svg"
            :height="isLostFleet ? (458 / 430) * 18 : (155 / 211) * 22"
            :width="isLostFleet ? 18 : 22"
            :x="isLostFleet ? -9 : -11"
            :y="isLostFleet ? (-458 / 430) * 9 : -8"
            :transform="isLostFleet ? 'scale(0.075)' : 'scale(0.1)'"
            @click="toggleMapMode('sectors')"
            style="cursor: pointer"
          />
          <text
            class="board-text"
            :transform="`translate(${isLostFleet ? 0.9 : 1.4},-.1) scale(0.8)`"
            :text-anchor="isLostFleet ? 'start' : 'middle'"
            >{{ sectors }}</text
          >
        </g>
        <g
          v-if="isLostFleet"
          data-board-stat="deep-space-sectors"
          transform="translate(13, 3.5)"
          v-b-tooltip
          title="Deep Space sectors with a colonized planet. Click to highlight colonized Deep Space sectors."
        >
          <DeepSpaceSector
            :white="true"
            transform="scale(0.065)"
            @click.native="toggleMapMode('deepSpaceSectors')"
            style="cursor: pointer"
          />
          <text class="board-text" transform="translate(0.9,-.1) scale(0.8)">{{ deepSpaceSectors }}</text>
        </g>
        <g
          v-if="!player.isAutoma"
          data-board-stat="federations"
          :transform="isLostFleet ? 'translate(15.5, 3.5)' : 'translate(15.2, 3.5)'"
          v-b-tooltip.hover
          title="Power value of structures in federations, outside of federations"
        >
          <image
            xlink:href="../../assets/conditions/federation.svg"
            :height="(155 / 211) * 22"
            width="22"
            x="-11"
            y="-8"
            :transform="isLostFleet ? 'scale(0.075)' : 'scale(0.1)'"
            @click="toggleMapMode('federations')"
            style="cursor: pointer"
          />
          <text class="board-text" :transform="`translate(${isLostFleet ? 0.95 : 1},-.1) scale(0.8)`">
            {{ statPair(player.fedValue, player.structureValue - player.fedValue) }}
          </text>
        </g>
        <g v-if="!player.isAutoma">
          <circle
            r="1.7"
            v-for="(r, i) in ['c', 'o', 'k', 'q']"
            :key="i"
            :transform="`translate(${i * 3.5 + 2},0)`"
            style="opacity: 0"
            @click="convert(r)"
            v-b-tooltip.hover.html
            :disabled="!convertTooltip(r)"
            :style="convertTooltip(r) ? 'cursor: pointer' : ''"
            :title="convertTooltip(r)"
          />
        </g>
      </g>
      <g transform="translate(0, 1.5)" v-if="showIncome">
        <text class="board-text" x="0.25">I</text>
        <g transform="translate(2.2, 0)" v-if="income('c') > 0">
          <text class="board-text" transform="scale(0.7)">+{{ income("c") }}</text>
        </g>
        <g transform="translate(5.5, 0)" v-if="income('o') > 0">
          <text class="board-text" transform="scale(0.7)">+{{ income("o") }}</text>
        </g>
        <g transform="translate(9, 0)" v-if="income('k') > 0">
          <text class="board-text" transform="scale(0.7)">+{{ income("k") }}</text>
        </g>
        <g transform="translate(12, 0)" v-if="income('q') > 0">
          <text class="board-text" transform="scale(0.7)">+{{ income("q") }}</text>
        </g>
      </g>
      <g
        v-for="i in researchFields"
        :key="i"
        class="research-counter"
        :transform="`translate(${isLostFleet ? (i - 1) * 1.65 + 0.5 : i * 2 - 1.4},3.5) scale(1)`"
        v-b-tooltip.hover
        :title="researchTooltip(i - 1)"
      >
        <polygon
          points="-7.5,3 -3,7.5 3,7.5 7.5,3 7.5,-3 3,-7.5 -3,-7.5 -7.5,-3"
          :transform="`scale(0.1)`"
          :class="['board-info', 'research-tile', 'research-tile--outlined', researchClass(i - 1)]"
          :style="`fill: ${researchStyle(i - 1).backgroundColor}`"
        />
        <text class="board-text" transform="scale(0.8)" x="-.35" y="-.15" :style="`fill: ${researchStyle(i - 1).color}`"
          >{{ research(i - 1) }}
        </text>
      </g>
    </g>
    <g v-if="player.isAutoma" class="faction-header">
      <image
        v-if="factionIcon"
        :href="factionIcon"
        class="faction-icon"
        x="-0.2"
        y="-0.35"
        width="2"
        height="2"
        aria-hidden="true"
      />
      <text class="faction-name" :x="factionIcon ? 2.15 : 0" y="0.65">
        <tspan>{{ factionName }}</tspan>
      </text>
    </g>
    <g v-else class="faction-header" v-b-modal.modal-center="faction" role="button">
      <image
        v-if="factionIcon"
        :href="factionIcon"
        class="faction-icon"
        x="-0.2"
        y="-0.35"
        width="2"
        height="2"
        aria-hidden="true"
      />
      <text class="faction-name" :x="factionIcon ? 2.15 : 0" y="0.65">
        <tspan class="faction-name">{{ factionName }}</tspan>
      </text>
    </g>
  </g>
</template>

<script lang="ts">
import Engine, {
  Expansion,
  Faction,
  hasExpansion,
  MAX_SATELLITES,
  Player,
  PlayerData,
  ResearchField,
  Resource as ResourceEnum,
} from "@gaia-project/engine";
import Vue from "vue";
import { Component, Prop } from "vue-property-decorator";
import type { FastConversionEvent, MapMode } from "../../data/actions";
import { MapModeType } from "../../data/actions";
import { factionIcons } from "../../data/faction-icons";
import { effectivePreviewPlayer } from "../../data/faction-preview";
import { factionName } from "../../data/factions";
import { researchColor, researchData } from "../../data/research";
import { showIncome } from "../../data/resources";
import { deepSpaceSectors, leechNetwork, sectors } from "../../data/stats";
import type { CellStyle } from "../../graphics/colors";
import DeepSpaceSector from "../Conditions/DeepSpaceSector.vue";
import Resource from "../Resource.vue";
import Undo from "../Resources/Undo.vue";
import VictoryPoint from "../Resources/VictoryPoint.vue";
import ExplorationSupply from "./ExplorationSupply.vue";

@Component({
  components: {
    DeepSpaceSector,
    ExplorationSupply,
    Resource,
    VictoryPoint,
    Undo,
  },
})
export default class PlayerBoardInfo extends Vue {
  @Prop()
  faction: Faction;

  @Prop()
  data: PlayerData;

  @Prop()
  height: number;

  @Prop()
  player: Player;

  // Preview mode (faction pick/ban window): hide the interactive undo/info button and the
  // leech-network readout, which are meaningless for a not-yet-in-play faction board.
  @Prop({ default: false })
  preview: boolean;

  @Prop()
  referenceEngine: Engine;

  get engine(): Engine {
    return this.referenceEngine ?? this.$store.state.data;
  }

  get isLostFleet(): boolean {
    return hasExpansion(this.engine.expansions, Expansion.LostFleet);
  }

  statPair(first: number, second: number): string {
    return `${first},${this.isLostFleet ? "" : " "}${second}`;
  }

  get researchFields(): number {
    return ResearchField.values(this.engine.expansions).length;
  }

  get canUndo() {
    return this.$store.getters.canUndo && this.engine.currentPlayer == this.player.player;
  }

  get factionName(): string {
    return factionName(this.faction);
  }

  get factionIcon(): string | undefined {
    return factionIcons[this.faction];
  }

  convert(resource: ResourceEnum) {
    this.$store.dispatch("fastConversionClick", { button: resource } as FastConversionEvent);
  }

  toggleMapMode(mode: MapModeType) {
    this.$store.commit("toggleMapMode", { type: mode, player: this.player.player } as MapMode);
  }

  convertTooltip(resource: ResourceEnum): string | null {
    if (this.engine.currentPlayer == this.player.player) {
      return this.$store.state.context.fastConversionTooltips[resource];
    }
  }

  get buttonTooltip() {
    return (
      "<ul>" +
      "<li>Click on the faction name to see the faction rules (and there's a dropdown to see all faction rules)</li>" +
      "<li>Click on the buildings to see their cost, income, and power value</li>" +
      "<li>Click on the resources to get an additional resource of this kind (using the best conversion available)</li>" +
      "<li>Click on the power bowls to gain (area 1) or burn (area 3) tokens (the gaia area has faction dependent actions)</li>" +
      "<li>Click on the planets to highlight all planets of this type</li>" +
      "<li>Click on the sectors icon to highlight all colonized sectors (also works for other players)</li>" +
      "<li>Click on the federation icon to highlight all federation (also works for other players)</li>" +
      "<li>Click on the network icon (right of power bowl) to show the charge network: how much power can be gained if other players upgrade buildings</li>" +
      "</ul>"
    );
  }

  // `this.player` stays the real seat (identity/click behavior); read the passive round income
  // from the effective (possibly not-yet-loaded-board) player so it shows the faction's real base
  // income - e.g. "+1o,1k" - throughout the pick/ban/bid setup phases too, not just once the board
  // actually loads.
  income(resource: ResourceEnum) {
    return effectivePreviewPlayer(this.player).resourceIncome(resource);
  }

  get showIncome() {
    return !this.player.isAutoma && showIncome(this.engine, this.player);
  }

  researchTooltip(index: number): string {
    return `${researchData[this.researchType(index)].name} research track: level ${this.research(index)} of 5`;
  }

  researchClass(index: number): string {
    return this.$store.getters.researchClasses.get(this.player.faction)?.get(this.researchType(index)) ?? "";
  }

  researchType(index: number): ResearchField {
    return ResearchField.values(this.engine.expansions)[index];
  }

  research(index: number): number {
    return this.data.research[this.researchType(index)];
  }

  researchStyle(index: number): CellStyle {
    return researchColor(this.researchType(index));
  }

  get sectors(): number {
    return sectors(this.player);
  }

  get deepSpaceSectors(): number {
    return deepSpaceSectors(this.player);
  }

  get satellitesLeft(): number {
    return MAX_SATELLITES - this.data.satellites;
  }

  get leechNetwork(): number {
    return leechNetwork(this.engine, this.player.player);
  }
}
</script>
<style lang="scss">
.max-resource {
  fill: red;
}

.board-info {
  g.resource {
    opacity: 1;
  }

  .faction-header[role="button"] {
    cursor: pointer;
    outline: 0;
  }
}

.vp-text {
  font-size: 7px;
  fill: white;
  font-weight: 600;
  text-anchor: middle;
}

/* A thin edge separates matching track/faction colors (notably Science on Lantids).
   Recent/current-round strokes below keep their stronger highlight styling. */
.board-info.research-tile--outlined {
  stroke: rgba(0, 0, 0, 0.45);
  stroke-width: 0.6;
  stroke-linejoin: round;
}

.board-info.research-tile.recent {
  stroke-width: 2;
  stroke: var(--recent);
}

.board-info.research-tile.current-round {
  stroke-width: 2;
  stroke: var(--current-round);
}
</style>
