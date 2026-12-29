import Engine, { BoardAction, Command, Faction, GaiaHex, Player, ResearchField } from "@gaia-project/engine";
import type { AnyTechTilePos } from "@gaia-project/engine/src/enums";
import { ArtifactToken, Spaceship } from "@gaia-project/engine/src/enums";
import type { PremoveCommand } from "@gaia-project/engine/src/premove-types";
import { CubeCoordinates } from "hexagrid";
import Vue, { markRaw } from "vue";
import Vuex from "vuex";
import type { ButtonData, GameContext, HexSelection, HighlightHex, SpecialActionIncome } from "./data";
import type { FastConversionEvent, MapMode } from "./data/actions";
import type { FastConversionTooltips } from "./logic/buttons/types";
import { ExecuteBack } from "./logic/buttons/types";
import type { SealedBidEntry, SealedBidStatus } from "./logic/hosted-types";
import type { PresenceState } from "./logic/presence";
import type { CommandObject, MovesSlice } from "./logic/recent";
import {
  boardActionMoves,
  commandArgsByFaction,
  factionsByCommandArg,
  hexMovesByHex,
  movesToHexes,
  opponentMovesSinceLastTurn,
  parseCommands,
  parseMoves,
  recentMoves,
  researchClasses,
  roundMoves,
  spaceshipActionMoves,
} from "./logic/recent";
import type { PlatformUndoState } from "./platform-undo";
import { EMPTY_PLATFORM_UNDO, isPlatformUndoActive, mergePlatformUndo } from "./platform-undo";

Vue.use(Vuex);

type Preference =
  | "sound"
  | "colorBlind"
  | "noFactionFill"
  | "flatBuildings"
  | "illustratedPlanets"
  | "highlightRecentActions"
  | "logPlacement"
  | "hideLog"
  | "extendedLog"
  | "warnings"
  | "autoClick"
  | "uiMode"
  | "autoChargePower"
  | "autoChargeMaxPassedRoundLeech";

const ILLUSTRATED_PLANETS_STORAGE_KEY = "gaia-illustrated-planets";
const HIDE_LOG_STORAGE_KEY = "gaia-hide-log";
const AUTO_CHARGE_POWER_STORAGE_KEY = "autoChargePower";
const AUTO_CHARGE_MAX_PASSED_ROUND_LEECH_STORAGE_KEY = "autoChargeMaxPassedRoundLeech";

function storedBooleanPreference(key: string): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(key) === "true";
  } catch (_) {
    return false;
  }
}

export enum UiMode {
  graphical = "graphical",
  table = "table",
  compactTable = "compactTable",
}

export enum LoadFromJsonType {
  load = "load",
  strictReplay = "strictReplay",
  permissiveReplay = "permissiveReplay",
}

export type LoadFromJson = {
  engineData: Engine;
  type: LoadFromJsonType;
  stopMove?: string;
};

export type AiHint = {
  key: string;
  model?: string;
  data: { mode: "silent" | "preference-split"; unit?: string; budget?: number; bids: Record<string, number> };
};

export type State = {
  aiHint: AiHint | null;
  data: Engine;
  context: GameContext;
  preferences: {
    [key in Preference]: boolean | string;
  };
  supporterSeats?: boolean[];
  supporterBadge?: { url: string; label: string } | null;
  player: { index?: number; auth?: string } | null;
  /** Tutorials mark this move with the normal gold markers. Null keeps the hosted opponent recap;
   * an empty string marks nothing in a chapter's initial teaching position. */
  highlightedMove: string | null;
  hosted: boolean;
  playerSettings: Record<string, unknown> | null;
  pendingPlan: PremoveCommand | null;
  planError: string | null;
  /** Hosted mode only: untimed solo undo or a time-limited async multiplayer handoff.
   * Game.vue's `takeBackOffered` decides where it is shown. */
  undoAvailable: boolean;
  undoState: PlatformUndoState;
  undoClockNow: number;
  undoRequested: boolean;
  /** Hosted mode only - seat -> user id, for matching a seat to its presence entry below. Never
   * populated in self-contained hot-seat play (no accounts/seats to map). */
  seatUsers: Record<number, string | null>;
  /** Hosted mode only - seat -> players.last_active_at, the "seen recently" presence fallback
   * (presence.ts's presenceStatus) for a seat with no live Realtime Presence entry. */
  seatLastActive: Record<number, string | null>;
  /** Hosted mode only (presence.ts) - the shared cross-page roster, keyed by user id. */
  presence: PresenceState;
  /** True while showing an offline copy of an online game: play is
   * limited to the seats this account holds, so the board explains itself when it is someone
   * else's turn instead of simply offering nothing. False for ordinary pass-and-play. */
  offlineMirror: boolean;
  /** True while a local Analysis mode sandbox has taken the board over
   * (docs/lost-fleet/ANALYSIS_MODE_PLAN.md). Set/cleared by Game.vue's enterAnalysisMode/
   * exitAnalysisMode. Exists as store state (not just a Game.vue field) because SealedBidPanel.ts's
   * `mySeats` needs it too - during setup pass-and-play (§2.6/decision #7) the analysis player must
   * be able to submit every seat's auction bid locally, not just their own locked seat's. */
  analysisMode: boolean;
  /**
   * The simultaneous-bid auctions (`AuctionVariant.PreferenceSplit` and `AuctionVariant.Silent`) -
   * hosted mode only, same injection contract as the backends above. Non-null means bids are
   * collected server-side, where a player can only ever read their own until every seat has
   * submitted (migrations 20260805120000 / 20260812130000). Null means offline/hot-seat play, where
   * the bid form submits an ordinary move for whichever seat is on turn and secrecy is
   * pass-the-device.
   */
  sealedBidBackend: SealedBidBackend | null;
  /** Submission progress pushed by the host while the bid phase is open. Progress only - it never
   * carries anybody's points, so there is nothing here to leak into the UI early. */
  sealedBidStatus: SealedBidStatus | null;
};

export type SealedBidBackend = {
  /** Submits this seat's whole submission. Rejects (server-side) unless it is legal for the game's
   * auction variant - a split totalling the budget, or bids within the Silent Auction's ceiling. */
  submit: (seat: number, bids: SealedBidEntry[]) => Promise<void>;
  /** Re-reads submission progress; also what closes the auction once the last seat is in. */
  refresh: () => Promise<void>;
};

function indexCommands(commands, command: Command) {
  const map = new Map<Faction, CommandObject[]>();
  for (const c of commands as CommandObject[]) {
    if (c.command === command) {
      if (!map.has(c.faction)) {
        map.set(c.faction, []);
      }
      map.get(c.faction).push(c);
    }
  }

  return map;
}

const gaiaViewer = {
  // A factory (not a shared object literal) so every `new Vuex.Store(gaiaViewer)` gets its own
  // independent state. This matters because the app can hold more than one live store at once - the
  // faction pick/ban window mounts a self-contained preview board on its own store while the game
  // store is still active - and a shared state object would let the preview clobber the live game's
  // `state.data` (and cross-contaminate tests, per HostedBar.spec's note).
  state(): State {
    return {
      data: new Engine(),
      context: {
        highlighted: {
          sectors: [],
          hexes: null,
          researchTiles: new Set(),
          techs: new Set(),
          boosters: new Set(),
          boardActions: new Set(),
          specialActions: new Set(),
        },
        rotation: new Map(),
        activeButton: null,
        hasCommandChain: false,
        autoClick: [],
        mapModes: [],
        fastConversionTooltips: {} as FastConversionTooltips,
      },
      preferences: {
        sound: true,
        colorBlind: !!process.env.VUE_APP_colorBlind,
        noFactionFill: !!process.env.VUE_APP_noFactionFill,
        flatBuildings: !!process.env.VUE_APP_flatBuildings,
        illustratedPlanets: storedBooleanPreference(ILLUSTRATED_PLANETS_STORAGE_KEY),
        hideLog: storedBooleanPreference(HIDE_LOG_STORAGE_KEY),
        highlightRecentActions: !!process.env.VUE_APP_highlightRecentActions,
        autoClick: process.env.VUE_APP_autoClick ?? "smart",
        logPlacement: process.env.VUE_APP_logPlacement ?? "bottom",
        extendedLog: !!process.env.VUE_APP_extendedLog,
        warnings: process.env.VUE_APP_warnings ?? "modalDialog",
        uiMode: process.env.VUE_APP_uiMode ?? "graphical",
        // "Auto leech": a purely local, per-browser convenience - never part of synced/persisted
        // game state (see logic/auto-decide.ts) - so it's the one preference read back from
        // localStorage rather than a fresh env-var default every load, matching what a user expects
        // from a "preference" toggle they set once.
        autoChargePower:
          (typeof localStorage !== "undefined" && localStorage.getItem(AUTO_CHARGE_POWER_STORAGE_KEY)) ||
          process.env.VUE_APP_autoChargePower ||
          "ask",
        autoChargeMaxPassedRoundLeech:
          (typeof localStorage !== "undefined" &&
            localStorage.getItem(AUTO_CHARGE_MAX_PASSED_ROUND_LEECH_STORAGE_KEY)) ||
          process.env.VUE_APP_autoChargeMaxPassedRoundLeech ||
          "0",
      },
      player: null,
      highlightedMove: null,
      avatars: [] as string[],
      supporterSeats: [] as boolean[],
      supporterBadge: null as { url: string; label: string } | null,
      hosted: false,
      playerSettings: null,
      pendingPlan: null,
      planError: null,
      undoAvailable: false,
      undoState: EMPTY_PLATFORM_UNDO,
      undoClockNow: Date.now(),
      undoRequested: false,
      seatUsers: {},
      seatLastActive: {},
      presence: {},
      offlineMirror: false,
      analysisMode: false,
      sealedBidBackend: null,
      sealedBidStatus: null,
      aiHint: null,
    } as State;
  },
  mutations: {
    setAiHint(state: State, hint: AiHint | null) {
      state.aiHint = hint;
    },
    highlightMove(state: State, move: string | null) {
      state.highlightedMove = move;
    },
    receiveData(state: State, data: Engine) {
      // The engine state is large, deeply nested, and replaced wholesale on every
      // update — the viewer treats it as read-only display data and never relies on
      // deep reactivity into it. markRaw skips Vue's deep observation (the expensive
      // defineReactive/Dep walk over the whole game state) while keeping the object
      // mutable; reassigning state.data still triggers re-render via the top-level key.
      state.data = markRaw(data);
      state.context.rotation = new Map();
    },

    highlightSectors(state: State, sectors: CubeCoordinates[]) {
      state.context.highlighted.sectors = sectors;
    },

    highlightHexes(state: State, selection: HexSelection) {
      state.context.highlighted.hexes = selection;
    },

    highlightResearchTiles(state: State, tiles: string[]) {
      state.context.highlighted.researchTiles = new Set(tiles);
    },

    highlightTechs(state: State, techs: Array<AnyTechTilePos | Spaceship>) {
      state.context.highlighted.techs = new Set(techs);
    },

    highlightBoardActions(state: State, actions: BoardAction[]) {
      state.context.highlighted.boardActions = new Set(actions);
    },

    highlightSpecialActions(state: State, actions: SpecialActionIncome[]) {
      state.context.highlighted.specialActions = new Set(actions);
    },

    rotate(state: State, coords: CubeCoordinates) {
      const map = state.data.map;
      const center = map.configuration().centers.find((center) => map.distance(center, coords) <= 2);
      if (!center) return; // Lost Fleet Interspace and Deep Space tiles are not rotatable sectors.
      const key = CubeCoordinates.toString(center);
      state.context.rotation.set(key, (state.context.rotation.get(key) || 0) + 1);
      state.context.rotation = new Map(state.context.rotation.entries());
    },

    clearContext(state: State) {
      state.context.highlighted.sectors = [];
      state.context.highlighted.hexes = null;
      state.context.highlighted.researchTiles = new Set();
      state.context.highlighted.techs = new Set();
      state.context.highlighted.boardActions = new Set();
      state.context.highlighted.specialActions = new Set();
      state.context.activeButton = null;
      state.context.fastConversionTooltips = {};
      state.context.mapModes = [];
    },

    activeButton(state: State, button: ButtonData | null) {
      state.context.activeButton = button;
    },

    setCommandChain(state: State, hasChain: boolean) {
      state.context.hasCommandChain = hasChain;
    },

    setAutoClick(state: State, autoClick: boolean[][]) {
      state.context.autoClick = autoClick;
    },

    fastConversionTooltips(state: State, tooltips: FastConversionTooltips) {
      state.context.fastConversionTooltips = tooltips;
    },

    toggleMapMode(state: State, mapMode: MapMode) {
      const modes = state.context.mapModes;
      const old =
        mapMode.type === "planetType"
          ? modes.find((m) => m.type == "planetType" && m.planet == mapMode.planet)
          : modes.find((m) => m.planet == null);

      if (old) {
        modes.splice(modes.indexOf(old), 1);
        if (JSON.stringify(old) !== JSON.stringify(mapMode)) {
          modes.push(mapMode);
        }
      } else {
        modes.push(mapMode);
      }
    },

    preferences(state: State, preferences: Partial<{ [key in Preference]: boolean | string }>) {
      state.preferences = {
        ...state.preferences,
        ...preferences,
      };
      for (const [name, key] of [
        ["illustratedPlanets", ILLUSTRATED_PLANETS_STORAGE_KEY],
        ["hideLog", HIDE_LOG_STORAGE_KEY],
      ] as const) {
        if (name in preferences && typeof window !== "undefined") {
          try {
            window.localStorage.setItem(key, String(preferences[name] === true));
          } catch (_) {
            // Hosted iframes may deny storage; BGS still persists these preferences via the protocol.
          }
        }
      }
      if ("autoChargePower" in preferences && typeof localStorage !== "undefined") {
        localStorage.setItem(AUTO_CHARGE_POWER_STORAGE_KEY, String(preferences.autoChargePower));
      }
      if ("autoChargeMaxPassedRoundLeech" in preferences && typeof localStorage !== "undefined") {
        localStorage.setItem(
          AUTO_CHARGE_MAX_PASSED_ROUND_LEECH_STORAGE_KEY,
          String(preferences.autoChargeMaxPassedRoundLeech)
        );
      }
    },

    playerSettings(state: State, data: Record<string, unknown> | null) {
      state.playerSettings = data;
    },

    player(state: State, data: { index?: number }) {
      state.player = data;
    },

    supporterSeats(state, data: boolean[]) {
      state.supporterSeats = data;
    },
    supporterBadge(state, data: { url: string; label: string } | null) {
      state.supporterBadge = data;
    },
    avatars(state, data) {
      state.avatars = data;
    },

    hosted(state: State, value: boolean) {
      state.hosted = value;
    },
    submittingPlan(state: State, command: PremoveCommand) {
      state.pendingPlan = command;
      state.planError = null;
    },
    planSaved(state: State) {
      state.pendingPlan = null;
      state.planError = null;
    },
    planError(state: State, message: string) {
      state.pendingPlan = null;
      state.planError = message;
    },
    undoAvailable(state: State, available: boolean) {
      state.undoState = mergePlatformUndo(state.undoState, available);
      state.undoAvailable = available;
      if (!available) state.undoRequested = false;
    },
    platformUndo(state: State, update: { available: boolean; expiresAt?: number | null }) {
      const previous = state.undoState;
      state.undoState = mergePlatformUndo(previous, update.available, update.expiresAt);
      state.undoAvailable = update.available;
      // Deadline refreshes are not acknowledgements: keep an in-flight request locked.
      if (!update.available) state.undoRequested = false;
      state.undoClockNow = Date.now();
    },
    undoClockTick(state: State) {
      state.undoClockNow = Date.now();
      if (!isPlatformUndoActive(state.undoState, state.undoClockNow)) state.undoAvailable = false;
    },
    undoRequested(state: State, requested = true) {
      state.undoRequested = requested;
    },
    seatUsers(state: State, data: Record<number, string | null>) {
      state.seatUsers = data;
    },

    seatLastActive(state: State, data: Record<number, string | null>) {
      state.seatLastActive = data;
    },

    presence(state: State, data: PresenceState) {
      state.presence = data;
    },

    setOfflineMirror(state: State, mirrored: boolean) {
      state.offlineMirror = mirrored;
    },
    setAnalysisMode(state: State, active: boolean) {
      state.analysisMode = active;
    },

    setSealedBidBackend(state: State, backend: SealedBidBackend | null) {
      state.sealedBidBackend = backend;
    },

    sealedBidStatus(state: State, status: SealedBidStatus | null) {
      state.sealedBidStatus = status;
    },
  },
  actions: {
    updatePlayerSetting(_context, _payload: { name: string; value: string }) {},
    updatePlanetArtwork({ commit }, illustrated: boolean) {
      commit("preferences", { illustratedPlanets: illustrated });
    },
    updateHideLog({ commit }, hidden: boolean) {
      commit("preferences", { hideLog: hidden });
    },
    // No body, used for signalling with store.subscribeAction
    hexClick(context: any, hex: GaiaHex, highlight?: HighlightHex) {},
    researchClick(context: any, field: ResearchField) {},
    techClick(context: any, pos: AnyTechTilePos | Spaceship) {},
    fastConversionClick(context: any, event: FastConversionEvent) {},
    specialActionClick(context: any, action: SpecialActionIncome) {},
    boardActionClick(context: any, action: BoardAction) {},
    selectFederation(context: any, location: string) {},
    // API COMMUNICATION
    playerClick(context: any, player: Player) {},
    move(context: any, move: string) {},
    analysisMove(context: any, move: string) {},
    submitPlan(context: any, command: PremoveCommand) {},
    // "Undo my move": asks BGS to take back the last SAVED move (games against bots), unlike `undo`
    // below, which only steps back through the turn being composed.
    takeBackMove(context: any) {},
    replayInfo(context: any, info: { start: number; end: number; current: number }) {},
    // ^ up - down v
    externalData(context: any, data: Engine) {
      // A host state/log response completes the request; local compose changes do not.
      context.commit("undoRequested", false);
    },
    replayStart(context: any) {},
    replayTo(context: any, to: number) {},
    replayEnd(context: any, data: Engine) {},
    // WRAPPER / DEBUG COMMUNICATION
    loadFromJSON(context: any, data: LoadFromJson) {},
    back(context: any, arg: ExecuteBack) {},
    undo(context: any) {},
  },
  getters: {
    recentMoves: (state: State): MovesSlice => {
      // don't check for state.preferences.highlightRecentActions, this is also used in advanced log
      const data = state.data;
      const player = state.player?.index ?? data.currentPlayer;
      if (player == undefined) {
        return { index: -1, moves: [], allMoves: parseMoves(data.moveHistory) };
      }
      return recentMoves(player, data.advancedLog, data.moveHistory);
    },
    currentRoundCommands: (state: State): CommandObject[] => {
      if (state.preferences.highlightRecentActions) {
        const data = state.data;
        return roundMoves(data.advancedLog, data.moveHistory).flatMap((m) => parseCommands(m));
      }
      return [];
    },
    recentCommands: (state: State, getters): CommandObject[] => {
      if (state.preferences.highlightRecentActions) {
        return getters.recentMoves.moves.flatMap((m) => m.commands);
      }
      return [];
    },
    recentHexes: (state: State, getters): Set<GaiaHex> => {
      return new Set(movesToHexes(state.data, getters.recentCommands));
    },
    // Everything an opponent did since the viewer's own previous turn, marked in gold on the board it
    // happened on: the hexes it touched, the research token, the power/QIC octagon, the ship-action
    // octagon, their own special action, their exploration shuttle, the artifact they took.
    // Deliberately NOT gated on highlightRecentActions - this is the "what did I miss" marker, not the
    // opt-in own-move trail.
    // Tutorials reuse every gold marker for the learner's last action, including their own pieces.
    recentOpponentCommands: (state: State, getters): CommandObject[] =>
      state.highlightedMove !== null
        ? parseCommands(state.highlightedMove)
        : opponentMovesSinceLastTurn(getters.recentMoves).flatMap((move) => move.commands),
    recentOpponentHexes: (state: State, getters): Map<GaiaHex, CommandObject> =>
      hexMovesByHex(state.data, getters.recentOpponentCommands),
    recentOpponentResearch: (state: State, getters): Map<Faction, Set<ResearchField>> =>
      commandArgsByFaction<ResearchField>(getters.recentOpponentCommands, Command.UpgradeResearch),
    recentOpponentBoardActions: (state: State, getters): Set<BoardAction> =>
      boardActionMoves(getters.recentOpponentCommands),
    recentOpponentShipActions: (state: State, getters): Set<string> =>
      spaceshipActionMoves(getters.recentOpponentCommands),
    // Keyed by the reward spec the move carries ("special 4pw"), which is how PlayerInfo already
    // matches a command to one of a player's own action octagons.
    recentOpponentSpecialActions: (state: State, getters): Map<Faction, Set<string>> =>
      commandArgsByFaction(getters.recentOpponentCommands, Command.Special),
    recentOpponentExplorations: (state: State, getters): Map<Faction, Set<Spaceship>> =>
      commandArgsByFaction<Spaceship>(getters.recentOpponentCommands, Command.Explore),
    recentOpponentArtifacts: (state: State, getters): Map<Faction, Set<ArtifactToken>> =>
      commandArgsByFaction<ArtifactToken>(getters.recentOpponentCommands, Command.ChooseArtifactToken),
    // Tiles are marked in both places they appear - the pool they came from and the board of whoever
    // took one - so these are keyed by tile, with the factions that claimed it.
    recentOpponentTechTiles: (state: State, getters): Map<string, Set<Faction>> =>
      factionsByCommandArg(getters.recentOpponentCommands, [{ command: Command.ChooseTechTile }]),
    recentOpponentFederationTiles: (state: State, getters): Map<string, Set<Faction>> =>
      factionsByCommandArg(getters.recentOpponentCommands, [
        // forming a federation names its token as the move's second argument; every other way of
        // gaining or re-scoring one goes through fedtile
        { command: Command.FormFederation, index: 1 },
        { command: Command.ChooseFederationTile },
      ]),
    recentOpponentBoosters: (state: State, getters): Map<string, Set<Faction>> =>
      factionsByCommandArg(getters.recentOpponentCommands, [
        { command: Command.ChooseRoundBooster },
        { command: Command.Pass },
      ]),
    currentRoundHexes: (state: State, getters): Set<GaiaHex> => {
      return new Set(movesToHexes(state.data, getters.currentRoundCommands));
    },
    researchClasses: (state: State, getters): Map<Faction, Map<ResearchField, "recent" | "current-round">> => {
      return researchClasses(getters.recentCommands, getters.currentRoundCommands);
    },
    recentBuildingCommands: (state: State, getters): Map<Faction, CommandObject[]> =>
      indexCommands(getters.recentCommands, Command.Build),
    currentRoundBuildingCommands: (state: State, getters): Map<Faction, CommandObject[]> =>
      indexCommands(getters.currentRoundCommands, Command.Build),
    recentActions: (state: State, getters): Map<Faction, CommandObject[]> =>
      indexCommands(getters.recentCommands, Command.Special),
    canUndo: (state: State): boolean => state.context.hasCommandChain || !state.data.newTurn,
    autoClick: (state: State): boolean[][] => state.context.autoClick,
    mapModes: (state: State): MapMode[] => state.context.mapModes,
  },
};

function makeStore() {
  const store = new Vuex.Store(gaiaViewer);
  for (const k in process.env) {
    if (k.startsWith("VUE_APP_warning-")) {
      store.state.preferences[k.substring("VUE_APP_".length)] = process.env[k] === "true";
    }
  }
  return store;
}

export default makeStore();

export { gaiaViewer, makeStore };
