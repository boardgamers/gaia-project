<template>
  <div v-if="engine.phase !== 'setupInit'" class="history-host">
    <div :class="['history-panel', { 'history-panel--hidden': isHidden }]">
      <div class="history-bar">
        <button
          type="button"
          class="history-toggle"
          data-testid="history-toggle"
          :aria-expanded="String(!isHidden)"
          :title="isHidden ? 'Show log' : 'Hide log'"
          @click="toggleLog"
        >
          <svg class="history-chevron" viewBox="0 0 12 12" aria-hidden="true">
            <path
              :d="isHidden ? 'M4 2.5L8.5 6L4 9.5' : 'M2.5 4L6 8.5L9.5 4'"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span class="history-scope-label" data-testid="history-scope-label">{{ currentLabel }}</span>
        </button>
        <div class="history-bar-actions">
          <div v-if="!isHidden" class="history-stepper" role="group">
            <button
              type="button"
              class="history-step-btn"
              data-testid="history-collapse"
              :aria-label="collapseAriaLabel"
              :title="collapseAriaLabel"
              @click="collapseStep"
            >
              <span aria-hidden="true" translate="no">−</span>
            </button>
            <button
              type="button"
              class="history-step-btn"
              data-testid="history-expand"
              :disabled="!canExpand"
              :aria-label="expandAriaLabel"
              :title="expandAriaLabel"
              @click="expandStep"
            >
              <span aria-hidden="true" translate="no">+</span>
            </button>
          </div>
          <button
            type="button"
            :class="['history-filter-btn', { active: filtersOpen || filterCount > 0 }]"
            data-testid="history-filter-toggle"
            :aria-expanded="String(filtersOpen && !isHidden)"
            @click="toggleFilters"
          >
            <svg class="history-filter-icon" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M1.5 2.5h11L8.4 7.3v3.6l-2.8 1.2V7.3L1.5 2.5z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.35"
                stroke-linejoin="round"
              />
            </svg>
            <span class="history-filter-label">Filter</span>
            <span v-if="filterCount" class="history-filter-count" translate="no">{{ filterCount }}</span>
          </button>
        </div>
      </div>

      <div v-if="filtersOpen && !isHidden" class="history-filters" data-testid="history-filters">
        <div class="history-actors">
          <label
            v-for="actor in actors"
            :key="actor.seat"
            :class="['history-actor', { checked: filters.actors.includes(actor.seat) }]"
          >
            <input v-model="filters.actors" type="checkbox" :value="actor.seat" :data-history-seat="actor.seat" />
            <span translate="no">{{ actor.name }}</span>
            <span v-if="actor.faction" class="history-actor-faction">{{ actor.faction }}</span>
          </label>
        </div>
        <div class="history-filter-selects">
          <select
            v-model="filters.round"
            class="form-control form-control-sm"
            aria-label="Round"
            data-testid="history-round"
            @change="onRoundFilterChange"
          >
            <option value="">All rounds</option>
            <option v-for="round in rounds" :key="round" :value="String(round)">
              {{ round === 0 ? "Setup" : `Round ${round}` }}
            </option>
          </select>
          <select
            v-model="filters.turn"
            class="form-control form-control-sm"
            aria-label="Turn"
            data-testid="history-turn"
            @change="onTurnFilterChange"
          >
            <option value="">All turns</option>
            <option v-for="turn in turns" :key="turn" :value="turn" translate="no">{{ turn }}</option>
          </select>
          <select
            v-model="filters.action"
            class="form-control form-control-sm"
            aria-label="Action"
            data-testid="history-action"
            @change="filters.building = ''"
          >
            <option value="">All actions</option>
            <option v-for="action in actionOptions" :key="action.value" :value="action.value">
              {{ action.label }}
            </option>
          </select>
          <select
            v-if="['', 'build', 'upgrade', 'gaia'].includes(filters.action)"
            v-model="filters.building"
            class="form-control form-control-sm"
            aria-label="Building type"
            data-testid="history-building"
          >
            <option value="">All buildings</option>
            <option v-for="building in buildingOptions" :key="building.value" :value="building.value">
              {{ building.label }}
            </option>
          </select>
          <button
            v-if="filterCount"
            type="button"
            class="btn btn-sm btn-outline-secondary history-reset-btn"
            data-testid="history-reset-filters"
            @click="resetFilters"
          >
            Reset filters
          </button>
        </div>
      </div>

      <div v-if="!isHidden && !hasHistoryRows" class="history-empty" role="status">
        <span>No moves match.</span>
        <button v-if="canExpand" type="button" class="history-link-btn" @click="expandAll">Entire game</button>
      </div>

      <div v-if="!isHidden && hasHistoryRows" class="history-table-scroll">
        <table class="table table-hover table-striped table-sm">
          <thead class="table-bordered">
            <td>Turn</td>
            <td>Moves</td>
            <td colspan="2">Changes</td>
            <td v-for="(h, i) in rowHeaders" :key="i" :title="h.title" :style="cellStyle(h)">
              {{ h.shortcut.toUpperCase() }}
            </td>
          </thead>
          <tbody>
            <tr class="major-event" v-if="engine.phase === 'endGame' && !filterCount">
              <td colspan="4">Game Ended</td>
            </tr>
            <template v-for="(event, i) in history">
              <tr
                v-for="j in rowSpan(event)"
                :key="`${i}-${j}`"
                :class="{ 'border-top': j == 0 }"
                :style="rowStyle(event)"
                :data-history-move-index="event.moveIndex"
                :role="event.moveIndex ? 'button' : ''"
                @click="event.moveIndex ? replayTo(event.moveIndex) : null"
              >
                <td
                  v-if="j === 1 && !['setupInit', 'moves-skipped', 'roundStart'].includes(event.phase)"
                  :rowspan="rowSpan(event)"
                  class="border-left turn"
                >
                  {{ event.round }}.{{ event.turn }}
                </td>
                <td v-if="event.phase === 'roundStart'" colspan="4" class="major-event">Round {{ event.round }}</td>
                <td v-else-if="event.phase === 'setupInit'" colspan="4" class="major-event border-left border-bottom">
                  Game Started
                </td>
                <td v-else-if="event.phase === 'roundIncome'" colspan="3" class="phase-change">Income phase</td>
                <td v-else-if="event.phase === 'roundGaia'" colspan="3" class="phase-change">Gaia phase</td>
                <td v-else-if="event.phase === 'roundMove'" colspan="3" class="phase-change">Move phase</td>
                <td v-else-if="event.phase === 'endGame'" colspan="3" class="phase-change">End scoring</td>
                <td v-else-if="j === 1" :rowspan="rowSpan(event)" class="move border-left">
                  <!-- Engine command notation has no contextual translations. -->
                  <div translate="no">{{ formatMove(event.move) }}</div>
                </td>
                <td v-if="event.changes.length > 0" :class="[j === 1 ? 'first-change' : 'changes', 'border-left']">
                  {{ formatSource(event.changes[j - 1].source) }}
                </td>
                <td v-else-if="event.phase == null" class="border-left" />
                <td v-if="event.changes.length > 0" :class="[j === 1 ? 'first-change' : 'changes']">
                  <RichTextView :content="parseRewards(event.changes[j - 1].changes)" />
                </td>
                <td v-else-if="event.phase == null" class="border-right" />
                <td
                  v-for="(value, k) in rowValues(event, j)"
                  :rowspan="rowSpan(event)"
                  :key="k"
                  :class="{
                    'extended-log': true,
                    'border-left': value.leftBorder,
                    'border-right': k === rowValues(event, j).length - 1,
                    'border-bottom': event.phase === 'setupInit',
                  }"
                >
                  <RichTextView :content="value.value" />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div v-if="showFooter" class="history-footer">
        <button
          v-if="canExpand"
          type="button"
          class="history-footer-btn history-footer-btn--primary"
          data-testid="history-footer-expand"
          @click="expandStep"
        >
          <span aria-hidden="true" translate="no">+</span>
          <span>{{ nextExpandLabel }}</span>
        </button>
        <button
          v-if="hasMoreBeyondNext"
          type="button"
          class="history-footer-btn"
          data-testid="history-footer-all"
          @click="expandAll"
        >
          All
        </button>
        <button
          v-if="isExpandedPastDefault"
          type="button"
          class="history-footer-btn history-footer-btn--collapse"
          data-testid="history-footer-collapse"
          @click="collapseStep"
        >
          <span aria-hidden="true" translate="no">−</span>
          <span>Less</span>
        </button>
        <button
          v-if="!canExpand && isExpandedPastDefault"
          type="button"
          class="history-footer-btn"
          data-testid="history-footer-hide"
          @click="toggleLog"
        >
          Hide
        </button>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import Engine, { formatLogSource, formatMoveNotation, Phase } from "@gaia-project/engine";
import type { PlayerColumn } from "src/logic/table/types";
import Vue from "vue";
import { Component, Prop } from "vue-property-decorator";
import { factionName } from "../data/factions";
import type { HistoryEntry } from "../data/log";
import { makeHistory } from "../data/log";
import type { RichText } from "../graphics/rich-text";
import type { HistoryStep } from "../logic/history";
import {
  buildHistorySteps,
  emptyHistoryFilters,
  filterHistory,
  historyActions,
  historyBuildings,
  historyExpandLabel,
  historyStepLabel,
  sliceHistoryByStep,
  submissionHistoryStart,
} from "../logic/history";
import { logPlayerTables } from "../logic/table/player";
import { cellStyle } from "../logic/table/util";
import { isTypingTarget } from "../logic/typing-target";
import { parseRewardsForLog } from "../logic/utils";
import RichTextView from "./Resources/RichTextView.vue";

@Component({
  components: { RichTextView },
})
export default class AdvancedLog extends Vue {
  private selectedStepId: string | null = null;
  filtersOpen = false;
  filters = emptyHistoryFilters();
  actionOptions = historyActions;
  buildingOptions = historyBuildings;

  @Prop()
  currentMove?: string;

  @Prop()
  hideLog?: boolean;

  mounted() {
    const keyListener = (e) => {
      // "h"/"y" typed into a chat composer or a bid box must stay in it - see logic/typing-target.ts.
      if (isTypingTarget(e.target)) {
        return;
      }
      switch (e.key) {
        case "h":
          this.toggleLog();
          break;
        case "y":
          this.toggleScope();
          break;
      }
    };
    window.addEventListener("keydown", keyListener);
    this.$on("hook:beforeDestroy", () => window.removeEventListener("keydown", keyListener));
  }

  get isHidden(): boolean {
    return !!this.hideLog;
  }

  formatMove(move?: string): string {
    return move ? formatMoveNotation(move, this.engine) : "";
  }

  formatSource(source?: string): string {
    return source ? formatLogSource(source, this.engine) : "";
  }

  toggleLog() {
    this.$emit("update:hideLog", !this.isHidden);
  }

  toggleScope() {
    if (this.isHidden) {
      this.selectedStepId = "all";
      this.$emit("update:hideLog", false);
      return;
    }
    this.selectedStepId = this.currentStep.kind === "all" ? null : "all";
  }

  expandStep() {
    if (this.isHidden) {
      this.selectedStepId = null;
      this.$emit("update:hideLog", false);
      return;
    }
    if (this.nextStep) {
      this.selectedStepId = this.nextStep.id;
    }
  }

  collapseStep() {
    if (this.isHidden) return;
    if (!this.prevStep || this.prevStep.kind === "hidden") {
      this.selectedStepId = null;
      this.$emit("update:hideLog", true);
      return;
    }
    this.selectedStepId = this.prevStep.id;
  }

  expandAll() {
    if (this.isHidden) {
      this.$emit("update:hideLog", false);
    }
    this.selectedStepId = "all";
  }

  toggleFilters() {
    if (this.isHidden) {
      this.filtersOpen = true;
      this.$emit("update:hideLog", false);
      return;
    }
    this.filtersOpen = !this.filtersOpen;
  }

  onRoundFilterChange() {
    this.filters.turn = "";
    if (!this.filters.round) return;
    const targetRound = Number(this.filters.round);
    if (targetRound === 0) {
      this.selectedStepId = "all";
      return;
    }
    if (
      this.currentStep.kind !== "all" &&
      (this.currentStep.kind !== "round" || (this.currentStep.minRound ?? Infinity) > targetRound)
    ) {
      const roundStep = this.steps.find((step) => step.id === `round:${targetRound}`);
      this.selectedStepId = roundStep ? roundStep.id : "all";
    }
  }

  onTurnFilterChange() {
    if (this.filters.turn && this.currentStep.kind !== "all") {
      this.selectedStepId = "all";
    }
  }

  resetFilters() {
    this.filters = emptyHistoryFilters();
  }

  get viewerSeat(): number | undefined {
    const seat = this.$store.state.player?.index ?? (this.$store.state.hosted ? undefined : this.engine.currentPlayer);
    return Number.isInteger(seat) && this.engine.players[seat] ? seat : undefined;
  }

  get submissionStart(): number | undefined {
    return submissionHistoryStart(this.engine, this.viewerSeat);
  }

  get steps(): HistoryStep[] {
    if (this.isHidden) return [{ id: "hidden", kind: "hidden" }];
    return buildHistorySteps(
      this.fullHistory,
      this.engine,
      this.viewerSeat,
      this.$store.getters.recentMoves.index,
      this.submissionStart,
      this.currentMove
    );
  }

  get currentStepIndex(): number {
    if (this.isHidden) return 0;
    if (this.selectedStepId) {
      const index = this.steps.findIndex((step) => step.id === this.selectedStepId);
      if (index > 0) return index;
    }
    return Math.min(1, this.steps.length - 1);
  }

  get currentStep(): HistoryStep {
    return this.steps[this.currentStepIndex];
  }

  get prevStep(): HistoryStep | undefined {
    return this.currentStepIndex > 0 ? this.steps[this.currentStepIndex - 1] : undefined;
  }

  get nextStep(): HistoryStep | undefined {
    return this.isHidden ? undefined : this.steps[this.currentStepIndex + 1];
  }

  get canExpand(): boolean {
    return !this.isHidden && !!this.nextStep;
  }

  get isExpandedPastDefault(): boolean {
    return !this.isHidden && this.currentStepIndex > 1;
  }

  get hasMoreBeyondNext(): boolean {
    return !this.isHidden && this.currentStepIndex + 2 < this.steps.length;
  }

  get showFooter(): boolean {
    return !this.isHidden && (this.canExpand || this.isExpandedPastDefault);
  }

  get currentLabel(): string {
    return historyStepLabel(this.currentStep);
  }

  get nextExpandLabel(): string {
    return this.nextStep ? historyExpandLabel(this.nextStep, this.currentStep) : "";
  }

  get collapseAriaLabel(): string {
    return this.prevStep?.kind === "hidden" ? "Hide log" : "Show less";
  }

  get expandAriaLabel(): string {
    return "Show more";
  }

  get actors() {
    return this.engine.players.map((player, seat) => ({
      seat,
      name: player.name || `P${seat + 1}`,
      faction: player.faction ? factionName(player.faction) : "",
    }));
  }

  get rounds(): number[] {
    return [...new Set(this.fullHistory.map((entry) => entry.round))].sort((a, b) => a - b);
  }

  get turns(): string[] {
    return [
      ...new Set(
        [...this.fullHistory]
          .reverse()
          .filter(
            (entry) =>
              !entry.phase && entry.turn > 0 && (!this.filters.round || entry.round === Number(this.filters.round))
          )
          .map((entry) => `${entry.round}.${entry.turn}`)
      ),
    ];
  }

  get filterCount(): number {
    return (
      Number(this.filters.actors.length > 0) +
      [this.filters.round, this.filters.turn, this.filters.action, this.filters.building].filter(Boolean).length
    );
  }

  replayTo(moveIndex: number) {
    this.$store.dispatch("replayTo", moveIndex + 1);
  }

  get engine(): Engine {
    return this.$store.state.data;
  }

  get extendedLog(): boolean {
    return this.$store.state.preferences.extendedLog;
  }

  get fullHistory(): HistoryEntry[] {
    if (this.isHidden) return [];
    return makeHistory(this.engine, this.$store.getters.recentMoves, false, this.currentMove, this.extendedLog);
  }

  get history(): HistoryEntry[] {
    if (this.isHidden) return [];
    const sliced = sliceHistoryByStep(this.fullHistory, this.currentStep, this.engine, this.currentMove);
    return filterHistory(sliced, this.engine, this.filters, undefined, this.currentMove);
  }

  get hasHistoryRows(): boolean {
    return this.history.some(
      (entry) => !entry.phase || entry.phase === Phase.SetupInit || entry.phase === Phase.EndGame
    );
  }

  rowSpan(entry: HistoryEntry): number {
    return entry.changes.length > 0 ? entry.changes.length : 1;
  }

  get rowHeaders(): PlayerColumn[] {
    return this.extendedLog ? logPlayerTables(this.engine).flatMap((t) => t.columns) : [];
  }

  cellStyle(c: PlayerColumn): string {
    return `${cellStyle(c.color)} border: 1px`;
  }

  parseRewards(s: string): RichText {
    return parseRewardsForLog(s);
  }

  rowStyle(event: HistoryEntry): Record<string, string> {
    if (event.color.trim().toLowerCase() !== "white") {
      return { backgroundColor: event.color, color: event.textColor };
    }
    // Neutral lifecycle rows are UI chrome, not game art. The log model intentionally retains its
    // historical white/purple values for exports and chart fixtures; translate only at render time
    // so dark mode does not produce a glaring white slab or lose the lifecycle accent.
    return {
      backgroundColor: "var(--ui-surface)",
      color: event.textColor === "black" ? "var(--ui-text)" : "var(--ui-log-accent)",
    };
  }

  rowValues(entry: HistoryEntry, change: number): { value: RichText; leftBorder: boolean }[] {
    if (!this.extendedLog || change > 1) {
      return [];
    }

    return entry.rows
      ? entry.rows.flatMap((r) =>
          r.map((value, i) => ({
            value,
            leftBorder: i == 0,
          }))
        )
      : logPlayerTables(this.engine).flatMap((t) =>
          t.columns.map((c, i) => ({
            value: [],
            leftBorder: i == 0,
          }))
        );
  }
}
</script>

<style lang="scss" scoped>
.history-host {
  min-width: 0;
}

.history-panel {
  min-width: 0;
  border: 1px solid var(--ui-border);
  border-radius: 0.4rem;
  background: var(--ui-surface);
  overflow: hidden;
}

.history-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  padding: 0.25rem 0.45rem;
  min-height: 2.25rem;
  background: var(--ui-surface-muted);
}

.history-panel:not(.history-panel--hidden) .history-bar {
  border-bottom: 1px solid var(--ui-border);
}

.history-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  flex: 1 1 auto;
  padding: 0.2rem 0.25rem;
  border: 0;
  border-radius: 0.25rem;
  background: transparent;
  color: var(--ui-text);
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.2;
  text-align: left;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background: var(--ui-surface-hover);
  }
}

.history-chevron {
  width: 0.75rem;
  height: 0.75rem;
  flex: 0 0 auto;
  color: var(--ui-text-muted);
}

.history-scope-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-bar-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex: 0 0 auto;
}

.history-stepper {
  display: inline-flex;
  align-items: stretch;
  border: 1px solid var(--ui-border);
  border-radius: 0.3rem;
  overflow: hidden;
  background: var(--ui-surface);
}

.history-step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.85rem;
  height: 1.7rem;
  padding: 0 0.35rem;
  border: 0;
  background: transparent;
  color: var(--ui-text);
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;

  & + & {
    border-left: 1px solid var(--ui-border);
  }

  &:hover:not(:disabled),
  &:focus-visible:not(:disabled) {
    background: var(--ui-surface-hover);
  }

  &:disabled {
    color: var(--ui-text-subtle);
    opacity: 0.45;
    cursor: default;
  }
}

.history-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  height: 1.7rem;
  padding: 0 0.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.3rem;
  background: var(--ui-surface);
  color: var(--ui-text-muted);
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background: var(--ui-surface-hover);
    color: var(--ui-text);
  }

  &.active {
    background: var(--ui-surface-active);
    border-color: var(--ui-info-border);
    color: var(--ui-info-text);
  }
}

.history-filter-icon {
  width: 0.8rem;
  height: 0.8rem;
  flex: 0 0 auto;
}

.history-filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.05rem;
  height: 1.05rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: var(--ui-primary);
  color: var(--ui-primary-text);
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1;
}

.history-filters {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.5rem 0.55rem;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-surface);
}

.history-actors {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.history-actor {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin: 0;
  padding: 0.15rem 0.45rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-surface-muted);
  color: var(--ui-text);
  font-size: 0.78rem;
  line-height: 1.3;
  cursor: pointer;
  overflow-wrap: anywhere;

  input {
    margin: 0;
  }

  &.checked {
    background: var(--ui-surface-active);
    border-color: var(--ui-info-border);
    color: var(--ui-info-text);
  }
}

.history-actor-faction {
  color: var(--ui-text-muted);

  &::before {
    content: "·";
    margin-right: 0.25rem;
  }

  .history-actor.checked & {
    color: inherit;
    opacity: 0.85;
  }
}

.history-filter-selects {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: 0.35rem;
  align-items: center;

  select {
    color: var(--ui-text);
    background-color: var(--ui-input-bg);
    border-color: var(--ui-border);
    font-size: 0.8rem;
    height: 1.85rem;
    padding: 0.15rem 0.4rem;
  }
}

.history-reset-btn {
  height: 1.85rem;
  padding: 0 0.55rem;
  font-size: 0.78rem;
  justify-self: start;
}

.history-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.65rem 0.75rem;
  font-size: 0.82rem;
  color: var(--ui-text-muted);
}

.history-link-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ui-link);
  font-size: inherit;
  font-weight: 600;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    color: var(--ui-link-hover);
    text-decoration: underline;
  }
}

.history-table-scroll {
  overflow-x: auto;
}

.history-table-scroll .table {
  margin-bottom: 0;
}

.history-table-scroll .table thead td {
  border-top: 0;
}

.history-table-scroll .table td:first-child {
  border-left: 0 !important;
}

.history-table-scroll .table td:last-child {
  border-right: 0 !important;
}

.history-table-scroll .table tbody tr:last-child td {
  border-bottom: 0 !important;
}

.history-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
  padding: 0.2rem 0.45rem;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-surface-muted);
}

.history-footer-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.45rem;
  border: 0;
  border-radius: 0.25rem;
  background: transparent;
  color: var(--ui-text-muted);
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background: var(--ui-surface-hover);
    color: var(--ui-text);
  }
}

.history-footer-btn--primary {
  color: var(--ui-link);

  &:hover,
  &:focus-visible {
    color: var(--ui-link-hover);
  }
}

.history-footer-btn--collapse {
  margin-left: auto;
}

@media (max-width: 575px) {
  .history-filter-selects {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .history-table-scroll .table {
    font-size: 0.82rem;
  }
}

@media (max-width: 359px) {
  .history-filter-label {
    display: none;
  }
}

.table thead td,
.extended-log,
.turn {
  text-align: center;
}

.major-event {
  font-weight: bold;
  color: inherit;
}

.phase-change {
  font-style: italic;
}

.move {
  word-break: break-word;
}

td {
  vertical-align: middle !important;
}

.first-change {
  border-bottom: none !important;
}

.changes {
  border-top: none !important;
}
</style>
