import { difference, uniq } from "lodash";
import seedrandom from "seedrandom";
import {
  defaultPreferenceSplitBudget,
  isValidPreferenceSplitBudget,
  MAX_PREFERENCE_SPLIT_BUDGET,
  MIN_PREFERENCE_SPLIT_BUDGET,
  preferenceSplitBidError,
} from "../algorithms/preference-split-auction";
import { silentAuctionBidError } from "../algorithms/silent-auction";
import { initAutoma } from "../automa";
import { AvailableCommand } from "../available/types";
import Engine, { AuctionVariant } from "../engine";
import { BoardAction, Command, Faction, Phase, Player as PlayerEnum } from "../enums";
import { lostFleetTerraformingBoard, remainingFactions } from "../factions";
import SpaceMap from "../map";
import Player from "../player";
import { applyRandomBoardSetup, applySetupOption, SetupOption, SetupPosition, SetupType } from "../setup";
import assert from "../utils/assert";

export function moveInit(engine: Engine, players: number, seed: string) {
  assert(players >= 1 && players <= 5, "Invalid number of players");
  const solo = players === 1;
  if (solo) initAutoma(engine);

  if (engine.options.auction === AuctionVariant.PreferenceSplit) {
    // Checked at the earliest possible moment (a game that reached its bid phase before anyone
    // noticed would have no legal way forward). The faction count needs no check of its own: the
    // pick round gives exactly one distinct faction per player, which
    // `resolvePreferenceSplitAuction` re-asserts before it resolves anything.
    //
    // `engine.preferenceSplitBudget` cannot be used here - it derives its default from
    // `engine.players`, which this function has not populated yet - so the default is resolved
    // from the `players` argument instead.
    const budget = engine.options.auctionBudget ?? defaultPreferenceSplitBudget(players);
    assert(
      isValidPreferenceSplitBudget(budget),
      `The Preference Split Auction's bid budget must be a whole number between ${MIN_PREFERENCE_SPLIT_BUDGET} and ${MAX_PREFERENCE_SPLIT_BUDGET}, got ${engine.options.auctionBudget}`
    );
  }

  engine.map = new SpaceMap(
    players,
    seed,
    engine.options.map?.mirror ?? false,
    engine.options.layout,
    engine.options.lostFleet,
    engine.options.officialCenterSectors,
    !engine.isVersionOrLater("4.18.3")
  );

  if (engine.options.map?.sectors) {
    engine.map.load(engine.options.map, engine.options.officialCenterSectors);
  }
  engine.options.map = engine.map.placement;

  applyRandomBoardSetup(engine, seed, solo ? 2 : players);
  if (solo) engine.automa.boosters = Object.keys(engine.tiles.boosters) as any;

  if (engine.options.lostFleet) {
    // §B5 (rulebook p.8): the Moweyds/Tinkeroids Terraforming board's randomized 7-color row is
    // placed once at setup. Compute it here (the only code path guaranteed to still have the real
    // seed) and persist it on the engine — `SpaceMap.toJSON()` drops the seed, so recomputing the
    // row later from `map.seed` is nondeterministic across fromData round trips (§J3; finding LF-1).
    engine.lostFleetTerraformingRow = lostFleetTerraformingBoard(seed);
  }

  engine.players = [];
  engine.setup = [];

  for (let i = 0; i < (solo ? 2 : players); i++) {
    const player = new Player(engine.expansions, i);
    player.isAutoma = solo && i === 1;
    if (player.isAutoma) player.name = "Automa";
    engine.addPlayer(player);
  }

  engine.boardActionTypes.forEach((pos: BoardAction) => {
    engine.boardActions[pos] = null;
  });

  if (engine.options.randomFactions && !randomFactionsAfterBans(engine)) {
    drawRandomFactions(engine, engine.map.rng);
  }
}

export function randomFactionsAfterBans(engine: Engine): boolean {
  return !!(
    engine.options.randomFactions &&
    engine.isVersionOrLater("4.14.3") &&
    (engine.options.banPhase ?? engine.options.auction === AuctionVariant.Silent)
  );
}

export function drawRandomFactions(engine: Engine, rng?: () => number) {
  // The map's RNG is not persisted. After bans, derive a separate deterministic stream
  // from the recorded init move so loading a saved game cannot change the draw.
  const random = rng ?? seedrandom(`${engine.moveHistory[0]}:random-factions`);
  const factions: Faction[] = [];
  for (const _ of engine.players) {
    const possible = difference(remainingFactions(factions, engine.expansions), engine.bannedFactions);
    assert(possible.length > 0, "Not enough unbanned faction colours for all players");
    factions.push(possible[Math.floor(possible.length * random())]);
  }
  engine.randomFactions = factions;
}

/** Old games drew before bans, so banning a drawn faction could leave the last seat without a pick. */
export function repairBannedRandomFactions(engine: Engine): boolean {
  if (
    engine.phase !== Phase.SetupFaction ||
    engine.isVersionOrLater("4.14.3") ||
    !engine.options.randomFactions ||
    !engine.randomFactions ||
    ![AuctionVariant.Silent, AuctionVariant.PreferenceSplit].includes(engine.options.auction)
  ) {
    return false;
  }

  const banned = engine.randomFactions.filter((faction) => engine.bannedFactions.includes(faction));
  if (!banned.length || banned.some((faction) => engine.setup.includes(faction))) {
    return false;
  }

  const retained = engine.randomFactions.filter((faction) => !banned.includes(faction));
  const random = seedrandom(`${engine.moveHistory[0]}:replace-banned-random-factions`);
  const replacements = banned.map(() => {
    const possible = difference(remainingFactions(retained, engine.expansions), engine.bannedFactions);
    assert(possible.length > 0, "Not enough unbanned faction colours for all players");
    const faction = possible[Math.floor(possible.length * random())];
    retained.push(faction);
    return faction;
  });
  engine.randomFactions = engine.randomFactions.map((faction) =>
    banned.includes(faction) ? replacements[banned.indexOf(faction)] : faction
  );
  // Saved states may still contain the empty command list generated by the old pool.
  engine.availableCommands = undefined;
  return true;
}

export function moveSetup(
  engine: Engine,
  command: AvailableCommand<Command.Setup>,
  player: PlayerEnum,
  type: SetupType,
  position: SetupPosition,
  _to: "to",
  option: SetupOption
) {
  applySetupOption(engine, type, position, option);
}

export function moveRotateSectors(
  engine: Engine,
  command: AvailableCommand<Command.RotateSectors>,
  player: PlayerEnum,
  ...params: string[]
) {
  assert(params.length % 2 === 0, "The rotate command needs an even number of parameters");

  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < params.length; i += 2) {
    pairs.push([params[i], params[i + 1]]);
  }

  assert(uniq(pairs.map((pair) => pair[0])).length === params.length / 2, "Duplicate rotations are not allowed");

  for (const pair of pairs) {
    engine.map.rotateSector(pair[0], +pair[1]);
  }
  engine.map.recalibrate();
  assert(engine.map.isValid(), "Map is invalid with two planets for the same type being near each other");
}

export function moveChooseFaction(
  engine: Engine,
  command: AvailableCommand<Command.ChooseFaction>,
  player: PlayerEnum,
  faction: Faction
) {
  assert(command.data.includes(faction), `${faction} is not in the available factions`);
  engine.setup.push(faction as Faction);
  if (engine.options.auction !== AuctionVariant.ChooseBid) {
    executeBid(engine, player, faction, 0);
  }
}

export function moveBid(
  engine: Engine,
  command: AvailableCommand<Command.Bid>,
  player: PlayerEnum,
  faction: string,
  bid: number
) {
  if (!engine.replay) {
    const bidsAC = command.data.bids;
    const bidAC = bidsAC.find((b) => b.faction === faction);
    assert(bidAC, `${faction} is not in the available factions`);
    assert(bidAC.bid.includes(+bid), "You have to bid the right amount");
  }
  executeBid(engine, player, faction, bid);
}

function executeBid(engine: Engine, player: PlayerEnum, faction: string, bid: number) {
  const previous = engine.players.find((s) => s.faction === faction);
  // remove faction from previous owner
  if (previous) {
    previous.faction = undefined;
  }

  engine.players[player].faction = faction as Faction;
  engine.players[player].data.bid = +bid;
}

/** One auditable, replayable handicap decision for every assigned faction. */
export function moveSetHandicap(
  engine: Engine,
  command: AvailableCommand<Command.SetHandicap>,
  player: PlayerEnum,
  ...params: string[]
) {
  assert(params.length === engine.setup.length * 2, "Provide one handicap for every assigned faction");
  const bids = new Map<string, number>();
  for (let i = 0; i < params.length; i += 2) {
    const faction = params[i];
    const value = params[i + 1];
    assert(engine.setup.includes(faction as Faction) && !bids.has(faction), "Unknown or duplicate handicap faction");
    assert(/^\d+$/.test(value) && Number(value) <= 100, "Handicaps must be whole VP from 0 to 100");
    bids.set(faction, Number(value));
  }
  for (const pl of engine.players) {
    assert(bids.has(pl.faction), "Missing handicap for assigned faction");
    pl.data.bid = bids.get(pl.faction);
  }
  (engine as any).messages = [
    ...((engine as any).messages ?? []),
    "AI handicaps: " + engine.setup.map((f) => `${f} ${bids.get(f)} VP`).join(", "),
  ];
}

export function moveBanFaction(
  engine: Engine,
  command: AvailableCommand<Command.BanFaction>,
  player: PlayerEnum,
  faction: Faction
) {
  assert(command.data.includes(faction), `${faction} is not available to ban`);
  engine.bannedFactions.push(faction);
}

/**
 * A Silent Auction bid submission: one player privately entering their entire max-VP-bid vector
 * (one amount per faction up for auction) in a single move, e.g.
 * "p1 silentBid itars 15 taklons 10 xenos 0".
 *
 * Validated through the shared `silentAuctionBidError` rather than only against `command.data`,
 * for the same reason `movePreferenceBid` is: in hosted play these moves are appended by the
 * server (from `auction_sealed_bids`) rather than composed by a client on turn, and the
 * available-command check is skipped on replay - so this is the one check a hand-edited or
 * server-built move log still has to pass.
 */
export function moveSilentBid(
  engine: Engine,
  command: AvailableCommand<Command.SilentBid>,
  player: PlayerEnum,
  ...params: string[]
) {
  assert(params.length % 2 === 0, "The silentBid command needs an even number of parameters");

  const entries: { faction: string; points: number }[] = [];
  for (let i = 0; i < params.length; i += 2) {
    assert(/^\d+$/.test(params[i + 1]), `"${params[i + 1]}" is not a whole, non-negative bid`);
    entries.push({ faction: params[i], points: +params[i + 1] });
  }

  assert(
    uniq(entries.map((entry) => entry.faction)).length === entries.length,
    "Duplicate factions are not allowed in a silent bid"
  );
  const error = silentAuctionBidError(entries, engine.setup);
  assert(error === null, error);

  const bids = entries.map((entry) => ({ player, faction: entry.faction as Faction, max: entry.points }));
  const existing = engine.silentAuctionBids.findIndex((bid) => bid.player === player);
  if (existing < 0) engine.silentAuctionBids.push(...bids);
  else engine.silentAuctionBids.splice(existing, bids.length, ...bids);
}

/**
 * A Preference Split Auction submission: one player's entire budget split, entered secretly and
 * recorded in a single move, e.g. "p1 preferenceBid itars 20 taklons 12 xenos 6 gleens 2".
 *
 * Validated here rather than only against `command.data` because these numbers decide both who
 * gets which faction and what everybody pays: the four amounts must be whole, non-negative, cover
 * every faction up for auction exactly once, and add up to exactly the game's budget. The same
 * check runs on replay (unlike the available-command check, which `engine.replay` skips) via
 * `preferenceSplitBidError`, so a hand-edited move log cannot smuggle in an illegal split.
 */
export function movePreferenceBid(
  engine: Engine,
  command: AvailableCommand<Command.PreferenceBid>,
  player: PlayerEnum,
  ...params: string[]
) {
  assert(params.length % 2 === 0, "The preferenceBid command needs an even number of parameters");

  const entries: { faction: string; points: number }[] = [];
  for (let i = 0; i < params.length; i += 2) {
    assert(/^\d+$/.test(params[i + 1]), `"${params[i + 1]}" is not a whole, non-negative number of bid points`);
    entries.push({ faction: params[i], points: +params[i + 1] });
  }

  const error = preferenceSplitBidError(entries, engine.setup, engine.preferenceSplitBudget);
  assert(error === null, error);

  const bids = entries.map((entry) => ({ player, faction: entry.faction as Faction, points: entry.points }));
  const existing = engine.preferenceSplitBids.findIndex((bid) => bid.player === player);
  if (existing < 0) engine.preferenceSplitBids.push(...bids);
  else engine.preferenceSplitBids.splice(existing, bids.length, ...bids);
}
