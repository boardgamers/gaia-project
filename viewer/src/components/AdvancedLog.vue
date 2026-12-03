<template>
  <div v-if="engine.phase !== 'setupInit'" class="history-panel">
    <div class="history-toolbar">
      <label class="history-field">
        <span>History range</span>
        <select v-model="selectedScope" class="form-control form-control-sm" data-testid="history-scope">
          <option v-if="viewerSeat !== undefined" value="recent">{{ recentLabel }}</option>
          <option v-if="submissionStart !== undefined" value="turn">Since my last turn</option>
          <option value="round">This round</option>
          <option value="all">Entire game</option>
        </select>
      </label>
      <b-checkbox :checked="hideLog" @change="toggleLog"
        ><RichTextView :content="[{ text: '<u>H</u>ide log until next turn' }]"
      /></b-checkbox>
    </div>
    <p v-if="selectedScope === 'recent' && submissionStart !== undefined" class="history-help">
      Includes automatic moves since your last submission. Opening the game does not reset this range.
    </p>
    <p v-else-if="selectedScope === 'recent'" class="history-help">
      No submission recorded yet; showing history since your last turn.
    </p>
    <details class="history-filter-panel">
      <summary>
        Filter history<span v-if="filterCount" class="history-filter-count" translate="no"> ({{ filterCount }})</span>
      </summary>
      <div class="history-filters">
        <fieldset class="history-actors">
          <legend>Players / factions</legend>
          <span class="history-help">No selection means everyone.</span>
          <label v-for="actor in actors" :key="actor.seat" class="history-actor">
            <input v-model="filters.actors" type="checkbox" :value="actor.seat" :data-history-seat="actor.seat" />
            <span translate="no">{{ actor.name }}</span>
            <span v-if="actor.faction"> · {{ actor.faction }}</span>
          </label>
        </fieldset>
        <label class="history-field">
          <span>Round</span>
          <select
            v-model="filters.round"
            class="form-control form-control-sm"
            data-testid="history-round"
            @change="filters.turn = ''"
          >
            <option value="">All rounds</option>
            <option v-for="round in rounds" :key="round" :value="String(round)">
              {{ round === 0 ? "Setup" : round }}
            </option>
          </select>
        </label>
        <label class="history-field">
          <span>Turn</span>
          <select v-model="filters.turn" class="form-control form-control-sm" data-testid="history-turn">
            <option value="">All turns</option>
            <option v-for="turn in turns" :key="turn" :value="turn" translate="no">{{ turn }}</option>
          </select>
        </label>
        <label class="history-field">
          <span>Action</span>
          <select
            v-model="filters.action"
            class="form-control form-control-sm"
            data-testid="history-action"
            @change="filters.building = ''"
          >
            <option value="">All actions</option>
            <option v-for="action in actionOptions" :key="action.value" :value="action.value">
              {{ action.label }}
            </option>
          </select>
        </label>
        <label v-if="['', 'build', 'upgrade', 'gaia'].includes(filters.action)" class="history-field">
          <span>Building type</span>
          <select v-model="filters.building" class="form-control form-control-sm" data-testid="history-building">
            <option value="">All buildings</option>
            <option v-for="building in buildingOptions" :key="building.value" :value="building.value">
              {{ building.label }}
            </option>
          </select>
        </label>
        <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="!filterCount" @click="resetFilters">
          Reset filters
        </button>
      </div>
    </details>
    <p v-if="!hideLog && !hasHistoryRows" class="history-empty" role="status">
      No moves match this history range and filters.
    </p>
    <div class="history-table-scroll">
      <table class="table table-hover table-striped table-sm">
        <thead v-if="!hideLog" class="table-bordered">
          <td>Turn</td>
          <td>Moves</td>
          <td colspan="2">Changes</td>
          <td v-for="(h, i) in rowHeaders" :key="i" :title="h.title" :style="cellStyle(h)">
            {{ h.shortcut.toUpperCase() }}
          </td>
        </thead>
        <tbody>
          <tr class="major-event" v-if="engine.phase === 'endGame'">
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
              <td v-else-if="event.phase === 'moves-skipped'" colspan="4" class="major-event border-left border-bottom">
                Choose Entire game to expand history.
              </td>
              <td v-else-if="event.phase === 'roundIncome'" colspan="3" class="phase-change">Income phase</td>
              <td v-else-if="event.phase === 'roundGaia'" colspan="3" class="phase-change">Gaia phase</td>
              <td v-else-if="event.phase === 'roundMove'" colspan="3" class="phase-change">Move phase</td>
              <td v-else-if="event.phase === 'endGame'" colspan="3" class="phase-change">End scoring</td>
              <td v-else-if="j === 1" :rowspan="rowSpan(event)" class="move border-left">
                <!-- Engine command notation has no contextual translations. -->
                <div translate="no">{{ event.move }}</div>
              </td>
              <td v-if="event.changes.length > 0" :class="[j === 1 ? 'first-change' : 'changes', 'border-left']">
                {{ event.changes[j - 1].source }}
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
                  'border-bottom': ['moves-skipped', 'setupInit'].includes(event.phase),
                }"
              >
                <RichTextView :content="value.value" />
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>
<script lang="ts">
import Engine from "@gaia-project/engine";
import type { PlayerColumn } from "src/logic/table/types";
import Vue from "vue";
import { Component, Prop } from "vue-property-decorator";
import { factionName } from "../data/factions";
import type { HistoryEntry } from "../data/log";
import { makeHistory } from "../data/log";
import type { RichText } from "../graphics/rich-text";
import {
  emptyHistoryFilters,
  filterHistory,
  historyActions,
  historyBuildings,
  submissionHistoryStart,
} from "../logic/history";
import { logPlayerTables } from "../logic/table/player";
import { cellStyle } from "../logic/table/util";
import { isTypingTarget } from "../logic/typing-target";
import { parseRewardsForLog } from "../logic/utils";
import RichTextView from "./Resources/RichTextView.vue";

type LogScope = "recent" | "turn" | "round" | "all";
@Component({
  components: { RichTextView },
})
export default class AdvancedLog extends Vue {
  private scope: LogScope = "recent";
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

  toggleLog() {
    this.$emit("update:hideLog", !this.hideLog);
  }

  toggleScope() {
    this.selectedScope = this.selectedScope === "all" ? "recent" : "all";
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

  get recentLabel(): string {
    return this.submissionStart === undefined ? "Since my last turn" : "Since my last submission";
  }

  get selectedScope(): LogScope {
    if (this.viewerSeat === undefined && ["recent", "turn"].includes(this.scope)) return "all";
    if (this.scope === "turn" && this.submissionStart === undefined) return "recent";
    return this.scope;
  }

  set selectedScope(scope: LogScope) {
    this.scope = scope;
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
    if (this.hideLog) return [];
    return makeHistory(this.engine, this.$store.getters.recentMoves, false, this.currentMove, this.extendedLog);
  }

  get history(): HistoryEntry[] {
    let start: number | undefined;
    if (this.selectedScope === "recent" || this.selectedScope === "turn") {
      const previousTurn = this.$store.getters.recentMoves.index;
      start = this.selectedScope === "recent" ? this.submissionStart : undefined;
      if (start === undefined && previousTurn >= 0) start = previousTurn;
    }
    const filters =
      this.selectedScope === "round" ? { ...this.filters, round: String(this.engine.round) } : this.filters;
    // An explicit round filter still composes with the current-round range.
    if (this.selectedScope === "round" && this.filters.round && Number(this.filters.round) !== this.engine.round)
      return [];
    return filterHistory(this.fullHistory, this.engine, filters, start, this.currentMove);
  }

  get hasHistoryRows(): boolean {
    return this.history.some((entry) => !entry.phase);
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
.history-panel {
  min-width: 0;
}

.history-toolbar,
.history-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 0.6rem 1rem;
}

.history-toolbar {
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.history-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  font-size: 0.85rem;
  min-width: 7rem;
  max-width: 100%;
}

.history-field select {
  color: var(--ui-text);
  background-color: var(--ui-surface);
  border-color: var(--ui-border);
}

.history-filter-panel {
  margin: 0.5rem 0;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.4rem;
  background: var(--ui-surface);
}

.history-filter-panel summary {
  cursor: pointer;
  font-weight: 600;
}

.history-filters {
  padding-top: 0.75rem;
}

.history-actors {
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 1rem;
}

.history-actors legend {
  font-size: 0.85rem;
  margin-bottom: 0.25rem;
}

.history-actor {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin: 0;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}

.history-help {
  font-size: 0.8rem;
  color: var(--ui-text-muted);
  margin-bottom: 0.25rem;
}

.history-empty {
  padding: 1rem;
  text-align: center;
  color: var(--ui-text-muted);
}

.history-table-scroll {
  overflow-x: auto;
}

@media (max-width: 575px) {
  .history-filters .history-field {
    flex: 1 1 8rem;
    min-width: 0;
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

.custom-checkbox {
  margin-right: 1em;
  margin-left: 1em;
}
</style>
