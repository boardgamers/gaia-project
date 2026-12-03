import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

// Run after engine build + both viewer packages. Exercise the actual IIFEs with external Vue 2,
// including a real queued plan, returning to the game, filters, and a narrow dark layout.
const require = createRequire(import.meta.url);
const { default: Engine } = require("../../engine/dist/index.js");
const wrapper = require("../../engine/dist/wrapper.js");
const setup = Engine.parseMoves(`
init 2 randomSeed
p1 faction terrans
p2 faction nevlas
terrans build m -1x2
nevlas build m -1x0
nevlas build m 0x-4
terrans build m -4x-1
nevlas booster booster7
terrans booster booster3
`);
let state = new Engine(setup);
state.players[1].data.knowledge = 8;
state = wrapper.move(
  state,
  {
    type: "premoves",
    requestId: "history-smoke",
    moves: ["nevlas up nav.", "nevlas up gaia."],
    revision: 0,
    round: 1,
    turn: 0,
  },
  1
);
state = wrapper.move(state, "terrans build ts -1x2.", 0);
state = wrapper.move(state, "terrans pass booster8", 0);
const submittedState = JSON.parse(JSON.stringify(wrapper.stripSecret(state, 1)));
let packageDirectory = new URL("../dist/package/", import.meta.url);
const files = {
  "/vue.js": require.resolve("vue/dist/vue.min.js"),
  "/bootstrap.js": require.resolve("bootstrap-vue/dist/bootstrap-vue.min.js"),
  "/viewer.js": fileURLToPath(new URL("../dist/package/viewer.umd.js", import.meta.url)),
  "/viewer.css": fileURLToPath(new URL("../dist/package/viewer.css", import.meta.url)),
};
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/") {
      res.setHeader("Content-Type", "text/html");
      res.end(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/viewer.css"><div id="app"></div><script src="/vue.js"></script><script src="/bootstrap.js"></script><script src="/viewer.js"></script>'
      );
      return;
    }
    const path =
      files[req.url] ??
      (/^\/[\w-]+\.(json|jpg)$/.test(req.url) ? fileURLToPath(new URL(req.url.slice(1), packageDirectory)) : undefined);
    if (!path) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      req.url.endsWith(".css")
        ? "text/css"
        : req.url.endsWith(".js")
          ? "text/javascript"
          : req.url.endsWith(".json")
            ? "application/json"
            : "image/jpeg"
    );
    res.end(await readFile(path));
  } catch (error) {
    res.statusCode = 500;
    res.end(String(error));
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
try {
  for (const variant of ["viewer", "old-ui"]) {
    packageDirectory = new URL(`../../${variant}/dist/package/`, import.meta.url);
    files["/viewer.js"] = fileURLToPath(new URL(`${variant}.umd.js`, packageDirectory));
    files["/viewer.css"] = fileURLToPath(new URL(`${variant}.css`, packageDirectory));
    for (const width of [1400, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.evaluate(
        ({ state, dark }) => {
          window.host = window.gaiaViewer.launch("#app");
          host.emit("preferences", { sound: false });
          host.emit("theme", { dark });
          host.emit("player", { index: 1 });
          host.emit("state", state);
        },
        { state: submittedState, dark: width < 500 }
      );
      const panel = page.locator(".history-panel:visible");
      await panel.waitFor();
      const range = panel.locator('[data-testid="history-scope"]');
      assert.match(await range.innerText(), /Since my last submission/);
      const indices = () =>
        panel
          .locator("tr[data-history-move-index]")
          .evaluateAll((rows) =>
            [...new Set(rows.map((row) => Number(row.dataset.historyMoveIndex)))].sort((a, b) => a - b)
          );
      const expected = state.moveHistory.slice(setup.length).map((_, i) => setup.length + i);
      assert.deepEqual(await indices(), expected, "all own automated moves and intervening opponents since submission");
      await page.evaluate((state) => host.emit("state", state), submittedState);
      assert.deepEqual(await indices(), expected, "refresh does not advance the window");

      await panel.locator("summary").click();
      await panel.locator('[data-history-seat="1"]').check();
      await panel.locator('[data-testid="history-action"]').selectOption("research");
      const ownResearch = state.moveHistory.flatMap((move, i) =>
        i >= setup.length && move.startsWith("nevlas up ") ? [i] : []
      );
      assert.deepEqual(await indices(), ownResearch, "player plus action filters compose with the submission interval");
      await panel.getByRole("button", { name: "Reset filters" }).click();
      await range.selectOption("all");
      await panel.locator('[data-testid="history-round"]').selectOption("0");
      await panel.locator('[data-testid="history-action"]').selectOption("build");
      await panel.locator('[data-testid="history-building"]').selectOption("m");
      assert.deepEqual(await indices(), [3, 4, 5, 6], "mine filter excludes upgrades and preserves original indices");
      await panel.locator('[data-testid="history-turn"]').selectOption("0.2");
      assert.ok((await indices()).length < 4, "turn filter narrows the original log turns");
      await panel.locator('[data-testid="history-turn"]').selectOption("");
      await panel.locator('[data-testid="history-round"]').selectOption("1");
      await panel.getByRole("status").waitFor();
      assert.equal((await indices()).length, 0, "empty result is explicit");

      // Return to the useful catch-up view for screenshots.
      await panel.getByRole("button", { name: "Reset filters" }).click();
      await range.selectOption("recent");
      await panel.scrollIntoViewIfNeeded();
      assert.ok(
        await panel.evaluate((node) => node.getBoundingClientRect().width <= window.innerWidth),
        "controls fit the viewport"
      );
      if (process.env.HISTORY_SCREENSHOTS)
        await panel.screenshot({ path: `/tmp/gaia-history-${variant}-${width}.png` });
      await page.evaluate(() => host.emit("preferences", { sound: false, locale: "fr" }));
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="history-scope"]')?.textContent.includes("Depuis mon dernier envoi")
      );
      assert.equal(await range.inputValue(), "recent", "translation does not alter action identifiers");
      assert.deepEqual(errors, [], "no runtime errors");
      await page.close();
    }
  }
  console.log(
    "Both viewers passed history browser checks: submission catch-up, refresh, composable filters, empty results, desktop/mobile, dark mode and French."
  );
} finally {
  await browser.close();
  server.close();
}
