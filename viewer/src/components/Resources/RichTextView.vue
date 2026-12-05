<template>
  <div class="d-flex flex-wrap" style="justify-content: center; align-items: center">
    <template v-for="(c, i) in filteredContent">
      <svg
        v-if="c.rewards != null"
        :viewBox="`-10 -13 ${c.rewards.length * 20} 25`"
        :width="width(c.rewards)"
        :style="{ overflow: c.rewards[0].type === 'ta3' ? 'visible' : null }"
        height="36"
        :key="i"
      >
        <Resource
          v-for="(r, j) in c.rewards"
          :key="j"
          :transform="`translate(${j * 20}, ${y(r.type)}) scale(${scale(r.type)})`"
          :kind="r.type"
          :count="r.count"
          :plus="r.type === 'r'"
          :no-plus="c.noPlus"
        />
      </svg>
      <svg v-else-if="c.building != null" :key="i" viewBox="0 0 10 10" width="36" height="36">
        <Building :building="c.building.type" :faction="c.building.faction" transform="translate(5,5) scale(.8)" />
        <text v-if="c.building.count > 1" x="7" y="14" transform="scale(.5)" :style="buildingCountStyle(c.building)">
          {{ c.building.count }}
        </text>
        <Resource
          v-if="buildingResource(c.building)"
          :kind="buildingResource(c.building)"
          transform="translate(5,5) scale(.3)"
        />
      </svg>
      <BoardAction v-else-if="c.boardAction" :key="i" :action="c.boardAction" transform="scale(1.3)" />
      <ShipActionIcon
        v-else-if="c.spaceshipAction"
        :key="i"
        :ship="c.spaceshipAction.ship"
        :type="c.spaceshipAction.type"
      />
      <ArtifactIcon v-else-if="c.artifactToken != null" :key="i" :artifact="c.artifactToken" :size="48" />
      <FederationTile v-else-if="c.federation" :key="i" :federation="c.federation" />
      <FederationTile
        v-else-if="c.spaceshipFederation"
        :key="i"
        :spaceship-federation="c.spaceshipFederation"
        :rewards-override="spaceshipFederationDisplayRewards(c.spaceshipFederation)"
      />
      <SetupDeepSpaceTile
        v-else-if="c.deepSpaceTile"
        :key="i"
        :choice="c.deepSpaceTile.choice"
        :position="c.deepSpaceTile.position"
      />
      <SpecialAction
        v-else-if="c.specialAction != null"
        :key="i"
        :action="[c.specialAction]"
        transform="translate(0,1) scale(1)"
      />
      <TechTile
        v-else-if="c.tech"
        :key="i"
        :pos="c.tech.pos"
        :tile-override="c.tech.tile"
        :shortcut="true"
        :command-override="c.tech.commandOverride"
        :count-override="1"
        :disable-tooltip="true"
      />
      <Booster v-else-if="c.booster" :key="i" :booster="c.booster" highlighted />
      <svg
        v-else-if="c.planet"
        :key="i"
        viewBox="-10 -10 20 20"
        width="20"
        height="20"
        :data-planet="c.planet"
        role="img"
        :aria-label="planetNames[c.planet]"
      >
        <title>{{ planetNames[c.planet] }}</title>
        <circle r="7" :class="['planet-fill', c.planet]" style="stroke: black; stroke-width: 0.7" />
      </svg>
      <svg v-else-if="c.text === 'arrow'" :key="i" viewBox="0 0 10 10" width="20" height="20">
        <use xlink:href="#arrow" x="-2" y="5" />
      </svg>
      <div
        v-else
        v-html="localizedText(c.text)"
        :translate="isShortcutLabel(c.text) ? 'no' : null"
        :key="i"
        class="text"
      />
    </template>
  </div>
</template>

<script lang="ts">
import { Building as BuildingEnum, Faction, Resource } from "@gaia-project/engine";
import Reward from "@gaia-project/engine/src/reward";
import Vue from "vue";
import { Component, Prop } from "vue-property-decorator";
import { spaceshipFederationDisplayRewards } from "../../data/federations";
import { planetNames } from "../../data/planets";
import { foregroundColor } from "../../graphics/colors";
import type { RichText, RichTextBuilding, RichTextElement } from "../../graphics/rich-text";
import { factionColorVar } from "../../graphics/utils";
import { translateText } from "../../localization";
import { isShortcutLabel, translateShortcutLabel } from "../../localization/shortcut-label";
import ArtifactIcon from "../ArtifactIcon.vue";
import BoardAction from "../BoardAction.vue";
import Booster from "../Booster.vue";
import Building from "../Building.vue";
import FederationTile from "../FederationTile.vue";
import SetupDeepSpaceTile from "../SetupDeepSpaceTile.vue";
import ShipActionIcon from "../ShipActionIcon.vue";
import SpecialAction from "../SpecialAction.vue";
import TechTile from "../TechTile.vue";

@Component({
  components: {
    Booster,
    TechTile,
    BoardAction,
    Building,
    SpecialAction,
    ShipActionIcon,
    ArtifactIcon,
    FederationTile,
    SetupDeepSpaceTile,
  },
})
export default class RichTextView extends Vue {
  readonly spaceshipFederationDisplayRewards = spaceshipFederationDisplayRewards;
  readonly planetNames = planetNames;
  readonly isShortcutLabel = isShortcutLabel;

  localizedText(text: string): string {
    return translateShortcutLabel(text, (label) => translateText(label, this.$store?.state.preferences?.locale));
  }

  @Prop()
  content: RichText;

  get filteredContent(): RichText {
    return this.content.flatMap((c) => {
      if (c.rewards) {
        return c.rewards.map((r) => ({ rewards: [r], noPlus: c.noPlus }) as RichTextElement);
      }
      return c;
    });
  }

  scale(r: Resource): number {
    switch (r) {
      case Resource.VictoryPoint:
        return 1.3;
      case Resource.ChargePower:
      case Resource.PayPower:
        return 1;
    }
    return 1.15;
  }

  y(r: Resource): number {
    switch (r) {
      case Resource.ChargePower:
      case Resource.PayPower:
        return 2;
    }
    return 0;
  }

  width(rewards: Reward[]): number {
    return (rewards[0].count as any) == "+" ? 15 : rewards.length * 30;
  }

  buildingResource(b: RichTextBuilding): Resource | null {
    if (b.skipResource) {
      return null;
    }
    switch (b.type) {
      case BuildingEnum.Academy1:
        return Resource.Knowledge;
      case BuildingEnum.Academy2:
        return b.faction === Faction.BalTaks ? Resource.Credit : Resource.Qic;
    }
    return null;
  }

  buildingCountStyle(b: RichTextBuilding): string {
    return `fill: ${foregroundColor(factionColorVar(b.faction))}; font-weight: bold;`;
  }
}
</script>

<style lang="scss" scoped>
.text {
  margin: 2px;
}
</style>
