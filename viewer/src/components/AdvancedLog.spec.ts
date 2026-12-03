import Engine, { AuctionVariant } from "@gaia-project/engine";
import { createLocalVue, mount, shallowMount } from "@vue/test-utils";
import { BootstrapVue } from "bootstrap-vue";
import { expect } from "chai";
import fs from "fs";
import { makeStore } from "../store";
import AdvancedLog from "./AdvancedLog.vue";

describe("AdvancedLog spectator controls", () => {
  it("defaults spectators to the entire game and toggles history visibility", async () => {
    const localVue = createLocalVue();
    localVue.use(BootstrapVue);
    const store = makeStore();
    store.commit("receiveData", new Engine(["init 2 spectator-history-labels"]));
    store.commit("hosted", true);
    const wrapper = mount(AdvancedLog, { localVue, store });

    expect((wrapper.find('[data-testid="history-scope"]').element as HTMLSelectElement).value).to.equal("all");
    expect(wrapper.text()).to.include("Hide log until next turn");
    await wrapper.find('input[type="checkbox"]').setChecked();
    expect(wrapper.emitted("update:hideLog")).to.deep.equal([[true]]);
    await wrapper.setProps({ hideLog: true });
    expect(wrapper.find("thead").exists()).to.equal(false);
    wrapper.destroy();
  });
});

describe("AdvancedLog during setup", () => {
  // Regression, owner-reported 2026-08-06: the whole log panel vanished during the round-0 ban
  // phase. A pre-faction move is logged under a seat slug ("p1 banFaction ambas"), which has no
  // entry in the faction color maps, and the resulting `undefined` color threw in rowStyle - taking
  // every row down with it, not just its own.
  it("renders moves made before anyone has a faction", () => {
    const engine = new Engine(["init 3 lf-msg7bnm9-ho4c", "p3 rotate", "p1 banFaction ambas"], {
      auction: AuctionVariant.PreferenceSplit,
      banPhase: true,
      lostFleet: true,
      advancedRules: true,
      officialCenterSectors: true,
    });
    const store = makeStore();
    store.commit("receiveData", engine);

    const text = shallowMount(AdvancedLog, { store }).text();

    expect(text).to.include("p1 banFaction ambas");
    expect(text).to.include("p3 rotate");
    expect(text).to.include("Game Started");
  });
});

describe("AdvancedLog history controls", () => {
  function mountedHistory(checkpoint = true) {
    const engine = Engine.fromData(JSON.parse(fs.readFileSync("../engine/fixtures/Beta-2.json", "utf8")));
    if (checkpoint) {
      engine.automation = {
        version: 1,
        plans: {},
        increments: [],
        turns: [],
        liveUpdate: false,
        lastSubmittedMove: { 0: 20 },
      };
    }
    const localVue = createLocalVue();
    localVue.use(BootstrapVue);
    const store = makeStore();
    store.commit("hosted", true);
    store.commit("player", { index: 0 });
    store.commit("receiveData", engine);
    const wrapper = mount(AdvancedLog, { localVue, store });
    return { engine, store, wrapper, vm: wrapper.vm as any };
  }

  it("defaults to the persisted submission, including intervening own automated turns, across remounts", () => {
    const { engine, store, wrapper, vm } = mountedHistory();
    expect(wrapper.find('[data-testid="history-scope"]').text()).to.include("Since my last submission");
    const indices = vm.history.filter((entry) => entry.moveIndex !== undefined).map((entry) => entry.moveIndex);
    expect(indices).to.include(20);
    expect(indices).to.include(engine.moveHistory.length - 1);
    expect(indices).not.to.include(19);
    expect(store.getters.recentMoves.index).to.be.greaterThan(20);
    wrapper.destroy();
    const again = shallowMount(AdvancedLog, { store });
    expect((again.vm as any).history.map((entry) => entry.moveIndex)).to.include(20);
    again.destroy();
  });

  it("uses an honest last-turn fallback when an older engine has no submission marker", () => {
    const { wrapper, vm, store } = mountedHistory(false);
    expect(wrapper.text()).to.include("No submission recorded yet");
    expect(
      vm.history
        .filter((entry) => entry.moveIndex !== undefined)
        .every((entry) => entry.moveIndex >= store.getters.recentMoves.index)
    ).to.equal(true);
    wrapper.destroy();
  });

  it("combines actor, round, turn, action and building filters without losing replay targets", async () => {
    const { wrapper, vm, engine, store } = mountedHistory();
    await wrapper.find('[data-testid="history-scope"]').setValue("all");
    const target = vm.fullHistory.find(
      (entry) => entry.round > 0 && entry.moveIndex != null && /^\S+ build m /.test(entry.move)
    );
    expect(target).to.exist;
    const seat = engine.players.findIndex((player) => player.faction === target.faction);
    await wrapper.find(`[data-history-seat="${seat}"]`).setChecked();
    await wrapper.find('[data-testid="history-round"]').setValue(String(target.round));
    await wrapper.find('[data-testid="history-turn"]').setValue(`${target.round}.${target.turn}`);
    await wrapper.find('[data-testid="history-action"]').setValue("build");
    await wrapper.find('[data-testid="history-building"]').setValue("m");
    const matches = vm.history.filter((entry) => entry.moveIndex !== undefined);
    expect(matches.map((entry) => entry.moveIndex)).to.include(target.moveIndex);
    expect(
      matches.every(
        (entry) => entry.faction === target.faction && entry.round === target.round && entry.turn === target.turn
      )
    ).to.equal(true);
    let replay;
    const unsubscribe = store.subscribeAction(({ type, payload }) => {
      if (type === "replayTo") replay = payload;
    });
    const row = wrapper.findAll('tbody tr[role="button"]').wrappers.find((row) => row.text().includes(target.move));
    await row.trigger("click");
    expect(replay).to.equal(target.moveIndex + 1);
    unsubscribe();
    vm.resetFilters();
    await wrapper.vm.$nextTick();
    expect(vm.history.length).to.equal(vm.fullHistory.length);
    wrapper.destroy();
  });

  it("supports current-round scope, empty results and keyboard shortcuts without stealing select keys", async () => {
    const { wrapper, vm, engine } = mountedHistory();
    await wrapper.find('[data-testid="history-scope"]').setValue("round");
    expect(vm.history.every((entry) => entry.round === engine.round)).to.equal(true);
    await wrapper.find('[data-testid="history-round"]').setValue("0");
    expect(wrapper.find('[role="status"]').text()).to.include("No moves match");
    await wrapper.find('[data-testid="history-action"]').trigger("keydown", { key: "y" });
    expect(vm.selectedScope).to.equal("round");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "y" }));
    await wrapper.vm.$nextTick();
    expect(vm.selectedScope).to.equal("all");
    wrapper.destroy();
  });
});

describe("AdvancedLog theme surfaces", () => {
  it("uses semantic colors for neutral lifecycle rows", () => {
    const engine = new Engine(["init 2 dark-log-theme"]);
    const store = makeStore();
    store.commit("receiveData", engine);

    const wrapper = shallowMount(AdvancedLog, { store });
    const vm = wrapper.vm as any;

    expect(vm.rowStyle({ color: "white", textColor: "var(--res-power)" })).to.deep.equal({
      backgroundColor: "var(--ui-surface)",
      color: "var(--ui-log-accent)",
    });
    expect(vm.rowStyle({ color: "#f4cccc", textColor: "#412020" })).to.deep.equal({
      backgroundColor: "#f4cccc",
      color: "#412020",
    });
  });
});
