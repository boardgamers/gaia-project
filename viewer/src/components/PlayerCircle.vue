<template>
  <g>
    <title v-if="chargePending">Charge power</title>
    <title v-if="presenceTooltip">{{ presenceTooltip }}</title>
    <circle :r="1" :style="stroke()" :class="['player-token', 'planet-fill', planet()]" />
    <defs v-if="portrait && artwork"
      ><clipPath :id="portraitId"><circle r="0.89" /></clipPath
    ></defs>
    <circle v-if="portrait && artwork" :r="0.89" fill="#ffffff44" pointer-events="none" />
    <image
      v-if="portrait && artwork"
      :href="artwork"
      x="-0.82"
      y="-0.82"
      width="1.64"
      height="1.64"
      :clip-path="`url(#${portraitId})`"
      ><title>{{ portraitFaction }}</title></image
    >
    <text
      v-else
      class="player-circle__initial"
      :style="`font-size: 1.2px; text-anchor: middle; dominant-baseline: central; fill: ${planetFill(planet())}`"
    >
      {{ initial() }}
    </text>
    <text
      :data-bgs-player="profilePlayer && !profilePlayer.isAutoma ? profilePlayer.player : undefined"
      tabindex="0"
      class="player-circle__name"
      :style="`font-size: 1px; text-anchor: middle;`"
      y="2"
      >{{ name() }}</text
    >
    <!-- Presence indicator (PROGRESS.md Gaia 9) - top-left of the token, only when a caller passes
         a status (TurnOrder.vue does; other PlayerCircle usages - the solo "current player"
         placeholder, charts - leave it unset and render exactly as before). -->
    <image
      v-if="
        portrait && profilePlayer && $store.state.supporterSeats?.[profilePlayer.player] && $store.state.supporterBadge
      "
      :href="$store.state.supporterBadge.url"
      :aria-label="$store.state.supporterBadge.label"
      x=".46"
      y="-1.06"
      width=".6"
      height=".6"
      ><title>{{ $store.state.supporterBadge.label }}</title></image
    >
    <circle v-if="presenceStatus" :cx="-0.75" :cy="-0.75" :r="0.28" :class="['presence-dot', presenceStatus]" />
  </g>
</template>
<script lang="ts">
import Engine, { AuctionVariant, Phase, Planet, Player, PlayerEnum } from "@gaia-project/engine";
import { chargeDecisionSeats, chargeFor, hasConcurrentCharges } from "@gaia-project/engine/src/pending-charges";
import { Component, Prop, Vue } from "vue-property-decorator";
import { factionIcons } from "../data/faction-icons";
import { factionPiecePlanet } from "../graphics/utils";
import type { PresenceStatus } from "../logic/presence";
import { phaseBeforeSetupBuilding } from "../logic/utils";

let nextPortraitId = 0;

@Component
export default class PlayerCircle extends Vue {
  @Prop({ type: Boolean, default: true }) portrait: boolean;
  portraitId = `faction-portrait-${nextPortraitId++}`;
  get portraitFaction(): string {
    return this.phaseBeforeSetupBuilding() ? this.gameData.setup[this.index] : this.player?.faction;
  }
  get artwork(): string | undefined {
    return factionIcons[this.portraitFaction];
  }

  @Prop()
  index: PlayerEnum | null;

  @Prop()
  player: Player;

  @Prop({ type: Boolean, default: false })
  chart: boolean;

  @Prop({ default: null })
  presenceStatus: PresenceStatus | null;

  get presenceTooltip(): string | null {
    switch (this.presenceStatus) {
      case "green":
        return "Viewing this game right now";
      case "yellow":
        return "Online elsewhere in the app";
      case "grey":
        return "Offline right now";
      default:
        return null;
    }
  }

  get gameData(): Engine {
    return this.$store.state.data;
  }

  get chargePending(): boolean {
    return !this.chart && hasConcurrentCharges(this.gameData) && !!chargeFor(this.gameData, this.player?.player);
  }

  stroke() {
    if (this.chart) {
      return "";
    }

    if (hasConcurrentCharges(this.gameData)) {
      const active = this.gameData.newTurn
        ? chargeDecisionSeats(this.gameData).includes(this.player?.player)
        : this.gameData.playerToMove === this.player?.player;
      return active ? "stroke-width: 0.22px !important; stroke: #2C4" : "stroke-width: 0.06px !important";
    }

    if (this.gameData.players[this.gameData.currentPlayer] === this.player) {
      if (this.gameData.players[this.gameData.playerToMove] === this.player) {
        return "stroke-width: 0.22px !important; stroke: #2C4";
      } else {
        return "stroke-width: 0.14px !important; stroke: #2C4";
      }
    }

    if (this.gameData.players[this.gameData.tempCurrentPlayer] === this.player) {
      return "stroke-width: 0.18px !important; stroke: rgb(250, 116, 255)";
    }

    return "stroke-width: 0.06px !important";
  }

  planetFill(planet: string) {
    if (planet === Planet.Lost || planet === Planet.Titanium || planet === Planet.Swamp) {
      return "white";
    }
    return "black";
  }

  planet() {
    if (this.phaseBeforeSetupBuilding()) {
      return this.gameData.setup[this.index] ? factionPiecePlanet(this.gameData.setup[this.index]) : Planet.Lost;
    }

    if (this.player?.faction) {
      return factionPiecePlanet(this.player.faction);
    }

    return Planet.Lost;
  }

  initial() {
    if (this.phaseBeforeSetupBuilding()) {
      return this.gameData.setup[this.index] ? this.gameData.setup[this.index][0].toUpperCase() : "?";
    }

    if (this.player?.faction) {
      return this.player.faction[0].toUpperCase();
    }

    return "?";
  }

  private phaseBeforeSetupBuilding() {
    return this.index != null && phaseBeforeSetupBuilding(this.gameData);
  }

  get profilePlayer() {
    let player = this.player;

    if (this.phaseBeforeSetupBuilding()) {
      const isBiddingWhileChoosingFactions =
        this.gameData.options.auction === AuctionVariant.BidWhileChoosing && this.gameData.phase === Phase.SetupFaction;
      const isInAuctionPhase = this.gameData.phase === Phase.SetupAuction;

      if (isInAuctionPhase || isBiddingWhileChoosingFactions) {
        player = this.gameData.players.find((pl) => pl.faction === this.gameData.setup[this.index]);
      }
    }

    return player;
  }

  name() {
    const player = this.profilePlayer;
    if (player) {
      if (player.name) {
        return player.name.substring(0, 3);
      } else {
        return "P" + (player.player + 1);
      }
    }

    return "?";
  }
}
</script>
<style lang="scss">
.player-circle__name {
  pointer-events: all;
  fill: var(--ui-text);
}

.presence-dot {
  stroke: white;
  stroke-width: 0.08px;

  &.green {
    fill: #2ecc71;
  }

  &.yellow {
    fill: #f1c40f;
  }

  &.grey {
    fill: #95a5a6;
  }
}
</style>
