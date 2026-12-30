<template>
  <ol class="analysis-moves" aria-label="Simulated moves">
    <li v-for="(entry, index) in played" :key="`played-${index}`" class="analysis-moves__past">
      <span class="analysis-moves__number">{{ index + 1 }}</span>
      <span class="analysis-moves__text">{{ entry.move }}</span>
      <span class="analysis-moves__played">{{ entry.incomeResolved ? "✓ Income resolved" : "✓ Played" }}</span>
    </li>
    <li v-for="(entry, index) in entries" :key="index">
      <button
        v-if="entry.kind !== 'faction'"
        type="button"
        class="analysis-moves__insert"
        :class="{ 'analysis-moves__insert--selected': activeIndex === index && inserting }"
        :disabled="disabled || index > appliedCount"
        :aria-label="insertLabel(index)"
        :title="insertLabel(index)"
        @click="$emit('insert', index)"
        @keydown.stop
      >
        <span aria-hidden="true">+</span>
      </button>
      <div
        class="analysis-moves__row"
        :class="{ 'analysis-moves__row--selected': activeIndex === index && !inserting }"
        :aria-current="activeIndex === index && !inserting ? 'step' : null"
      >
        <button
          v-if="entry.kind === 'move'"
          type="button"
          class="analysis-moves__move"
          :class="{
            'analysis-moves__move--blocked': index === appliedCount,
          }"
          :disabled="disabled || index >= appliedCount"
          :aria-label="`View after move ${moveNumber(index)}: ${entry.move}`"
          title="View position after this move"
          @click="$emit('inspect', index)"
          @keydown.stop
        >
          <span class="analysis-moves__number">{{ moveNumber(index) }}</span>
          <span class="analysis-moves__detail">
            <span class="analysis-moves__text">{{ entry.move }}</span>
            <MoveCost
              v-if="index < appliedCount && costs[moveNumber(index) - played.length - 1]?.length"
              :cost="costs[moveNumber(index) - played.length - 1]"
              class="analysis-moves__changes"
            />
          </span>
          <span v-if="activeIndex === index && !inserting" class="analysis-moves__selected-state">{{
            inspecting ? "Viewing" : "Editing"
          }}</span>
          <span v-else-if="index === appliedCount" class="analysis-moves__state">Needs update</span>
          <span v-else-if="index > appliedCount" class="analysis-moves__state">Not simulated</span>
        </button>
        <span v-else class="analysis-moves__adjustment">{{
          entry.kind === "adjust" ? `Assume ${entry.charge} power charged` : `Faction setup: ${entry.lineup.join(", ")}`
        }}</span>
        <button
          v-if="entry.kind !== 'faction'"
          type="button"
          class="analysis-moves__reorder analysis-moves__move-up"
          :disabled="disabled || mutationsDisabled || !canMove(index, -1)"
          :aria-label="reorderLabel(index, -1)"
          title="Move up"
          @click="$emit('reorder', { index, delta: -1 })"
          @keydown.stop
        >
          <svg
            viewBox="0 0 16 16"
            style="fill: none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3.5 10 8 5.5 12.5 10" fill="none" />
          </svg>
        </button>
        <button
          v-if="entry.kind !== 'faction'"
          type="button"
          class="analysis-moves__reorder analysis-moves__move-down"
          :disabled="disabled || mutationsDisabled || !canMove(index, 1)"
          :aria-label="reorderLabel(index, 1)"
          title="Move down"
          @click="$emit('reorder', { index, delta: 1 })"
          @keydown.stop
        >
          <svg
            viewBox="0 0 16 16"
            style="fill: none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3.5 6 8 10.5 12.5 6" fill="none" />
          </svg>
        </button>
        <button
          v-if="entry.kind === 'move'"
          type="button"
          class="analysis-moves__edit"
          :disabled="disabled || index > appliedCount"
          :aria-label="`Edit move ${moveNumber(index)}: ${entry.move}`"
          title="Replay this move from the beginning"
          @click="$emit('edit', index)"
          @keydown.stop
        >
          <svg class="analysis-moves__pencil" viewBox="0 0 16 16" aria-hidden="true">
            <path d="m10.7 2.3 3 3-8.4 8.4-3.8.8.8-3.8Zm1.1-1.1 1-1a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4l-1 1Z" />
          </svg>
        </button>
        <button
          v-if="entry.kind === 'move'"
          type="button"
          class="analysis-moves__program"
          :disabled="
            disabled ||
            mutationsDisabled ||
            index >= appliedCount ||
            moveNumber(index) - played.length > committableMoves
          "
          :title="`Program up to move ${moveNumber(index)}`"
          :aria-label="`Program up to move ${moveNumber(index)}`"
          @click="$emit('commit', moveNumber(index) - played.length)"
          @keydown.stop
        >
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M2 2.5v11L10 8ZM12 2.5h2v11h-2Z" />
          </svg>
        </button>
        <button
          v-if="entry.kind !== 'faction'"
          type="button"
          class="analysis-moves__remove"
          :disabled="disabled || mutationsDisabled"
          :aria-label="
            entry.kind === 'move' ? `Remove move ${moveNumber(index)}` : `Remove simulated charge at step ${index + 1}`
          "
          title="Remove from plan"
          @click="$emit('remove', index)"
          @keydown.stop
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M2.5 4h11M6 4V2h4v2M4 4l.7 10h6.6L12 4M6.5 6.5v5M9.5 6.5v5" />
          </svg>
        </button>
      </div>
      <div v-if="index === appliedCount && blockedReason" class="analysis-moves__reason" role="status">
        {{ blockedReason }}
      </div>
    </li>
    <li>
      <button
        type="button"
        class="analysis-moves__insert"
        :class="{ 'analysis-moves__insert--selected': activeIndex === entries.length && inserting }"
        :disabled="disabled || appliedCount < entries.length || !canAppend"
        aria-label="Add move at end"
        title="Add move at end"
        @click="$emit('insert', entries.length)"
        @keydown.stop
      >
        <span aria-hidden="true">+</span>
      </button>
    </li>
  </ol>
</template>

<script lang="ts">
import type { PropType } from "vue";
import Vue from "vue";
import type { AnalysisEntry, AnalysisPlayedMove, MoveCost as MoveCostData } from "../logic/analysis";
import MoveCost from "./MoveCost.vue";

export default Vue.extend({
  name: "AnalysisMoves",
  components: { MoveCost },
  props: {
    entries: { type: Array as PropType<AnalysisEntry[]>, default: () => [] },
    played: { type: Array as PropType<AnalysisPlayedMove[]>, default: () => [] },
    blockedReason: { type: String, default: "" },
    costs: { type: Array as PropType<MoveCostData[]>, default: () => [] },
    appliedCount: { type: Number, default: 0 },
    committableMoves: { type: Number, default: 0 },
    disabled: Boolean,
    mutationsDisabled: Boolean,
    activeIndex: { type: Number, default: -1 },
    inspecting: Boolean,
    inserting: Boolean,
    canAppend: { type: Boolean, default: true },
  },
  methods: {
    moveNumber(index: number): number {
      return this.played.length + this.entries.slice(0, index + 1).filter((entry) => entry.kind === "move").length;
    },
    insertLabel(index: number): string {
      return this.entries[index].kind === "move"
        ? `Insert before move ${this.moveNumber(index)}`
        : `Insert before step ${index + 1}`;
    },
    canMove(index: number, delta: -1 | 1): boolean {
      const target = index + delta;
      const entry = this.entries[index];
      const other = this.entries[target];
      return Boolean(entry && other && entry.kind !== "faction" && other.kind !== "faction");
    },
    reorderLabel(index: number, delta: -1 | 1): string {
      const direction = delta < 0 ? "up" : "down";
      return this.entries[index].kind === "move"
        ? `Move action ${this.moveNumber(index)} ${direction}`
        : `Move simulated charge at step ${index + 1} ${direction}`;
    },
  },
});
</script>

<style lang="scss" scoped>
.analysis-moves {
  margin: 0 0 0.8rem;
  padding: 0;
  list-style: none;
  font-size: 0.85rem;
}
.analysis-moves__row {
  display: flex;
  align-items: stretch;
  border-radius: 3px;
  &--selected {
    background: var(--ui-info-bg);
    box-shadow: inset 3px 0 var(--ui-info-text);
    .analysis-moves__move,
    .analysis-moves__move:hover:enabled {
      background: transparent;
    }
  }
}
.analysis-moves__selected-state {
  font-size: 0.75rem;
  color: var(--ui-info-text);
}
.analysis-moves__past {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.75rem;
  color: var(--ui-text-muted);
  border-bottom: 1px solid var(--ui-border);
  .analysis-moves__text {
    flex: 1;
  }
}
.analysis-moves__played {
  font-size: 0.75rem;
  white-space: nowrap;
}
.analysis-moves__reason {
  padding: 0.25rem 0.75rem 0.5rem 2.5rem;
  color: var(--ui-warning-text);
  overflow-wrap: anywhere;
}
.analysis-moves__insert {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  min-height: 1.5rem;
  padding: 0 0.6rem;
  border: 0;
  background: transparent;
  color: var(--ui-text-muted);
  font-size: 1rem;
  line-height: 1;
  &::before,
  &::after {
    content: "";
    flex: 1;
    border-top: 1px solid var(--ui-border);
  }
  &:hover:enabled,
  &:focus-visible {
    color: var(--ui-info-text);
  }
  &:disabled {
    opacity: 0.4;
  }
}
.analysis-moves__insert--selected {
  background: var(--ui-info-bg);
  color: var(--ui-info-text);
}
.analysis-moves__reorder,
.analysis-moves__edit,
.analysis-moves__program,
.analysis-moves__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 2rem;
  min-height: 2rem;
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--ui-text-muted);
  svg {
    width: 1rem;
    height: 1rem;
  }
  &:hover:enabled,
  &:focus-visible {
    color: var(--ui-danger-text);
    background: var(--ui-surface-muted);
  }
  &:disabled {
    opacity: 0.4;
  }
}
.analysis-moves__reorder,
.analysis-moves__edit {
  &:hover:enabled,
  &:focus-visible {
    color: var(--ui-info-text);
  }
}
.analysis-moves__program {
  flex-basis: 2.5rem;
  min-height: 2.5rem;
  color: var(--ui-success);
  &:hover:enabled,
  &:focus-visible {
    color: var(--ui-success);
  }
}
.analysis-moves__move {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex: 1;
  min-width: 0;
  text-align: left;
  padding: 0.4rem 0.55rem;
  border: 0;
  border-left: 3px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: var(--ui-text);
  &:hover:enabled {
    background: var(--ui-surface-muted);
  }
  &:focus-visible {
    outline: 2px solid var(--ui-info-text);
    outline-offset: -2px;
  }
  &--blocked {
    border-left-color: var(--ui-warning-border);
  }
  &:disabled {
    color: var(--ui-text-muted);
  }
}
.analysis-moves__number {
  flex: 0 0 1.2rem;
  color: var(--ui-text-muted);
  font-variant-numeric: tabular-nums;
}
.analysis-moves__detail {
  flex: 1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  column-gap: 0.5rem;
  min-width: 0;
}
.analysis-moves__text {
  overflow-wrap: anywhere;
  min-width: 0;
}
.analysis-moves__changes {
  margin-left: 0;
}
.analysis-moves__state {
  font-size: 0.75rem;
  color: var(--ui-warning-text);
}
.analysis-moves__pencil {
  flex: 0 0 0.75rem;
  width: 0.75rem;
  height: 0.75rem;
  fill: currentColor;
  opacity: 0.6;
}
.analysis-moves__adjustment {
  flex: 1;
  padding: 0.25rem 0.55rem 0.25rem 2.5rem;
  color: var(--ui-text-muted);
  font-size: 0.8rem;
}
</style>
