import Engine, {
  AdvTechTile,
  AdvTechTilePos,
  ArtifactToken,
  BoardAction,
  Booster,
  Command,
  Event,
  EventSource,
  Expansion,
  Faction,
  finalRankings,
  gainFinalScoringVictoryPoints,
  hasExpansion,
  Player,
  PlayerEnum,
  ResearchField,
  Resource,
  Round,
  RoundScoring,
  Spaceship,
  TechPos,
} from "@gaia-project/engine";
import { boosterData } from "../../data/boosters";
import { advancedTechTileData } from "../../data/tech-tiles";
import { colorCodes } from "../color-codes";
import { parseCommands } from "../recent";
import type { DatasetFactory, IncludeRounds } from "./charts";
import { extractChanges, finalScoringRound, getDataPoints } from "./charts";
import { countResearch } from "./research";

function simulateIncome(pl: Player, consume: (p: Player) => void, engineVersion: string): number {
  const json = JSON.parse(JSON.stringify(pl));
  delete json.federationCache; // otherwise we need to pass the map when loading
  const clone = Player.fromData(json, null, null, 0, engineVersion);
  consume(clone);
  return clone.data.victoryPoints - pl.data.victoryPoints;
}

type VictoryPointAggregate = {
  label: string;
  description: string;
  color: string;
};

const charge: VictoryPointAggregate = {
  label: "Charge",
  description: "10 starting points - initial bid - points spend for power charges",
  color: "--res-power",
};

const finalScoring: VictoryPointAggregate = {
  label: "Final",
  description: "Final Scoring A + B",
  color: "--rt-sci",
};

const otherScoring: VictoryPointAggregate = {
  label: "Other",
  description: "Base Tech Tiles, Gleens special, Gaia level 5",
  color: "--tech-tile",
};

export type VictoryPointType =
  EventSource | "chart-init" | "chart-bid" | "chart-spend" | "chart-final1" | "chart-final2" | AdvTechTile;

export type VictoryPointSource = {
  types: VictoryPointType[];
  label: string;
  description?: string;
  color: string;
  roundValues?: (e: Engine, p: Player) => Map<number, number>;
  initialValue?: (p: Player) => number;
  aggregate?: VictoryPointAggregate;
  ignoreEndScoring?: boolean;
};

function vpProjection(events: Event[], sources: EventSource[], e: Engine, eachRound: boolean, addedRounds: number) {
  let points = 0;
  for (const e of events) {
    if (sources.includes(e.source)) {
      for (const reward of e.rewards) {
        if (reward.type == Resource.VictoryPoint) {
          points += reward.count;
        }
      }
    }
  }

  const map = new Map<number, number>();
  for (let round = e.round + addedRounds; round <= Round.LastRound; round++) {
    map.set(round, points);
    if (!eachRound) {
      break;
    }
  }
  return map;
}

function passIncomeProjection(
  sources: EventSource[],
  eachRound: boolean
): (e: Engine, p: Player) => Map<number, number> | null {
  return (e, p) => {
    const hasPassed = e.passedPlayers?.includes(p.player) ?? false;
    if (e.isLastRound && hasPassed) {
      return null;
    }
    return vpProjection(p.passIncomeEvents(), sources, e, eachRound, hasPassed ? 1 : 0);
  };
}

function finalScoringProjection(finalTile: number): (engine: Engine, pl: Player) => Map<any, number> {
  return (engine: Engine, pl: Player) => {
    const points = simulateIncome(
      pl,
      (clone) =>
        gainFinalScoringVictoryPoints(
          finalRankings([engine.tiles.scorings.final[finalTile]], engine.players, engine.expansions),
          clone
        ),
      engine.version
    );
    return new Map([[finalScoringRound, points]]);
  };
}

export const roundScoring = "Round";
export const victoryPointSources = (
  finalTileName: (tile: number) => string,
  expansion: Expansion,
  factions: Faction[]
): VictoryPointSource[] => {
  const sources: VictoryPointSource[] = [
    {
      types: ["chart-init"],
      label: "Initial",
      description: "10 starting points",
      color: "--gaia",
      aggregate: charge,
      initialValue: () => 10,
    },
    {
      types: ["chart-bid"],
      label: "Bid",
      description: "Initial bid",
      color: "--volcanic",
      aggregate: charge,
      initialValue: (p) => -p.data.bid,
    },
    {
      types: [Command.ChargePower],
      label: "Charge",
      description: "Points spend for power charges",
      color: "--res-power",
      aggregate: charge,
    },
    {
      types: TechPos.values(Expansion.All),
      label: "Base Tech",
      description: "Base Tech Tiles",
      color: "--tech-tile",
      aggregate: otherScoring,
    },
    {
      types: [Faction.Gleens],
      label: "Gleens",
      description: "Gleens special",
      color: "--desert",
      aggregate: otherScoring,
    },
    {
      types: RoundScoring.values(),
      label: roundScoring,
      description: "Round Bonus",
      color: "--titanium",
    },
    {
      types: Booster.values(expansion),
      label: "Booster",
      description: "Round Boosters",
      color: colorCodes.booster.color,
      roundValues: passIncomeProjection(Booster.values(expansion), false),
    },
    {
      // T F Mars/Eclipse's spaceship-board QIC action grants VP directly (2vp, +1vp per tech
      // tile/planet type) - tagged with the ship itself as source (spaceships.ts's
      // spaceshipActionEffects), not a BoardAction, but it's still a QIC action so it belongs here
      // rather than under "Spaceship" (which is just the VP cost of exploring - see below).
      //
      // BoardAction.Qic2 is added unconditionally, even though BoardAction.values(expansion)
      // itself correctly excludes it under Lost Fleet (that list gates "is this a legal action to
      // take", and Qic2 as a live board action is genuinely replaced by the spaceship boards' own
      // QIC actions there - see the enum's own doc comment). But rescoring a Federation tile always
      // tags its reward "qic2" (move/federation.ts's moveChooseFederationTile/
      // rescoreSpaceshipFederationToken both hardcode BoardAction.Qic2 as the EventSource,
      // regardless of what triggered the rescore) - including Lost Fleet's own Twilight ship-board
      // QIC action and Artifact-token rescores (the latter are reattributed in victoryPointDetails).
      // Filtering "qic2" out of `types` for Lost Fleet games
      // silently dropped every rescored Federation tile's VP from the stats total while the
      // player's real victoryPoints correctly kept it - confirmed against a real finished game
      // (PROGRESS.md's "solar drift" report) where 2 Twilight-QIC rescores left 2 players' displayed
      // totals 14 VP under their actual score.
      types: [...Array.from(BoardAction.values(expansion)), BoardAction.Qic2, Spaceship.TFMars, Spaceship.Eclipse],
      label: "QIC",
      description: "QIC actions, including T F Mars/Eclipse's spaceship-board QIC action",
      color: "--specialAction",
    },
    {
      types: [Command.UpgradeResearch] as VictoryPointType[],
      label: "Research",
      description: "Research in counted in the round where the level is reached",
      color: "--res-knowledge",
    },
    {
      types: [ResearchField.GaiaProject],
      label: "Gaia",
      description: "Gaia forming level 5",
      color: "--rt-gaia",
      ignoreEndScoring: true, //this is where the game scores research regularly
      aggregate: otherScoring,
    },
    {
      types: [ResearchField.Economy],
      label: "Economy",
      description: "Victory points from Economy track income",
      color: "--rt-eco",
      ignoreEndScoring: true,
    },
    {
      types: AdvTechTilePos.values(expansion),
      label: "Advanced Tech",
      description: "Advanced Tech Tiles",
      color: "--current-round",
      roundValues: passIncomeProjection(AdvTechTilePos.values(expansion), true),
    },
    {
      types: [Command.FormFederation],
      label: "Federation",
      color: colorCodes.federation.color,
    },
    {
      // This source only ever captures the Lost Fleet Protoplanet mine bonus (+6 VP) - the only VP
      // tagged directly to Command.Build - so it's named for what it actually is rather than the
      // generic "Building" (owner request).
      types: [Command.Build],
      label: "Protoplanets",
      description: "Protoplanet mine bonus (+6 VP)",
      color: "--protoplanet",
    },
    {
      // The only VP a spaceship board action itself costs or grants is exploring (deploying a
      // shuttle onto a spaceship) - 5 VP normally, 7 VP for Bal T'aks (exploration.ts's
      // explorationCost) - tagged Command.Explore regardless of which ship. The spaceship boards'
      // own actions (qic/power/knowledge/credit) pay in QIC/power/ore/knowledge, never VP, except
      // T F Mars/Eclipse's qic action, which is counted under "QIC" above instead.
      types: [Command.Explore],
      label: "Spaceship",
      description: "VP cost paid to explore (deploy) a spaceship",
      color: "--rt-int",
    },
    {
      // Direct artifact VP is tagged Twilight. Federation artifact rescores carry the legacy
      // qic2 tag instead; victoryPointDetails maps those to Twilight using their recorded move.
      types: [Spaceship.Twilight],
      label: "Artifacts",
      description: "VP granted by Artifact tokens",
      color: "--lost",
    },
    {
      types: ["chart-final1"],
      label: finalTileName(0),
      description: "Final Scoring A",
      color: "--rt-sci",
      aggregate: finalScoring,
      roundValues: finalScoringProjection(0),
    },
    {
      types: ["chart-final2"],
      label: finalTileName(1),
      description: "Final Scoring B",
      color: "--dig",
      aggregate: finalScoring,
      roundValues: finalScoringProjection(1),
    },
    {
      types: ["chart-spend"],
      label: "Resources",
      description: "Points for the remaining resources converted to credits",
      color: "--res-credit",
      roundValues: (e: Engine, pl: Player) =>
        new Map([[finalScoringRound, simulateIncome(pl, (clone) => clone.data.finalResourceHandling(), e.version)]]),
    },
  ];
  // The Gleens VP source only ever scores for a Gleens player, so drop its (always-empty) column
  // unless Gleens is actually in the game (owner request). Statistics mode passes every faction, so
  // it stays there.
  return sources.filter(
    (s) =>
      (s.label !== "Gleens" || factions.includes(Faction.Gleens)) &&
      (s.label !== "Economy" || hasExpansion(expansion, Expansion.LostFleet))
  );
};

function advancedTechTileTypes(e: Engine, tile: AdvTechTile): AdvTechTilePos[] {
  return Object.entries(e.tiles.techs)
    .filter((entry) => entry[1].tile == tile)
    .map((entry) => entry[0] as AdvTechTilePos);
}

export const advancedTechTileSource = (data: Engine, tile: AdvTechTile, color: string): VictoryPointSource => ({
  types: advancedTechTileTypes(data, tile),
  label: advancedTechTileData[tile].name,
  color: advancedTechTileData[tile].color,
  roundValues: passIncomeProjection(advancedTechTileTypes(data, tile), true),
});

export const boosterSource = (data: Engine, booster: Booster): VictoryPointSource => ({
  types: [booster],
  label: boosterData[booster].name,
  color: boosterData[booster].color,
  roundValues: passIncomeProjection([booster], false),
});

export function groupSources(sources: VictoryPointSource[]): VictoryPointSource[] {
  const res: VictoryPointSource[] = [];

  const groupTypes = new Map<string, VictoryPointSource>();

  for (const source of sources) {
    const aggregate = source.aggregate;
    if (aggregate != null) {
      let group = groupTypes.get(aggregate.label);
      if (group == null) {
        group = {
          types: [],
          label: aggregate.label,
          description: aggregate.description,
          color: aggregate.color,
          roundValues: () => new Map<number, number>(),
          initialValue: () => 0,
        };
        groupTypes.set(aggregate.label, group);
        res.push(group);
      }
      group.types.push(...source.types);
      if (source.roundValues != null) {
        const last = group.roundValues;
        group.roundValues = (e, p) => {
          const map = source.roundValues(e, p);
          last(e, p).forEach((value, key) => {
            map.set(key, value);
          });
          return map;
        };
      }
      if (source.initialValue != null) {
        const last = group.initialValue;
        group.initialValue = (p) => last(p) + source.initialValue(p);
      }
    } else {
      res.push(source);
    }
  }

  return res;
}

export function victoryPointDetails(
  data: Engine,
  player: PlayerEnum,
  sources: VictoryPointSource[],
  includeRounds: IncludeRounds
): DatasetFactory[] {
  const pl = data.player(player);
  if (!pl.faction) {
    return [];
  }
  const wantPlayer = player;
  // The engine tags ALL federation rescores qic2, including artifact-triggered rewards.
  // Read the linked command rather than changing the saved log, so existing games are corrected
  // too. Logs without an available move retain their original attribution (and their VP).
  const artifactRescores = new Set<number>();
  data.advancedLog.forEach((entry, index) => {
    if (entry.player !== player || !entry.changes?.[BoardAction.Qic2]?.[Resource.VictoryPoint]) return;
    const move = entry.move == null ? null : data.moveHistory[entry.move];
    if (
      move &&
      parseCommands(move).some(
        (cmd) => cmd.command === Command.ChooseArtifactToken && cmd.args[0] === ArtifactToken.Federation
      )
    ) {
      artifactRescores.add(index);
    }
  });

  return sources.map((s) => {
    const type = s.types;
    const values = Object.values(type) as VictoryPointType[];

    const initialValue = s.initialValue != null ? s.initialValue(pl) : 0;

    const extractChange = extractChanges(wantPlayer, (player, source, resource, round, change, logIndex) => {
      if (s.ignoreEndScoring && round == finalScoringRound) {
        return 0;
      }
      const attributedSource =
        source === BoardAction.Qic2 && artifactRescores.has(logIndex) ? Spaceship.Twilight : source;
      return resource == Resource.VictoryPoint && values.includes(attributedSource) ? change : 0;
    });

    const extractLog = s.types.includes(Command.UpgradeResearch) ? countResearch(pl) : () => 0;

    return {
      backgroundColor: s.color,
      label: s.label,
      description: s.description,
      fill: "-1",
      getDataPoints: () =>
        getDataPoints(
          data,
          initialValue,
          extractChange,
          extractLog,
          s.roundValues == null ? null : s.roundValues(data, pl),
          includeRounds
        ),
      weight: 1,
    };
  });
}
