import Engine, {
  AdvTechTile,
  AdvTechTilePos,
  PlayerEnum,
  ResearchField,
  Resource,
  Spaceship,
  SpaceshipTechTile,
  TechPos,
  TechTile as TechTileEnum,
  TechTilePos,
} from "@gaia-project/engine";
import { render } from "@testing-library/vue";
import BootstrapVue from "bootstrap-vue";
import { expect } from "chai";
import Vue from "vue";
import { makeStore } from "../store";
import TechTile from "./TechTile.vue";

Vue.use(BootstrapVue);

function setupEngine() {
  const engine = new Engine(["init 2 tech-tile-gained", "p1 faction terrans", "p2 faction xenos"], {
    lostFleet: true,
  });
  engine.tiles.techs[TechTilePos.Economy] = { tile: TechTileEnum.Tech2, count: 4 };
  engine.tiles.techs[TechTilePos.Science] = { tile: TechTileEnum.Tech7, count: 4 };
  engine.tiles.techs[TechTilePos.Free1] = { tile: TechTileEnum.Tech4, count: 4 };
  engine.tiles.techs[TechTilePos.Free2] = { tile: TechTileEnum.Tech8, count: 4 };
  engine.tiles.techs[TechTilePos.Free3] = { tile: TechTileEnum.Tech9, count: 4 };
  engine.tiles.techs[AdvTechTilePos.Navigation] = { tile: AdvTechTile.AdvTech2, count: 1 };
  engine.tiles.techs[AdvTechTilePos.Terraforming] = { tile: AdvTechTile.AdvTech6, count: 1 };
  engine.tiles.techs[AdvTechTilePos.Economy] = { tile: AdvTechTile.AdvTech1, count: 1 };
  engine.tiles.techs[AdvTechTilePos.GaiaProject] = { tile: AdvTechTile.Big, count: 1 };
  engine.tiles.techs[AdvTechTilePos.Intelligence] = { tile: AdvTechTile.AdvTech3, count: 1 };
  return engine;
}

describe("TechTile gained counter", () => {
  it("shows the exact immediate gain on owned conditional tiles and in the tooltip", () => {
    const engine = setupEngine();
    engine.advancedLog.push(
      { player: PlayerEnum.Player1, changes: { [TechPos.Economy]: { [Resource.Knowledge]: 4 } } },
      { player: PlayerEnum.Player2, changes: { [TechPos.Economy]: { [Resource.Knowledge]: 7 } } },
      { player: PlayerEnum.Player1, changes: { [AdvTechTilePos.Terraforming]: { [Resource.Ore]: 5 } } },
      { player: PlayerEnum.Player1, changes: { [AdvTechTilePos.GaiaProject]: { [Resource.VictoryPoint]: 12 } } }
    );
    const store = makeStore();
    store.commit("receiveData", engine);

    const kTile = render(TechTile, { props: { pos: TechTilePos.Economy, player: PlayerEnum.Player1 }, store });
    expect(kTile.container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("4");
    expect(kTile.container.querySelector(".tech-tile-gained")?.getAttribute("data-gained-type")).to.equal(
      Resource.Knowledge
    );
    expect(kTile.container.querySelector("svg")?.getAttribute("title")).to.include(
      "Gained: <strong>4 Knowledge</strong>"
    );

    const oTile = render(TechTile, { props: { pos: AdvTechTilePos.Terraforming, player: PlayerEnum.Player1 }, store });
    expect(oTile.container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("5");
    expect(oTile.container.querySelector("svg")?.getAttribute("title")).to.include("Gained: <strong>5 Ores</strong>");

    const vpTile = render(TechTile, { props: { pos: AdvTechTilePos.GaiaProject, player: PlayerEnum.Player1 }, store });
    expect(vpTile.container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("12");
    expect(vpTile.container.querySelector("svg")?.getAttribute("title")).to.include(
      "Gained: <strong>12 Victory Points</strong>"
    );
  });

  it("updates running trigger and pass tiles live as new gains arrive", async () => {
    const engine = setupEngine();
    const store = makeStore();
    store.commit("receiveData", engine);

    // Trigger tile starts at 0 before any research advance.
    const { container } = render(TechTile, {
      props: { pos: AdvTechTilePos.Navigation, player: PlayerEnum.Player1 },
      store,
    });
    expect(container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("0");
    expect(container.querySelector(".tech-tile-gained")?.classList.contains("tech-tile-gained--zero")).to.equal(true);

    // Actually grant the tile and advance research twice through the real engine.
    const player = engine.player(PlayerEnum.Player1);
    player.gainTechTile({ pos: AdvTechTilePos.Navigation, tile: AdvTechTile.AdvTech2 });
    player.data.advanceResearch(ResearchField.Terraforming, 1);
    player.data.advanceResearch(ResearchField.Science, 1);
    // Another player's log entry must not affect Player1's badge.
    engine.advancedLog.push({
      player: PlayerEnum.Player2,
      changes: { [AdvTechTilePos.Navigation]: { [Resource.VictoryPoint]: 6 } },
    });
    store.commit("receiveData", Engine.fromData(JSON.parse(JSON.stringify(engine))));
    await Vue.nextTick();

    expect(container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("4");
    expect(container.querySelector(".tech-tile-gained")?.classList.contains("tech-tile-gained--zero")).to.equal(false);

    // Pass tile accumulates across multiple passes.
    engine.advancedLog.push(
      { player: PlayerEnum.Player1, changes: { [AdvTechTilePos.Economy]: { [Resource.VictoryPoint]: 6 } } },
      { player: PlayerEnum.Player1, changes: { [AdvTechTilePos.Economy]: { [Resource.VictoryPoint]: 9 } } }
    );
    store.commit("receiveData", Engine.fromData(JSON.parse(JSON.stringify(engine))));
    await Vue.nextTick();

    const passTile = render(TechTile, { props: { pos: AdvTechTilePos.Economy, player: PlayerEnum.Player1 }, store });
    expect(passTile.container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("15");
  });

  it("keeps showing the earned total on covered standard conditional tiles", () => {
    const engine = setupEngine();
    engine.advancedLog.push({
      player: PlayerEnum.Player1,
      changes: { [TechPos.Science]: { [Resource.VictoryPoint]: 6 } },
    });
    const store = makeStore();
    store.commit("receiveData", engine);

    const { container } = render(TechTile, {
      props: { pos: TechTilePos.Science, player: PlayerEnum.Player1, covered: true },
      store,
    });
    expect(container.querySelector("svg")?.classList.contains("covered")).to.equal(true);
    expect(container.querySelector(".tech-tile-gained .resource-count")?.textContent).to.equal("6");
  });

  it("omits the badge on unowned board tiles, overrides, flat/income/action tiles, and spaceship tiles", () => {
    const engine = setupEngine();
    engine.players[0].data.tiles.techs.push({
      tile: SpaceshipTechTile.Resource,
      pos: Spaceship.Rebellion,
      enabled: true,
    });
    engine.advancedLog.push(
      { player: PlayerEnum.Player1, changes: { [TechPos.Economy]: { [Resource.Knowledge]: 4 } } },
      { player: PlayerEnum.Player1, changes: { [TechPos.Free1]: { [Resource.VictoryPoint]: 7 } } },
      { player: PlayerEnum.Player1, changes: { [TechPos.Free2]: { [Resource.Credit]: 12 } } },
      { player: PlayerEnum.Player1, changes: { [TechPos.Free3]: { [Resource.ChargePower]: 8 } } },
      { player: PlayerEnum.Player1, changes: { [AdvTechTilePos.Intelligence]: { [Resource.Credit]: 10 } } }
    );
    const store = makeStore();
    store.commit("receiveData", engine);

    const cases = [
      // Research board pool (unowned)
      { pos: TechTilePos.Economy },
      { pos: AdvTechTilePos.Navigation },
      // Inline/button overrides
      { pos: TechTilePos.Economy, player: PlayerEnum.Player1, tileOverride: TechTileEnum.Tech2 },
      { pos: TechTilePos.Economy, player: PlayerEnum.Player1, commandOverride: "tech eco" },
      // Non-conditional tiles: flat once, income, special action, advanced special action, spaceship tile
      { pos: TechTilePos.Free1, player: PlayerEnum.Player1 },
      { pos: TechTilePos.Free2, player: PlayerEnum.Player1 },
      { pos: TechTilePos.Free3, player: PlayerEnum.Player1 },
      { pos: AdvTechTilePos.Intelligence, player: PlayerEnum.Player1 },
      { pos: Spaceship.Rebellion, player: PlayerEnum.Player1 },
    ];

    for (const props of cases) {
      const { container } = render(TechTile, { props, store });
      expect(container.querySelector(".tech-tile-gained"), JSON.stringify(props)).to.equal(null);
    }
  });
});
