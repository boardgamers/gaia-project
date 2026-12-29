import Engine, { AuctionVariant, Event, GaiaHex, Operator } from "@gaia-project/engine";
import {
  ArtifactToken,
  Booster,
  Building,
  Faction,
  Federation,
  FinalTile,
  Phase,
  Planet,
  Spaceship,
  SpaceshipFederation,
  SpaceshipTechTile,
  TechTile,
  TechTilePos,
} from "@gaia-project/engine/src/enums";
import { boosterEvents } from "@gaia-project/engine/src/tiles/boosters";
import { fireEvent, render } from "@testing-library/vue";
import { expect } from "chai";
import Vue from "vue";
import AlternatePlayerInfo from "../../../old-ui/src/components/PlayerInfo.vue";
import { makeStore } from "../store";
import PlayerInfo from "./PlayerInfo.vue";

for (const component of [PlayerInfo, AlternatePlayerInfo]) {
  it("fits Lost Fleet supplies and sector stats in the info panel without adding a row or moving actions", () => {
    const engine = new Engine(["init 2 shuttle-layout", "p1 faction terrans", "p2 faction xenos"], { lostFleet: true });
    engine.players[0].data.gaiaformers = 3;
    for (let i = 0; i < 7; i++) engine.players[0].loadEvent(new Event("=> 1q"), "test");
    const store = makeStore();
    store.commit("receiveData", engine);
    const { container } = render(component, { props: { player: engine.players[0] }, store });
    const groups = container.querySelectorAll(".building-group");
    expect(groups[groups.length - 1].getAttribute("transform")).to.equal("translate(20, 1.2)");
    const supply = container.querySelector(".exploration-supply");
    expect(supply.getAttribute("transform")).to.equal("translate(15.5, 0.65)");
    expect(supply.closest(".board-info")).not.to.equal(null);
    expect(container.querySelector('[data-board-stat="deep-space-sectors"]')).not.to.equal(null);
    expect(supply.querySelector("rect, circle")).to.equal(null);
    expect(supply.querySelectorAll(".shuttle-symbol")).to.have.length(1);
    expect(supply.querySelectorAll(".remaining-count")).to.have.length(1);
    expect(container.querySelector("[data-player-action]").getAttribute("y")).to.equal("17.4");
    expect(container.querySelector(".player-board").getAttribute("viewBox")).to.equal("-0.2 -0.5 38.5 24.7");
  });
  it("shows the Automa faction board and always-visible cards without a human economy", () => {
    const engine = new Engine(["init 1 automa-panel", "p1 faction terrans", "p2 faction taklons"], {
      automaSeed: "test",
    });
    engine.players[1].data.buildings.m = 2;
    engine.players[1].data.buildings.ac1 = 1;
    engine.automa.action = "2";
    engine.automa.support = "3";
    engine.automa.lastActions = ["build m 1x1", "block power1"];
    for (let i = 0; i < 7; i++) engine.players[0].loadEvent(new Event("=> 1q"), "test");
    const store = makeStore();
    store.commit("receiveData", engine);
    const { container } = render(component, { props: { player: engine.players[1] }, store });
    expect(container.querySelector('[aria-label="Automa opponent"]')).not.to.equal(null);
    expect(container.querySelector(".player-header").textContent.trim()).to.equal("Automa");
    expect(container.textContent).to.include("Taklons");
    expect(container.querySelector(".player-board")).not.to.equal(null);
    expect(container.querySelectorAll(".building-group")).to.have.length(5);
    // 8 mines + 4 trading stations + 3 labs + 2 academies + institute, minus the placed pieces.
    expect(container.querySelectorAll(".building-in-group, .old-building-in-group")).to.have.length(15);
    expect(container.querySelector(".power-bowls")).to.equal(null);
    expect(container.querySelector(".building-group .resource")).to.equal(null);
    expect(container.querySelector("[data-player-action]")).to.equal(null);
    expect(container.querySelector("details")).to.equal(null);
    expect(container.querySelector(".player-board .automa-faction-card").getAttribute("aria-label")).to.include(
      "range 3"
    );
    expect(
      container.querySelector(".automa-faction-card .resource.vp, .automa-faction-card .resource .vp")
    ).not.to.equal(null);
    expect(container.textContent).not.to.include("no income or power");
    expect(container.textContent).not.to.include("Ready for this round");
    // Both boards also grow together when the human has enough actions for another row.
    const human = render(component, { props: { player: engine.players[0] }, store });
    expect(container.querySelector(".player-board").getAttribute("viewBox")).to.equal(
      human.container.querySelector(".player-board").getAttribute("viewBox")
    );
    expect(container.textContent).not.to.include("Support card");
    expect(container.textContent).not.to.include("Faction action");
    expect(container.textContent).not.to.include("cards left");
    expect(container.querySelector(".automa-deck").getAttribute("role")).to.equal("button");
    expect(container.querySelector(".automa-last-turn").getAttribute("aria-label")).to.include("3 knowledge");
    expect(container.querySelector(".automa-last-turn").getAttribute("aria-label")).to.include("1x1");
    expect(container.querySelector(".automa-action-card .automa-last-turn")).to.equal(null);
  });
  it("keeps repeatable faction actions available and shows expanded card details", async () => {
    const engine = new Engine(["init 1 automa-details", "p1 faction terrans", "p2 faction itars"], {
      automaSeed: "test",
    });
    engine.round = 1;
    engine.automa.action = "13";
    engine.automa.support = "6";
    engine.tiles.scorings.final[0] = FinalTile.Sector;
    engine.tiles.scorings.final[1] = FinalTile.Sector;
    engine.automa.remaining = 5;
    engine.automa.lastActions = ["block power1", "block power3"];
    const move = engine.moveHistory.length;
    engine.moveHistory.push("itars automa 6,13 [block power1; block power3]");
    engine.advancedLog.push({ player: 1, move, changes: { itars: { vp: 4 } } });
    const store = makeStore();
    store.commit("receiveData", engine);
    const { container, getByRole } = render(component, { props: { player: engine.players[1] }, store });
    const action = () => container.querySelector(".automa-faction-card > .specialAction");
    expect(action().classList.contains("recent")).to.equal(true);
    expect(action().classList.contains("disabled")).to.equal(false);
    expect(container.querySelector(".automa-details")).to.equal(null);
    expect(container.querySelector(".robot-icon")).not.to.equal(null);
    expect(container.querySelector(".automa-action-card .card-number").textContent).to.equal("#13");
    expect(container.querySelector(".automa-pass-symbol")).to.equal(null);
    expect(container.querySelector(".automa-last-vp").textContent.trim()).to.equal("4");
    expect(container.querySelector(".automa-last-turn").getAttribute("aria-label")).to.include("4 VP");
    expect(container.querySelectorAll(".automa-action-card .faction-action-reference .specialAction")).to.have.length(
      1
    );
    expect(container.querySelector(".automa-last-turn").getAttribute("aria-label")).to.include("2 ore");
    expect(container.querySelector(".automa-support-card .card-number").textContent).to.equal("#6");
    expect(container.querySelector('[data-support="range"]').getAttribute("title")).to.include(
      "Range 2 when placing mines"
    );
    expect(container.querySelector('[data-support="numbered"]').getAttribute("title")).to.include(
      "counting from the right"
    );
    for (const symbol of container.querySelectorAll("[data-support]")) {
      expect(symbol.getAttribute("title")).not.to.include("last action");
    }
    expect(
      Array.from(container.querySelectorAll(".support-symbol.active")).map((el) => el.getAttribute("data-support"))
    ).to.deep.equal(["numbered"]);
    expect(container.querySelector('[data-support="numbered"]').textContent.trim()).to.equal("1");
    await fireEvent.click(getByRole("button", { name: "Automa behavior — support card 6. Show details" }));
    expect(container.querySelector(".automa-details").textContent).to.include(
      "previous action card becomes the support card"
    );
    expect(container.querySelector(".automa-details dl").textContent).to.include("Mining range");
    expect(container.querySelector("details")).to.equal(null);
    await fireEvent.click(getByRole("button", { name: "5 cards left in Automa's draw pile — show details" }));
    expect(container.querySelector(".automa-details dl").textContent).to.include("Mining range");
    engine.automa.discard.push("13");
    engine.automa.action = "5";
    engine.automa.remaining = 3;
    store.commit("receiveData", Engine.fromData(JSON.parse(JSON.stringify(engine))));
    await Vue.nextTick();
    expect(action().classList.contains("recent")).to.equal(false);
    expect(action().classList.contains("disabled")).to.equal(false);
    expect(container.querySelector(".automa-pass-symbol.inactive")).not.to.equal(null);
    expect(container.querySelector(".card-action-symbol.inactive")).to.equal(null);
    expect(container.querySelector(".card-vp-symbol.inactive")).to.equal(null);
    expect(container.querySelector(".automa-pass-symbol").getAttribute("aria-label")).to.include("last three cards");
    engine.automa.action = "4";
    engine.automa.support = "8";
    engine.automa.lastActions = ["build m 1x1"];
    store.commit("receiveData", Engine.fromData(JSON.parse(JSON.stringify(engine))));
    await Vue.nextTick();
    expect(
      Array.from(container.querySelectorAll(".support-symbol.active")).map((el) => el.getAttribute("data-support"))
    ).to.deep.equal(["scoring", "range", "direction"]);
    expect(container.querySelector('[data-support="range"]').textContent.trim()).to.equal("4");
    expect(container.querySelector(".automa-support-card").getAttribute("aria-label")).to.include("Support card 8");
    expect(container.querySelector(".automa-pass-symbol")).to.equal(null);
    engine.passedPlayers = [1];
    engine.automa.action = "8";
    engine.automa.remaining = 2;
    engine.automa.lastActions = ["pass booster4"];
    store.commit("receiveData", Engine.fromData(JSON.parse(JSON.stringify(engine))));
    await Vue.nextTick();
    expect(action().classList.contains("disabled")).to.equal(true);
    expect(container.querySelector('[data-support="booster"]')).not.to.equal(null);
    expect(container.querySelector(".automa-pass-symbol.active")).not.to.equal(null);
    expect(container.querySelector(".card-action-symbol.inactive")).not.to.equal(null);
    expect(container.querySelector(".card-vp-symbol.inactive").textContent.trim()).to.equal("3");
    expect(container.querySelector(".card-vp-symbol").getAttribute("aria-label")).to.include("round tile instead");
    engine.automa.support = engine.automa.action = undefined;
    store.commit("receiveData", Engine.fromData(JSON.parse(JSON.stringify(engine))));
    await Vue.nextTick();
    expect(container.querySelector(".automa-support-card")).to.equal(null);
  });
}

describe("PlayerInfo terraforming strip", () => {
  it("uses the shared artwork preference for terraforming and Lost Fleet counters, preserving counts and clicks", async () => {
    const engine = new Engine(["init 2 illustrated-counters", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });
    const player = engine.players[0];
    player.data.artifactPlanetTypes = [Planet.Asteroid, Planet.Protoplanet];
    player.data.occupied.push(
      new GaiaHex(0, 0, {
        sector: "test",
        planet: Planet.Lost,
        player: player.player,
        building: Building.Mine,
      })
    );
    const store = makeStore();
    store.commit("receiveData", engine);
    store.commit("preferences", { illustratedPlanets: true });
    try {
      const { container } = render(PlayerInfo, { props: { player }, store });
      const markers = container.querySelectorAll("[data-terraforming-step], [data-planet-counter]");
      expect(markers.length).to.equal(11);
      expect(container.querySelector('[data-planet-counter="l"] image.player-planet-art')).to.not.equal(null);
      for (const marker of markers) {
        const planet = marker.getAttribute("data-planet") ?? marker.getAttribute("data-planet-counter");
        expect(marker.querySelector("image.player-planet-art")?.getAttribute("href")).to.match(
          /^data:image\/svg\+xml,/
        );
        expect(marker.querySelector("circle.planet-fill")).to.equal(null);
        expect(marker.querySelector("text")?.textContent.trim()).to.equal(
          String(player.ownedPlanetsCount[planet] ?? "")
        );
        expect(marker.querySelector("text")?.classList.contains("player-planet-art-count")).to.equal(true);
        await fireEvent.click(marker.querySelector('circle[style*="cursor: pointer"]'));
        expect(store.state.context.mapModes).to.deep.equal([{ type: "planetType", planet }]);
        await fireEvent.click(marker.querySelector('circle[style*="cursor: pointer"]'));
        expect(store.state.context.mapModes).to.deep.equal([]);
      }
      expect(container.querySelector("[data-planet='v'] .player-volcanic-outline")).to.not.equal(null);
      store.commit("preferences", { illustratedPlanets: false });
      await Vue.nextTick();
      expect(container.querySelectorAll("image.player-planet-art").length).to.equal(0);
      for (const marker of markers) expect(marker.querySelector("circle.planet-fill")).to.not.equal(null);
    } finally {
      window.localStorage.removeItem("gaia-illustrated-planets");
    }
  });

  it("keeps the default full-size markers for base factions", () => {
    const engine = new Engine(["init 2 player-info-base", "p1 faction terrans", "p2 faction hadsch-hallas"]);
    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });

    const stepOneMarkers = container.querySelectorAll('[data-terraforming-step="1"]');
    expect(stepOneMarkers.length).to.equal(2);
    stepOneMarkers.forEach((marker) => {
      expect(marker.getAttribute("data-radius")).to.equal("1");
    });
  });

  it("shows resolved 1-step and 3-step planets for Tinkeroids using compact markers", () => {
    const engine = new Engine(
      ["init 3 player-info-lost-fleet", "p1 faction tinkeroids", "p2 faction bescods", "p3 faction moweyds"],
      { lostFleet: true }
    );
    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    const cost3Planets = engine.players[0].data.lostFleetCost3Planets;

    expect(container.querySelectorAll('[data-terraforming-step="1"]').length).to.equal(4);
    expect(container.querySelectorAll('[data-terraforming-step="3"]').length).to.equal(3);

    cost3Planets.forEach((planet) => {
      expect(container.querySelector(`[data-terraforming-step="3"][data-planet="${planet}"]`)).to.not.equal(null);
      expect(container.querySelector(`[data-terraforming-step="1"][data-planet="${planet}"]`)).to.equal(null);
    });

    container.querySelectorAll('[data-terraforming-step="1"]').forEach((marker) => {
      expect(Number(marker.getAttribute("data-radius"))).to.be.lessThan(1);
    });
  });

  it("renders claimed Lost Fleet ship tech tiles on the player board", () => {
    const engine = new Engine(["init 2 player-info-ship-tech", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });

    engine.players[0].data.tiles.techs.push({
      tile: SpaceshipTechTile.Resource,
      pos: Spaceship.Rebellion,
      enabled: true,
    });

    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    const shipTech = container.querySelector<SVGElement>("svg.techTile.rebellion");

    expect(shipTech).to.not.equal(null);
    // renders through TechContent's icon system (o + 3k resource icons), not the old text fallback
    expect(shipTech?.querySelector("rect.ore")).to.not.equal(null);
    expect(shipTech?.textContent).to.contain("3");
    expect(shipTech?.textContent).to.not.contain("1o3k");
  });

  it("renders claimed Lost Fleet ship Federation tokens with the base-game token art", () => {
    const engine = new Engine(["init 2 player-info-ship-fed", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });

    engine.players[0].data.spaceshipFederations.push({ tile: SpaceshipFederation.Credit, green: true });

    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    const shipFed = container.querySelector(`[data-ship-federation="${SpaceshipFederation.Credit}"]`);

    expect(shipFed, "claimed ship Federation token should render in the tiles row").to.not.equal(null);
    expect(shipFed?.querySelector("image")).to.not.equal(null);
  });

  it("renders the Terraform ship Federation token with a free-mine icon and 3 terraform-step arrows, not a plain reward icon", () => {
    const engine = new Engine(["init 2 player-info-ship-fed-terra", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });

    engine.players[0].data.spaceshipFederations.push({ tile: SpaceshipFederation.Terraform, green: true });

    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    const shipFed = container.querySelector(`[data-ship-federation="${SpaceshipFederation.Terraform}"]`);

    expect(shipFed, "claimed Terraform ship Federation token should render in the tiles row").to.not.equal(null);
    expect(
      shipFed?.querySelector(".building"),
      "expected a mine building icon, matching the free-mine tech tile's icon style"
    ).to.not.equal(null);
    const arrows = Array.from(shipFed?.querySelectorAll("image") ?? []).filter((img) =>
      img.outerHTML.includes("dig-arrow")
    );
    expect(arrows.length, "expected 3 terraform-step arrows").to.equal(3);
  });

  it("shows only the Gaia planet counter for base-game (non-Lost-Fleet) games", () => {
    const engine = new Engine([
      "init 2 player-info-planet-counters-base",
      "p1 faction terrans",
      "p2 faction hadsch-hallas",
    ]);
    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });

    expect(container.querySelector(".planet-fill.g")).to.not.equal(null);
    expect(container.querySelector(".planet-fill.p")).to.equal(null);
    expect(container.querySelector(".planet-fill.a")).to.equal(null);
  });

  it("shows a Gaia/Protoplanet/Asteroid 3-counter column for Lost Fleet games", () => {
    const engine = new Engine(
      ["init 2 player-info-planet-counters-lf", "p1 faction terrans", "p2 faction hadsch-hallas"],
      {
        lostFleet: true,
      }
    );
    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });

    const gaia = container.querySelector(".planet-fill.g");
    const proto = container.querySelector(".planet-fill.p");
    const asteroid = container.querySelector(".planet-fill.a");
    expect(gaia, "Gaia counter").to.not.equal(null);
    expect(proto, "Protoplanet counter").to.not.equal(null);
    expect(asteroid, "Asteroid counter").to.not.equal(null);

    // All 3 share one column (same x translate on their parent <g>).
    const xOf = (el: Element) => el.parentElement?.getAttribute("transform")?.match(/translate\(([\d.]+),/)?.[1];
    expect(xOf(gaia!)).to.equal(xOf(proto!));
    expect(xOf(proto!)).to.equal(xOf(asteroid!));
  });

  it("toggles the correct planet type's highlight when a counter is clicked (not the player's home planet)", async () => {
    const engine = new Engine(["init 2 player-info-planet-click", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });
    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    const protoHitArea = container.querySelectorAll(".planet-fill.p")[0].parentElement!.querySelectorAll("circle")[1];

    await fireEvent.click(protoHitArea);

    expect(store.state.context.mapModes).to.deep.equal([{ type: "planetType", planet: Planet.Protoplanet }]);
  });

  it("marks a booster's special action with the same used-X as a power action, once activated", () => {
    const engine = new Engine(["init 2 player-info-booster-used", "p1 faction terrans", "p2 faction hadsch-hallas"]);
    const player = engine.players[0];
    player.data.tiles.booster = Booster.Booster4;
    player.loadEvents(boosterEvents(Booster.Booster4));

    const store = makeStore();
    store.commit("receiveData", engine);

    const { container: before } = render(PlayerInfo, { props: { player }, store });
    expect(before.querySelector("svg.booster g.specialAction.disabled"), "not yet used").to.equal(null);

    const activateEvent = player.events[Operator.Activate].find((e) => e.source === Booster.Booster4);
    activateEvent.activated = true;

    const { container: after } = render(PlayerInfo, { props: { player }, store });
    expect(after.querySelector("svg.booster g.specialAction.disabled"), "marked used after activation").to.not.equal(
      null
    );
  });
});

for (const [name, component] of [
  ["regular", PlayerInfo],
  ["alternate", AlternatePlayerInfo],
] as const) {
  it(`${name} player board includes both planet artifacts in its counters`, () => {
    const engine = new Engine(["init 2 artifact-counters", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });
    const player = engine.players[0];
    player.data.artifactPlanetTypes = [Planet.Asteroid, Planet.Protoplanet];
    player.data.artifacts = [ArtifactToken.Asteroid, ArtifactToken.Protoplanet];
    const store = makeStore();
    store.commit("receiveData", engine);
    const { container } = render(component, { props: { player }, store });

    for (const planet of [Planet.Asteroid, Planet.Protoplanet]) {
      expect(
        container.querySelector(`.planet-fill.${planet}`)?.parentElement?.querySelector("text")?.textContent?.trim()
      ).to.equal("1");
    }
  });
}

function bowlCount(container: HTMLElement, area: 1 | 2): string | undefined {
  return container.querySelector(`.power-bowl--${area} text`)?.textContent?.trim();
}

describe("PlayerInfo during a sealed-bid auction's bid phase", () => {
  // The Preference Split/Silent Auction bid phase: every player has already picked a faction
  // (`engine.setup`/`pl.faction` are set), but nothing loads the board - `pl.board` stays null and
  // `pl.data` stays default PlayerData - until the auction resolves and `endSetupFactionPhase` runs.
  // This is exactly the state a real bidding-phase game sits in while waiting on sealed bids.
  function bidPhaseEngine(seed: string, factions: [Faction, Faction, Faction]) {
    const engine = new Engine(
      [`init 3 ${seed}`, `p1 faction ${factions[0]}`, `p2 faction ${factions[1]}`, `p3 faction ${factions[2]}`],
      { auction: AuctionVariant.PreferenceSplit, auctionBudget: 30, lostFleet: true }
    );
    expect(engine.phase).to.equal(Phase.SetupPreferenceBid);
    return engine;
  }

  it("shows the faction's real starting resources, power bowls and research bump instead of all-zero defaults", () => {
    const engine = bidPhaseEngine("player-info-unloaded", [Faction.Moweyds, Faction.Tinkeroids, Faction.Bescods]);

    const player = engine.players[0];
    expect(player.faction).to.equal(Faction.Moweyds);
    expect(player.board, "board is not loaded yet").to.equal(null);
    expect(player.data.credits, "unloaded PlayerData default").to.equal(0);

    const store = makeStore();
    store.commit("receiveData", engine);
    const { container } = render(PlayerInfo, { props: { player }, store });
    const texts = Array.from(container.querySelectorAll("text")).map((t) => t.textContent?.trim());

    // Moweyds' standard board: income "5k,6o,15c,2q,up-gaia", power area1=4/area2=4.
    expect(texts).to.include("15"); // credits
    expect(texts).to.include("6"); // ore
    expect(texts).to.include("5"); // knowledge
    expect(bowlCount(container, 1), "power bowl I").to.equal("4");
    expect(bowlCount(container, 2), "power bowl II").to.equal("4");
    // The Gaia Project research field ("gaia") starts bumped to level 1 via "up-gaia".
    expect(texts).to.include("1");
  });

  it("shows the faction's real base per-round income hints, not blank, before the board loads", () => {
    const engine = bidPhaseEngine("player-info-unloaded-income", [
      Faction.Moweyds,
      Faction.Tinkeroids,
      Faction.Bescods,
    ]);

    const player = engine.players[0];
    expect(player.board, "board is not loaded yet").to.equal(null);

    const store = makeStore();
    store.commit("receiveData", engine);
    const { container } = render(PlayerInfo, { props: { player }, store });
    const texts = Array.from(container.querySelectorAll("text")).map((t) => t.textContent?.trim());

    // Moweyds' standard board round income is "+o,k": +1 ore and +1 knowledge every round,
    // regardless of buildings placed - shown as a "+1" next to the ore/knowledge resource icons.
    const plusOnes = texts.filter((t) => t === "+1");
    expect(plusOnes.length, "ore and knowledge income hints").to.equal(2);
  });

  it("shows resolved 1-step/3-step terraforming markers for Moweyds before the board loads", () => {
    const engine = bidPhaseEngine("player-info-unloaded-terraform", [
      Faction.Moweyds,
      Faction.Tinkeroids,
      Faction.Bescods,
    ]);

    const player = engine.players[0];
    expect(player.board, "board is not loaded yet").to.equal(null);
    expect(player.data.lostFleetCost3Planets).to.deep.equal([]);

    const store = makeStore();
    store.commit("receiveData", engine);
    const { container } = render(PlayerInfo, { props: { player }, store });

    // All 7 planets defaulting to 1-step (the bug: an empty cost3Planets set) would leave none here.
    expect(container.querySelectorAll('[data-terraforming-step="3"]').length).to.equal(3);
    expect(container.querySelectorAll('[data-terraforming-step="1"]').length).to.equal(4);
  });
});

describe("PlayerInfo last-move marks", () => {
  function opponentEngine(moves: string[]) {
    const engine = new Engine(["init 2 player-info-last-move", "p1 faction terrans", "p2 faction hadsch-hallas"], {
      lostFleet: true,
    });
    (engine as any).moveHistory = ["init 2 player-info-last-move", `${Faction.Terrans} build m 1A1`, ...moves];
    (engine as any).advancedLog = [
      { player: 0, move: 1 },
      ...moves.map((_move, i) => ({ player: 1, move: i + 2 })),
      { player: 0 },
    ];
    return engine;
  }

  it("marks the tile a special action came from, since the octagon lives inside the tile art", () => {
    const engine = opponentEngine([]);
    const opponent = engine.players[1];
    opponent.data.tiles.booster = Booster.Booster4;
    opponent.loadEvents(boosterEvents(Booster.Booster4));
    const rewards = opponent.events[Operator.Activate].find((e) => e.source === Booster.Booster4).action().rewards;
    (engine as any).moveHistory.push(`${Faction.HadschHallas} special ${rewards}`);
    (engine as any).advancedLog.splice(1, 0, { player: 1, move: 2 });

    const store = makeStore();
    store.commit("player", { index: 0 });
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: opponent }, store });
    expect(container.querySelector("svg.booster.last-move")).to.not.equal(null);

    const { container: own } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    expect(own.querySelector("svg.booster.last-move"), "the viewer's own board is never marked").to.equal(null);
  });

  it("marks a tech tile, a federation token and a booster claimed since the viewer's last turn", () => {
    const engine = opponentEngine([
      `${Faction.HadschHallas} build lab 1A2. tech ${TechTilePos.Economy}`,
      `${Faction.HadschHallas} federation 1A2,1A3 ${Federation.Fed2}`,
      `${Faction.HadschHallas} pass ${Booster.Booster5}`,
    ]);
    const opponent = engine.players[1];
    opponent.data.tiles.techs.push({ tile: TechTile.Tech1, pos: TechTilePos.Economy, enabled: true });
    opponent.data.tiles.federations.push({ tile: Federation.Fed2, green: true });
    opponent.data.tiles.booster = Booster.Booster5;
    engine.players[0].data.tiles.techs.push({ tile: TechTile.Tech2, pos: TechTilePos.Science, enabled: true });

    const store = makeStore();
    store.commit("player", { index: 0 });
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: opponent }, store });
    expect(container.querySelector(`svg.techTile.${TechTilePos.Economy}.last-move`)).to.not.equal(null);
    expect(container.querySelector("g.federationTile.last-move")).to.not.equal(null);
    expect(container.querySelector("svg.booster.last-move")).to.not.equal(null);

    const { container: own } = render(PlayerInfo, { props: { player: engine.players[0] }, store });
    expect(own.querySelectorAll(".last-move").length, "the viewer's own board is never marked").to.equal(0);
  });

  it("outlines a faction's own special-action octagon", () => {
    const engine = opponentEngine([`${Faction.HadschHallas} special 4pw`]);
    const opponent = engine.players[1];
    // a non-tile Activate event is exactly what `actionsWithoutTile` draws as an octagon
    opponent.loadEvents(Event.parse(["=> 4pw"], Faction.HadschHallas));

    const store = makeStore();
    store.commit("player", { index: 0 });
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: opponent }, store });
    expect(container.querySelector("g.specialAction.recent")).to.not.equal(null);
  });

  it("rings an artifact taken since the viewer's last turn", () => {
    const engine = opponentEngine([`${Faction.HadschHallas} examineArtifact. chooseArtifactToken artifact-power`]);
    const opponent = engine.players[1];
    opponent.data.artifacts = [ArtifactToken.Credit, ArtifactToken.Power];

    const store = makeStore();
    store.commit("player", { index: 0 });
    store.commit("receiveData", engine);

    const { container } = render(PlayerInfo, { props: { player: opponent }, store });

    expect(
      container.querySelector(`[data-artifact="${ArtifactToken.Power}"]`).classList.contains("last-move")
    ).to.equal(true);
    expect(
      container.querySelector(`[data-artifact="${ArtifactToken.Credit}"]`).classList.contains("last-move"),
      "an artifact they already had is not marked"
    ).to.equal(false);
  });
});
