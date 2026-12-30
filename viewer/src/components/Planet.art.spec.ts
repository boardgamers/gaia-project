import { Planet as PlanetEnum } from "@gaia-project/engine";
import { cleanup, render } from "@testing-library/vue";
import { expect } from "chai";
import Vue from "vue";
import { makeStore } from "../store";
import Condition from "./Condition.vue";
import Planet from "./Planet.vue";

describe("illustrated map planets", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.removeItem("gaia-illustrated-planets");
  });

  it("remembers the artwork choice across fresh viewer stores without changing flat buildings", async () => {
    window.localStorage.removeItem("gaia-illustrated-planets");
    const first = makeStore();
    expect(first.state.preferences.illustratedPlanets).to.equal(false);
    await first.dispatch("updatePlanetArtwork", true);
    expect(first.state.preferences.flatBuildings).to.equal(false);
    expect(makeStore().state.preferences.illustratedPlanets).to.equal(true);
    await first.dispatch("updatePlanetArtwork", false);
    expect(makeStore().state.preferences.illustratedPlanets).to.equal(false);
  });

  it("bundles the correctly mapped base and Lost Fleet artwork from the supplied sheets", () => {
    for (const [planet, name] of [
      [PlanetEnum.Ice, "ice"],
      [PlanetEnum.Terra, "terra"],
      [PlanetEnum.Desert, "desert"],
      [PlanetEnum.Swamp, "swamp"],
      [PlanetEnum.Oxide, "oxide"],
      [PlanetEnum.Volcanic, "volcanic"],
      [PlanetEnum.Gaia, "gaia"],
      [PlanetEnum.Titanium, "titanium"],
      [PlanetEnum.Transdim, "transdim"],
      [PlanetEnum.Asteroid, "asteroid"],
      [PlanetEnum.Protoplanet, "protoplanet"],
      [PlanetEnum.Lost, "lost"],
    ] as const) {
      const { container } = render(Planet, { props: { planet, illustrated: true } });
      const image = container.querySelector("image.illustrated-planet");
      const url = image?.getAttribute("href") ?? "";
      expect(url.startsWith("data:image/svg+xml,"), `${name} is bundled in the viewer`).to.equal(true);
      expect(decodeURIComponent(url).includes(`aria-label='${name[0].toUpperCase()}${name.slice(1)} planet'`)).to.equal(
        true
      );
      expect(container.querySelector("circle.planet-disc")).to.equal(null);
      cleanup();
    }
  });

  it("uses the Gaia art for condition icons and switches back to flat", async () => {
    const store = makeStore();
    store.commit("preferences", { illustratedPlanets: true });
    const { container } = render(Condition, { store, props: { condition: "g" } });
    expect(
      container
        .querySelector("image.illustrated-gaia-condition")
        ?.getAttribute("href")
        ?.startsWith("data:image/svg+xml,")
    ).to.equal(true);
    store.commit("preferences", { illustratedPlanets: false });
    await Vue.nextTick();
    expect(container.querySelector("image.illustrated-gaia-condition")).to.equal(null);
    expect(container.querySelector("circle.planet-fill.g")).to.not.equal(null);
  });

  it("keeps flat mode unchanged for all supplied planet types", () => {
    for (const [planet, illustrated] of [
      [PlanetEnum.Terra, false],
      [PlanetEnum.Asteroid, false],
      [PlanetEnum.Protoplanet, false],
      [PlanetEnum.Lost, false],
    ] as const) {
      const { container } = render(Planet, { props: { planet, illustrated } });
      expect(container.querySelector("circle.planet-disc")).to.not.equal(null);
      expect(container.querySelector("image.illustrated-planet")).to.equal(null);
      cleanup();
    }
  });
});
