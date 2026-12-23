import Engine, { AuctionVariant } from "@gaia-project/engine";
import { createLocalVue, mount, shallowMount } from "@vue/test-utils";
import { BootstrapVue } from "bootstrap-vue";
import { expect } from "chai";
import fs from "fs";
import { makeStore } from "../store";
import AdvancedLog from "./AdvancedLog.vue";

describe("AdvancedLog spectator and finished-game controls", () => {
  it("keeps newly started games minimal and hides the log completely when collapsed", async () => {
    const localVue = createLocalVue();
    localVue.use(BootstrapVue);
    const store = makeStore();
    store.commit("receiveData", new Engine(["init 2 spectator-history-labels"]));
    store.commit("hosted", true);
    const wrapper = mount(AdvancedLog, { localVue, store });

    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Entire game");
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.emitted("update:hideLog")).to.deep.equal([[true]]);
    await wrapper.setProps({ hideLog: true });
    expect(wrapper.find("thead").exists()).to.equal(false);
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Log");
    await wrapper.find('[data-testid="history-toggle"]').trigger("click");
    expect(wrapper.emitted("update:hideLog")).to.deep.equal([[true], [false]]);
    wrapper.destroy();
  });

  it("defaults finished games to end scoring instead of dumping the whole log, and expands/collapses round by round", async () => {
    const engine = Engine.fromData(JSON.parse(fs.readFileSync("../engine/fixtures/Beta-2.json", "utf8")));
    const localVue = createLocalVue();
    localVue.use(BootstrapVue);
    const store = makeStore();
    store.commit("hosted", true);
    store.commit("receiveData", engine);
    const wrapper = mount(AdvancedLog, { localVue, store });
    const vm = wrapper.vm as any;

    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("End scoring");
    expect(vm.history.filter((entry) => entry.moveIndex !== undefined)).to.have.length(0);
    expect(wrapper.find('[data-testid="history-footer-expand"]').text()).to.include("Round 6");

    // Expand to Round 6, then Round 5
    await wrapper.find('[data-testid="history-expand"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Round 6");
    expect(vm.history.every((entry) => entry.round === 6)).to.equal(true);
    expect(wrapper.find('[data-testid="history-footer-expand"]').text()).to.include("Round 5");

    await wrapper.find('[data-testid="history-footer-expand"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Rounds 5–6");
    expect(vm.history.some((entry) => entry.round === 5)).to.equal(true);
    expect(vm.history.every((entry) => entry.round >= 5)).to.equal(true);

    // Collapse back step-by-step all the way to hidden (including hiding "Game Ended")
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Round 6");
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("End scoring");
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.emitted("update:hideLog")).to.deep.equal([[true]]);
    await wrapper.setProps({ hideLog: true });
    expect(wrapper.find("table").exists()).to.equal(false);
    expect(wrapper.text()).not.to.include("Game Ended");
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
  function mountedActiveHistory(submissionOffset = 4) {
    const engine = Engine.fromData(
      JSON.parse(fs.readFileSync("../engine/fixtures/Wavely-triangle-5324.data.json", "utf8"))
    );
    const localVue = createLocalVue();
    localVue.use(BootstrapVue);
    const store = makeStore();
    store.commit("hosted", true);
    store.commit("player", { index: 0 });
    store.commit("receiveData", engine);
    const recentIndex = store.getters.recentMoves.index;
    if (submissionOffset > 0) {
      engine.automation = {
        version: 1,
        plans: {},
        increments: [],
        turns: [],
        liveUpdate: false,
        lastSubmittedMove: { 0: recentIndex - submissionOffset },
      };
      store.commit("receiveData", engine);
    }
    const wrapper = mount(AdvancedLog, { localVue, store });
    return { engine, store, wrapper, vm: wrapper.vm as any, recentIndex };
  }

  it("defaults to last turn, expands to last submission then current round and previous rounds, and collapses back", async () => {
    const { engine, wrapper, vm, recentIndex } = mountedActiveHistory(4);
    const subIndex = recentIndex - 4;
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Last turn");
    expect(
      vm.history.filter((entry) => entry.moveIndex !== undefined).every((entry) => entry.moveIndex >= recentIndex)
    ).to.equal(true);
    expect(wrapper.find('[data-testid="history-footer-expand"]').text()).to.include("Last submission");

    // Step 1: expand to Last submission
    await wrapper.find('[data-testid="history-expand"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Last submission");
    const subIndices = vm.history.filter((entry) => entry.moveIndex !== undefined).map((entry) => entry.moveIndex);
    expect(subIndices).to.include(subIndex);
    expect(subIndices).not.to.include(subIndex - 1);
    expect(subIndices).to.include(engine.moveHistory.length - 1);

    // Step 2: expand to Round 5, then Rounds 4–5
    await wrapper.find('[data-testid="history-expand"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Round 5");
    await wrapper.find('[data-testid="history-expand"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Rounds 4–5");

    // Collapse back symmetrically down to hidden
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Round 5");
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Last submission");
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Last turn");
    await wrapper.find('[data-testid="history-collapse"]').trigger("click");
    expect(wrapper.emitted("update:hideLog")).to.deep.equal([[true]]);
    wrapper.destroy();
  });

  it("omits last submission when there is no earlier submission checkpoint", () => {
    const { wrapper, vm, recentIndex } = mountedActiveHistory(0);
    expect(wrapper.find('[data-testid="history-scope-label"]').text()).to.equal("Last turn");
    expect(wrapper.find('[data-testid="history-footer-expand"]').text()).to.include("Round 5");
    expect(
      vm.history.filter((entry) => entry.moveIndex !== undefined).every((entry) => entry.moveIndex >= recentIndex)
    ).to.equal(true);
    wrapper.destroy();
  });

  it("combines actor, round, turn, action and building filters without losing replay targets", async () => {
    const { wrapper, vm, engine, store } = mountedActiveHistory(0);
    await wrapper.find('[data-testid="history-filter-toggle"]').trigger("click");
    expect(wrapper.find('[data-testid="history-filters"]').exists()).to.equal(true);
    const target = vm.fullHistory.find(
      (entry) => entry.round === 2 && entry.moveIndex != null && /^\S+ build m /.test(entry.move)
    );
    expect(target).to.exist;
    const seat = engine.players.findIndex((player) => player.faction === target.faction);
    await wrapper.find(`[data-history-seat="${seat}"]`).setChecked();
    // Selecting an older round automatically expands range so filtered results appear immediately.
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
    await wrapper.find('[data-testid="history-reset-filters"]').trigger("click");
    expect(vm.filterCount).to.equal(0);
    wrapper.destroy();
  });

  it("shows compact empty state with expand shortcut and keeps select keyboard events out of h/y shortcuts", async () => {
    const { wrapper, vm } = mountedActiveHistory(0);
    await wrapper.find('[data-testid="history-filter-toggle"]').trigger("click");
    await wrapper.find('[data-testid="history-action"]').setValue("setup");
    expect(wrapper.find('[role="status"]').text()).to.include("No moves match.");
    await wrapper.find('[data-testid="history-action"]').trigger("keydown", { key: "y" });
    expect(vm.currentStep.kind).to.equal("turn");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "y" }));
    await wrapper.vm.$nextTick();
    expect(vm.currentStep.kind).to.equal("all");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "y" }));
    await wrapper.vm.$nextTick();
    expect(vm.currentStep.kind).to.equal("turn");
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
    expect(vm.formatMove("firaks special 4pw. endturn (0/4/2/0 ⇒ 0/0/6/0)")).to.equal(
      "firaks special 4pw. (0/4/2/0 ⇒ 0/0/6/0)"
    );
    expect(vm.formatMove("terrans up nav. endturn")).to.equal("terrans up nav.");
    expect(vm.formatMove("ivits action power6. build m 1A5. (1/0/5/0 ⇒ 4/0/2/0)")).to.equal(
      "ivits action 3pw>1step. build m 1A5. (1/0/5/0 ⇒ 4/0/2/0)"
    );
    expect(vm.formatMove("xenos pass booster-lostfleet-deep")).to.equal("xenos pass (3c/ds→2vp)");
    expect(vm.formatMove("xenos spaceshipAction eclipse credit at IS7")).to.equal("xenos Eclipse (6c>ast m) at IS7");
    expect(vm.formatSource("power1")).to.equal("7pw>3k");
    expect(vm.formatSource("booster-lostfleet-instant")).to.equal("2pw/=>gaia");
  });
});
