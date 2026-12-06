import type Engine from "@gaia-project/engine";
import { Building, Command, Phase } from "@gaia-project/engine";
import type { HistoryEntry } from "../data/log";
import type { CommandObject } from "./recent";
import { parseCommands } from "./recent";

export const historyActions = [
  { value: "build", label: "Builds / upgrades" },
  { value: "upgrade", label: "Upgrades" },
  { value: "research", label: "Research" },
  { value: "federation", label: "Federations" },
  { value: "tech", label: "Technology tiles" },
  { value: "board", label: "Power / QIC actions" },
  { value: "special", label: "Special actions" },
  { value: "gaia", label: "Gaiaforming" },
  { value: "ship", label: "Spaceship actions / exploration" },
  { value: "artifact", label: "Artifacts" },
  { value: "charge", label: "Power charging / declining" },
  { value: "conversion", label: "Conversions / burning power" },
  { value: "pass", label: "Passing" },
  { value: "setup", label: "Setup / auctions" },
] as const;

export const historyBuildings = [
  { value: Building.Mine, label: "Mine" },
  { value: Building.TradingStation, label: "Trading station" },
  { value: Building.ResearchLab, label: "Research lab" },
  { value: Building.PlanetaryInstitute, label: "Planetary institute" },
  { value: "academy", label: "Academy" },
  { value: Building.GaiaFormer, label: "Gaiaformer" },
  { value: Building.SpaceStation, label: "Space station" },
];

export type HistoryAction = "" | (typeof historyActions)[number]["value"];
export type HistoryFilters = {
  /** Seat indices, not display names (which need not be unique). Empty means everyone. */
  actors: number[];
  round: string;
  /** The existing log's round.turn identifier, e.g. 3.2. */
  turn: string;
  action: HistoryAction;
  building: string;
};

export type HistoryStepKind = "hidden" | "endScoring" | "turn" | "submission" | "round" | "all";

export type HistoryStep = {
  id: string;
  kind: HistoryStepKind;
  /** Starting move index for "turn" and "submission" steps. */
  start?: number;
  /** Earliest round included for "round" steps (shows rounds >= minRound). */
  minRound?: number;
  /** Latest round in the game, used to format ranges like "Rounds 4–6". */
  maxRound?: number;
};

export function emptyHistoryFilters(): HistoryFilters {
  return { actors: [], round: "", turn: "", action: "", building: "" };
}

/** A server-confirmed boundary, never a local draft, refresh or automatically played turn. */
export function submissionHistoryStart(engine: Engine, seat?: number): number | undefined {
  if (!Number.isInteger(seat) || !engine.players[seat]) return undefined;
  const start = engine.automation?.lastSubmittedMove?.[seat];
  return Number.isInteger(start) && start >= 0 && start <= engine.moveHistory.length ? start : undefined;
}

function isUpgrade(command: CommandObject): boolean {
  return (
    command.command === Command.Build &&
    [
      Building.TradingStation,
      Building.ResearchLab,
      Building.PlanetaryInstitute,
      Building.Academy1,
      Building.Academy2,
    ].includes(command.args[0] as Building)
  );
}

function matchesAction(command: CommandObject, action: HistoryAction): boolean {
  const kind = command.command;
  switch (action) {
    case "":
      return true;
    case "build":
      return kind === Command.Build || kind === Command.PlaceLostPlanet;
    case "upgrade":
      return isUpgrade(command);
    case "research":
      return kind === Command.UpgradeResearch;
    case "federation":
      return kind === Command.FormFederation;
    case "tech":
      return kind === Command.ChooseTechTile;
    case "board":
      return kind === Command.Action;
    case "special":
      return kind === Command.Special;
    case "gaia":
      return kind === Command.GaiaFormTransdim || (kind === Command.Build && command.args[0] === Building.GaiaFormer);
    case "ship":
      return kind === Command.SpaceshipAction || kind === Command.Explore;
    case "artifact":
      return kind === Command.ExamineArtifact || kind === Command.ChooseArtifactToken;
    case "charge":
      return kind === Command.ChargePower || kind === Command.Decline;
    case "conversion":
      return kind === Command.Spend || kind === Command.BurnPower;
    case "pass":
      return kind === Command.Pass;
    case "setup":
      return [
        Command.Init,
        Command.Setup,
        Command.RotateSectors,
        Command.ChooseFaction,
        Command.BanFaction,
        Command.Bid,
        Command.SilentBid,
        Command.PreferenceBid,
        Command.ChooseRoundBooster,
      ].includes(kind);
  }
}

function matchesBuilding(command: CommandObject, building: string): boolean {
  if (!building) return true;
  // Navigation level 5 places a mine via a separate command, not `build m`.
  if (command.command === Command.PlaceLostPlanet) return building === Building.Mine;
  if (command.command !== Command.Build) return false;
  return building === "academy"
    ? [Building.Academy1, Building.Academy2].includes(command.args[0] as Building)
    : command.args[0] === building;
}

/**
 * Filter the already-computed history, never replay a filtered move list. This preserves turn
 * numbers, resource totals and absolute replay targets. Match raw commands, not translated labels
 * or reward prose. A matching move retains its entire command chain and changes for context.
 */
export function filterHistory(
  history: HistoryEntry[],
  engine: Engine,
  filters: HistoryFilters,
  start?: number,
  currentMove?: string
): HistoryEntry[] {
  const narrowing = !!(filters.actors.length || filters.round || filters.turn || filters.action || filters.building);
  if (!narrowing && start === undefined) return history;

  // Lifecycle/income rows have no moveIndex. Associate them with the preceding real move, but
  // retain round headings separately so a mid-round cutoff still has its round's context.
  let position = -1;
  const positions = new Map<HistoryEntry, number>();
  for (const entry of [...history].reverse()) {
    if (entry.moveIndex !== undefined) position = entry.moveIndex;
    positions.set(entry, position);
  }
  if (currentMove && history[0] && history[0].moveIndex === undefined && !history[0].phase) {
    positions.set(history[0], engine.moveHistory.length);
  }
  const matching = new Set(
    history.filter((entry) => {
      if (entry.phase === Phase.RoundStart || entry.phase === "moves-skipped") return false;
      if (start !== undefined && positions.get(entry) < start) return false;
      if (filters.round && entry.round !== Number(filters.round)) return false;
      if (filters.turn && `${entry.round}.${entry.turn}` !== filters.turn) return false;
      const raw = entry.moveIndex !== undefined ? engine.moveHistory[entry.moveIndex] : undefined;
      const isLiveMove = currentMove && entry === history[0] && entry.moveIndex === undefined && !entry.phase;
      const commands = parseCommands(
        raw ?? (entry.moveIndex === engine.moveHistory.length || isLiveMove ? (currentMove ?? "") : "")
      );
      if (filters.actors.length) {
        // Auctions may assign a selected faction to a different player. An explicit pN actor
        // identifies who actually chose/bid, regardless of who owns that faction now.
        const seatActor = /^p(\d+)$/.exec(commands[0]?.faction ?? "");
        const matchesActor = seatActor
          ? filters.actors.includes(Number(seatActor[1]) - 1)
          : filters.actors.some((seat) => {
              const faction = engine.players[seat]?.faction;
              return faction && entry.faction === faction;
            });
        if (!matchesActor) return false;
      }
      if (filters.action || filters.building) {
        return commands.some(
          (command) => matchesAction(command, filters.action) && matchesBuilding(command, filters.building)
        );
      }
      return true;
    })
  );
  const rounds = new Set([...matching].filter((entry) => !entry.phase).map((entry) => entry.round));
  return history.filter(
    (entry) => matching.has(entry) || (entry.phase === Phase.RoundStart && rounds.has(entry.round))
  );
}

export function sliceHistoryByStep(
  fullHistory: HistoryEntry[],
  step: HistoryStep,
  engine: Engine,
  currentMove?: string
): HistoryEntry[] {
  switch (step.kind) {
    case "hidden":
      return [];
    case "all":
      return fullHistory;
    case "endScoring": {
      const endIndex = fullHistory.findIndex((entry) => entry.phase === Phase.EndGame);
      return endIndex >= 0 ? fullHistory.slice(0, endIndex + 1) : [];
    }
    case "turn":
    case "submission":
      return filterHistory(fullHistory, engine, emptyHistoryFilters(), step.start, currentMove);
    case "round": {
      const minRound = step.minRound ?? 0;
      if (minRound <= 0) return fullHistory;
      const matching = new Set(
        fullHistory.filter(
          (entry) =>
            entry.phase !== Phase.RoundStart &&
            entry.phase !== Phase.SetupInit &&
            entry.phase !== "moves-skipped" &&
            entry.round >= minRound
        )
      );
      const rounds = new Set([...matching].filter((entry) => !entry.phase).map((entry) => entry.round));
      return fullHistory.filter(
        (entry) => matching.has(entry) || (entry.phase === Phase.RoundStart && rounds.has(entry.round))
      );
    }
  }
}

function contentCount(entries: HistoryEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    if (!entry.phase) count++;
  }
  return count;
}

function isOnlyInitMissing(entries: HistoryEntry[], fullHistory: HistoryEntry[]): boolean {
  const included = new Set(entries);
  const missing = fullHistory.filter((entry) => !entry.phase && !included.has(entry));
  return missing.length === 1 && missing[0].moveIndex === 0 && /^init\b/.test(missing[0].move ?? "");
}

function latestTurnMoveStart(fullHistory: HistoryEntry[]): number | undefined {
  const newest = fullHistory.find((entry) => !entry.phase && entry.moveIndex !== undefined);
  if (!newest || newest.turn <= 0) return undefined;
  let start = newest.moveIndex;
  for (const entry of fullHistory) {
    if (!entry.phase && entry.moveIndex !== undefined && entry.round === newest.round && entry.turn === newest.turn) {
      start = Math.min(start, entry.moveIndex);
    }
  }
  return start;
}

const stepPriority: Record<HistoryStepKind, number> = {
  hidden: 0,
  endScoring: 1,
  turn: 2,
  round: 3,
  submission: 4,
  all: 5,
};

/**
 * Build the strictly expanding ladder of history views from Hidden up to Entire game.
 * Index 0 is always "hidden"; index 1 is always the default visible view:
 * - finished games with end scoring -> End scoring
 * - active seated players -> Last turn
 * - spectators (or finished games without end scoring) -> latest turn
 * Subsequent steps reveal strictly more history without duplicates or no-op transitions.
 */
export function buildHistorySteps(
  fullHistory: HistoryEntry[],
  engine: Engine,
  viewerSeat: number | undefined,
  recentMoveIndex: number,
  submissionStart: number | undefined,
  currentMove?: string
): HistoryStep[] {
  const hidden: HistoryStep = { id: "hidden", kind: "hidden" };
  const all: HistoryStep = { id: "all", kind: "all" };
  if (fullHistory.length === 0) return [hidden, all];

  const totalContent = contentCount(fullHistory);
  const measure = (step: HistoryStep) => {
    const entries = sliceHistoryByStep(fullHistory, step, engine, currentMove);
    const count = contentCount(entries);
    const effectivelyAll = count >= totalContent || isOnlyInitMissing(entries, fullHistory);
    return { step, count, effectivelyAll };
  };

  const rounds = [
    ...new Set(fullHistory.filter((entry) => !entry.phase && entry.round > 0).map((entry) => entry.round)),
  ].sort((a, b) => b - a);
  const maxRound = rounds[0] ?? 0;

  const isEnded = engine.phase === Phase.EndGame;
  let anchorCandidate: HistoryStep | undefined;
  if (isEnded && fullHistory.some((entry) => entry.phase === Phase.EndGame)) {
    anchorCandidate = { id: "endScoring", kind: "endScoring" };
  } else if (viewerSeat !== undefined && recentMoveIndex >= 0) {
    anchorCandidate = { id: "turn", kind: "turn", start: recentMoveIndex };
  } else if (viewerSeat === undefined) {
    const start = latestTurnMoveStart(fullHistory);
    if (start !== undefined) {
      anchorCandidate = { id: "turn", kind: "turn", start };
    }
  }

  const anchorMeasured = anchorCandidate ? measure(anchorCandidate) : undefined;
  if (!anchorMeasured || anchorMeasured.count === 0 || anchorMeasured.effectivelyAll) {
    return [hidden, all];
  }

  const candidates: HistoryStep[] = [];
  let turnCount = anchorMeasured.count;
  if (anchorMeasured.step.kind === "endScoring" && viewerSeat !== undefined && recentMoveIndex >= 0) {
    const turnStep: HistoryStep = { id: "turn", kind: "turn", start: recentMoveIndex };
    const turnMeasured = measure(turnStep);
    if (turnMeasured.count > anchorMeasured.count) {
      turnCount = turnMeasured.count;
      if (!turnMeasured.effectivelyAll) {
        candidates.push(turnStep);
      }
    }
  }
  if (viewerSeat !== undefined && submissionStart !== undefined) {
    const subStep: HistoryStep = { id: "submission", kind: "submission", start: submissionStart };
    const subMeasured = measure(subStep);
    if (subMeasured.count > turnCount && !subMeasured.effectivelyAll) {
      candidates.push(subStep);
    }
  }
  for (const r of rounds) {
    candidates.push({ id: `round:${r}`, kind: "round", minRound: r, maxRound });
  }

  const expansions = candidates
    .map(measure)
    .filter((m) => m.count > anchorMeasured.count && !m.effectivelyAll)
    .sort((a, b) => a.count - b.count || stepPriority[a.step.kind] - stepPriority[b.step.kind]);

  const deduped: HistoryStep[] = [];
  let prevCount = anchorMeasured.count;
  for (const item of expansions) {
    if (item.count > prevCount) {
      deduped.push(item.step);
      prevCount = item.count;
    }
  }

  return [hidden, anchorMeasured.step, ...deduped, all];
}

export function historyStepLabel(step: HistoryStep): string {
  switch (step.kind) {
    case "hidden":
      return "Log";
    case "endScoring":
      return "End scoring";
    case "turn":
      return "Last turn";
    case "submission":
      return "Last submission";
    case "round":
      return step.minRound === step.maxRound ? `Round ${step.minRound}` : `Rounds ${step.minRound}–${step.maxRound}`;
    case "all":
      return "Entire game";
  }
}

export function historyExpandLabel(nextStep: HistoryStep, currentStep: HistoryStep): string {
  switch (nextStep.kind) {
    case "round":
      return `Round ${nextStep.minRound}`;
    case "all":
      return currentStep.kind === "round" && currentStep.minRound === 1 ? "Setup" : "Entire game";
    default:
      return historyStepLabel(nextStep);
  }
}
