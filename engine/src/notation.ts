import {
  AdvTechTile,
  ArtifactToken,
  BoardAction,
  Booster,
  Federation,
  Spaceship,
  SpaceshipFederation,
  SpaceshipTechTile,
  TechTile,
  TinkeringTile,
} from "./enums";
import type { SpaceshipActionType } from "./spaceships";

export const BOARD_ACTION_SHORT_LABELS: Record<BoardAction, string> = {
  [BoardAction.Power1]: "7pw>3k",
  [BoardAction.Power2]: "5pw>2step",
  [BoardAction.Power3]: "4pw>2o",
  [BoardAction.Power4]: "4pw>7c",
  [BoardAction.Power5]: "4pw>2k",
  [BoardAction.Power6]: "3pw>1step",
  [BoardAction.Power7]: "3pw>2t",
  [BoardAction.Qic1]: "4q>tech",
  [BoardAction.Qic2]: "3q>fed",
  [BoardAction.Qic3]: "2q>3vp+pt",
};

export const BOOSTER_SHORT_LABELS: Record<Booster, string> = {
  [Booster.Booster1]: "1k/1o",
  [Booster.Booster2]: "1o/2t",
  [Booster.Booster3]: "1q/2c",
  [Booster.Booster4]: "2c/step",
  [Booster.Booster5]: "2pw/+3rng",
  [Booster.Booster6]: "1o/m→1vp",
  [Booster.Booster7]: "1o/ts→2vp",
  [Booster.Booster8]: "1k/rl→3vp",
  [Booster.Booster9]: "4pw/PI·ac→4vp",
  [Booster.Booster10]: "4c/gaia→1vp",
  [Booster.LostFleetFormer]: "1o/gf→3vp",
  [Booster.LostFleetPlanet]: "1o/pt→1vp",
  [Booster.LostFleetDeep]: "3c/ds→2vp",
  [Booster.LostFleetInstant]: "2pw/=>gaia",
};

export const TECH_TILE_SHORT_LABELS: Record<TechTile | AdvTechTile | SpaceshipTechTile, string> = {
  [TechTile.Tech1]: "o,q",
  [TechTile.Tech2]: "pt>k",
  [TechTile.Tech3]: "4pw-bldg",
  [TechTile.Tech4]: "7vp",
  [TechTile.Tech5]: "+o,pw",
  [TechTile.Tech6]: "+k,c",
  [TechTile.Tech7]: "mg»3vp",
  [TechTile.Tech8]: "+4c",
  [TechTile.Tech9]: "=>4pw",
  [AdvTechTile.AdvTech1]: "fed|3vp",
  [AdvTechTile.AdvTech2]: "a»2vp",
  [AdvTechTile.AdvTech3]: "=>q,5c",
  [AdvTechTile.AdvTech4]: "m>2vp",
  [AdvTechTile.AdvTech5]: "lab|3vp",
  [AdvTechTile.AdvTech6]: "s>o",
  [AdvTechTile.AdvTech7]: "pt|vp",
  [AdvTechTile.AdvTech8]: "g>2vp",
  [AdvTechTile.AdvTech9]: "ts>4vp",
  [AdvTechTile.AdvTech10]: "s>2vp",
  [AdvTechTile.AdvTech11]: "=>3o",
  [AdvTechTile.AdvTech12]: "fed>5vp",
  [AdvTechTile.AdvTech13]: "=>3k",
  [AdvTechTile.AdvTech14]: "m»3vp",
  [AdvTechTile.AdvTech15]: "ts»3vp",
  [AdvTechTile.AsteroidPass]: "ast|2vp",
  [AdvTechTile.Big]: "PA>6vp",
  [AdvTechTile.Deep]: "ds>4vp",
  [AdvTechTile.DeepPass]: "ds|2vp",
  [AdvTechTile.QAction]: "shipq»4vp",
  [AdvTechTile.Terra]: "step»2vp",
  [SpaceshipTechTile.Range]: "+1rng",
  [SpaceshipTechTile.Terraform]: "2step+m",
  [SpaceshipTechTile.Resource]: "o,3k",
};

export const FEDERATION_SHORT_LABELS: Record<Federation | SpaceshipFederation, string> = {
  [Federation.Fed1]: "12vp",
  [Federation.Fed2]: "8vp,q",
  [Federation.Fed3]: "8vp,2t",
  [Federation.Fed4]: "7vp,2o",
  [Federation.Fed5]: "7vp,6c",
  [Federation.Fed6]: "6vp,2k",
  [Federation.Gleens]: "o,k,2c",
  [SpaceshipFederation.Credit]: "8vp,8c",
  [SpaceshipFederation.Knowledge]: "4vp,4k",
  [SpaceshipFederation.OreQic]: "4vp,2o,q",
  [SpaceshipFederation.PowerTokens]: "7vp,2ta3",
  [SpaceshipFederation.Range]: "∞rng m",
  [SpaceshipFederation.Tech]: "tech",
  [SpaceshipFederation.Terraform]: "3step m",
  [SpaceshipFederation.Vp]: "12vp",
};

export const ARTIFACT_SHORT_LABELS: Record<ArtifactToken, string> = {
  [ArtifactToken.KnowledgeOre]: "+k,o",
  [ArtifactToken.Credit]: "3c,3o",
  [ArtifactToken.KnowledgeQic]: "3k,q",
  [ArtifactToken.CreditLarge]: "5c,2o",
  [ArtifactToken.Power]: "+2ta3",
  [ArtifactToken.Asteroid]: "7vp·ast",
  [ArtifactToken.Protoplanet]: "7vp·proto",
  [ArtifactToken.ResearchLevel]: "3vp/sci",
  [ArtifactToken.ResearchTracks]: "3vp/tr≥3",
  [ArtifactToken.Federation]: ">fed",
  [ArtifactToken.GaiaProject]: "3vp/gaia",
  [ArtifactToken.PlanetTypes]: "3+pt vp",
  [ArtifactToken.DeepSpace]: "3vp/ds",
};

export const TINKERING_SHORT_LABELS: Record<TinkeringTile, string> = {
  [TinkeringTile.Step1]: "=>1step",
  [TinkeringTile.Power4]: "=>4pw",
  [TinkeringTile.Qic1]: "=>1q",
  [TinkeringTile.Step3]: "=>3step",
  [TinkeringTile.Knowledge3]: "=>3k",
  [TinkeringTile.Qic2]: "=>2q",
};

export const SPACESHIP_SHORT_NAMES: Record<Spaceship, string> = {
  [Spaceship.Twilight]: "Twilight",
  [Spaceship.Rebellion]: "Rebellion",
  [Spaceship.TFMars]: "TFM",
  [Spaceship.Eclipse]: "Eclipse",
};

export const SPACESHIP_ACTION_SHORT_LABELS: Record<Spaceship, Partial<Record<SpaceshipActionType, string>>> = {
  [Spaceship.Twilight]: {
    qic: "Twilight (3q>fed)",
    power: "Twilight (3pw,2o>rl)",
    knowledge: "Twilight (1k>+3rng)",
  },
  [Spaceship.Rebellion]: {
    qic: "Rebellion (3q>tech)",
    power: "Rebellion (3pw,1o>ts)",
    knowledge: "Rebellion (2k>2c,q)",
  },
  [Spaceship.TFMars]: {
    qic: "TFM (2q>2vp+tt)",
    power: "TFM (2pw>gaia)",
    credit: "TFM (3c>step+m)",
  },
  [Spaceship.Eclipse]: {
    qic: "Eclipse (2q>2vp+pt)",
    power: "Eclipse (3pw,2k>up)",
    credit: "Eclipse (6c>ast m)",
  },
};

export interface NotationBoardContext {
  tiles?: {
    techs?: Record<string, { tile?: string } | undefined>;
    spaceshipTechs?: Record<string, { tile?: string } | undefined>;
  };
}

const SINGLE_TOKEN_LABELS: Record<string, string> = {
  ...BOARD_ACTION_SHORT_LABELS,
  ...BOOSTER_SHORT_LABELS,
  ...TECH_TILE_SHORT_LABELS,
  ...FEDERATION_SHORT_LABELS,
  ...ARTIFACT_SHORT_LABELS,
  ...TINKERING_SHORT_LABELS,
};

// Sort longest first so e.g. `booster10` and `booster-lostfleet-deep` match before `booster1` / `booster`.
const TOKEN_KEYS_DESC = Object.keys(SINGLE_TOKEN_LABELS).sort((a, b) => b.length - a.length);
const ESCAPED_KEYS = TOKEN_KEYS_DESC.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
// Exclude `gleens` (faction name!) from bare token replacement; it only represents the federation token after `fedtile`.
const BARE_TOKEN_REGEX = new RegExp(
  `(?<![a-zA-Z0-9_-])(${ESCAPED_KEYS.filter((k) => k !== "gleens").join("|")})(?![a-zA-Z0-9_-])`,
  "g"
);

function lookupTechPosLabel(pos: string, ctx?: NotationBoardContext): string | undefined {
  const normalized = pos.startsWith("tech-") ? pos.slice(5) : pos;
  const tile = ctx?.tiles?.techs?.[normalized]?.tile ?? ctx?.tiles?.spaceshipTechs?.[normalized]?.tile;
  if (!tile) return undefined;
  return TECH_TILE_SHORT_LABELS[tile as keyof typeof TECH_TILE_SHORT_LABELS];
}

function formatTechSlot(pos: string, ctx?: NotationBoardContext): string {
  const shipName = SPACESHIP_SHORT_NAMES[pos as Spaceship];
  const displayPos = shipName ?? pos;
  const tileLabel = lookupTechPosLabel(pos, ctx);
  return tileLabel ? `${displayPos} (${tileLabel})` : displayPos;
}

/**
 * Format a Gaia Project move string or AI review label into self-describing compact notation
 * without altering the underlying wire syntax.
 */
export function formatMoveNotation(text: string, ctx?: NotationBoardContext): string {
  if (!text) return "";
  let out = text.replace(/\.\s*endturn(?=\s*(?:\([^)]*\))?$)/i, ".");

  // 1. Spaceship actions: `spaceshipAction eclipse credit` -> `Eclipse (6c>ast m)`
  out = out.replace(
    /\bspaceshipAction\s+(twilight|rebellion|tfmars|eclipse)\s+(qic|power|knowledge|credit)\b/gi,
    (_m, shipRaw: string, typeRaw: string) => {
      const ship = shipRaw.toLowerCase() as Spaceship;
      const type = typeRaw.toLowerCase() as SpaceshipActionType;
      return SPACESHIP_ACTION_SHORT_LABELS[ship]?.[type] ?? `${SPACESHIP_SHORT_NAMES[ship] ?? shipRaw} (${type})`;
    }
  );

  // 2. AI Review tech phrases: `Technology on <pos>` -> `Tech on <pos> (<tile>)`
  out = out.replace(
    /\bTechnology on\s+(adv-[a-z]+|terra|nav|int|gaia|eco|sci|free[123]|rebellion|tfmars|eclipse)\b/gi,
    (_m, posRaw: string) => `Tech on ${formatTechSlot(posRaw.toLowerCase(), ctx)}`
  );

  // 3. Engine tech/cover commands: `tech free3` -> `tech free3 (+k,c)` (when board setup is known)
  if (ctx?.tiles) {
    out = out.replace(
      /\b(tech|cover)\s+(adv-[a-z]+|terra|nav|int|gaia|eco|sci|free[123]|rebellion|tfmars|eclipse)\b/g,
      (_m, cmd: string, pos: string) => `${cmd} ${formatTechSlot(pos, ctx)}`
    );
  }

  // 4. Pass / booster pick: wrap booster shorthand in parens for readability (`pass (1o/2t)`).
  out = out.replace(
    /\b(pass|booster)\s+(booster(?:10|[1-9]|-lostfleet-(?:former|planet|deep|instant)))\b/g,
    (_m, cmd: string, id: string) => `${cmd} (${BOOSTER_SHORT_LABELS[id as Booster] ?? id})`
  );

  // 5. Federation token pick (`fedtile fed1` -> `fedtile (12vp)`, including `fedtile gleens`).
  out = out.replace(
    /\b(fedtile)\s+(fed[1-6]|gleens|ship-fed-[a-z]+)\b/g,
    (_m, cmd: string, id: string) => `${cmd} (${FEDERATION_SHORT_LABELS[id as Federation | SpaceshipFederation] ?? id})`
  );

  // 6. Artifact token commands (`chooseArtifactToken artifact-credit` -> `artifact (3c,3o)`).
  out = out.replace(
    /\b(?:chooseArtifactToken|examineArtifact)\s+(artifact-[a-z]+)\b/g,
    (_m, id: string) => `artifact (${ARTIFACT_SHORT_LABELS[id as ArtifactToken] ?? id})`
  );

  // 7. Tinkering tile command (`chooseTinkeringTile tinkering-step1` -> `tinker (=>1step)`).
  out = out.replace(
    /\bchooseTinkeringTile\s+(tinkering-[a-z0-9]+)\b/g,
    (_m, id: string) => `tinker (${TINKERING_SHORT_LABELS[id as TinkeringTile] ?? id})`
  );

  // 8. Remaining standalone internal IDs (`power1`, `qic2`, `booster2`, `advtech4`, `artifact-*`, etc.).
  out = out.replace(BARE_TOKEN_REGEX, (token) => SINGLE_TOKEN_LABELS[token] ?? token);

  return out;
}

/**
 * Format a change-source identifier shown in the AdvancedLog "Changes" column
 * (e.g. `power1` -> `7pw>3k`, `booster-lostfleet-deep` -> `3c/ds→2vp`, `tech-free3` -> `free3 (+k,c)`).
 */
export function formatLogSource(source: string, ctx?: NotationBoardContext): string {
  if (!source) return "";
  if (SINGLE_TOKEN_LABELS[source]) {
    return SINGLE_TOKEN_LABELS[source];
  }
  if (source.startsWith("tech-") || source.startsWith("adv-")) {
    const slot = source.startsWith("tech-") ? source.slice(5) : source;
    const tileLabel = lookupTechPosLabel(source, ctx);
    return tileLabel ? `${slot} (${tileLabel})` : source;
  }
  if (source in SPACESHIP_SHORT_NAMES) {
    return SPACESHIP_SHORT_NAMES[source as Spaceship];
  }
  return source;
}
