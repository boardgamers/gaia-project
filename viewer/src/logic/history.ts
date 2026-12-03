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
  const matching = new Set(
    history.filter((entry) => {
      if (entry.phase === Phase.RoundStart || entry.phase === "moves-skipped") return false;
      if (start !== undefined && positions.get(entry) < start) return false;
      if (filters.round && entry.round !== Number(filters.round)) return false;
      if (filters.turn && `${entry.round}.${entry.turn}` !== filters.turn) return false;
      const raw = entry.moveIndex !== undefined ? engine.moveHistory[entry.moveIndex] : undefined;
      const commands = parseCommands(raw ?? (entry.moveIndex === engine.moveHistory.length ? (currentMove ?? "") : ""));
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
