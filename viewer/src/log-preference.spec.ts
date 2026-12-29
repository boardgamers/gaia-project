import { expect } from "chai";
import { afterEach, vi } from "vitest";
import { makeStore } from "./store";

const key = "gaia-hide-log";

describe("move log visibility preference", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(key);
  });

  it("defaults to open and remembers both collapsing and reopening in fresh stores", async () => {
    window.localStorage.removeItem(key);
    const store = makeStore();
    expect(store.state.preferences.hideLog).to.equal(false);
    await store.dispatch("updateHideLog", true);
    expect(makeStore().state.preferences.hideLog).to.equal(true);
    store.commit("preferences", { sound: false });
    expect(store.state.preferences.hideLog).to.equal(true);
    await store.dispatch("updateHideLog", false);
    expect(makeStore().state.preferences.hideLog).to.equal(false);
  });

  it("ignores invalid stored values", () => {
    window.localStorage.setItem(key, "invalid");
    expect(makeStore().state.preferences.hideLog).to.equal(false);
  });

  it("still toggles when browser storage is unavailable", async () => {
    const getItem = window.localStorage.getItem.bind(window.localStorage);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation((name) => {
      if (name === key) throw new Error("Storage denied");
      return getItem(name);
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage denied");
    });
    const store = makeStore();
    expect(store.state.preferences.hideLog).to.equal(false);
    await store.dispatch("updateHideLog", true);
    expect(store.state.preferences.hideLog).to.equal(true);
    await store.dispatch("updateHideLog", false);
    expect(store.state.preferences.hideLog).to.equal(false);
  });
});
