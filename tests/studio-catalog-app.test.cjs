const { _electron: electron } = require("playwright");
const { fixture } = require("./helpers.cjs");
const { version } = require("../package.json");
const path = require("node:path");
const assert = require("node:assert/strict");
(async () => {
  const root = await fixture("studio-catalog");
  const env = { ...process.env, SCOUT_TEST_DATA: root };
  delete env.ELECTRON_RUN_AS_NODE;

  const app = await electron.launch(
    process.env.SCOUT_PACKAGED
      ? {
          executablePath: path.resolve(
            "release",
            version,
            "win-unpacked/Model Scout.exe",
          ),
          env,
          args: [],
        }
      : { args: [path.resolve(".")], env },
  );
  let current = "Start";
  console.log(root);
  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.name));
    p.setDefaultTimeout(40000);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const label = (name) => p.getByLabel(name, { exact: true });
    const panel = p.locator(".studio-panel[open]");

    await app.evaluate(({ BrowserWindow, dialog }, out) => {
      BrowserWindow.getAllWindows()[0].setSize(1520, 960);
      dialog.showOpenDialog = async (_w, { title }) => {
        if (title === "Create a new model set here")
          return { filePaths: [out] };
        if (title === "Open a fit test design.json")
          return { filePaths: [globalThis.testClearanceFile] };
        throw Error("unexpected dialog");
      };
    }, root);
    const screen = async (name) =>
      p.screenshot({ path: path.join(root, name + ".png") });
    const btn = (name) => p.getByRole("button", { name, exact: true });
    const preview = async (kind) => {
      await p
        .locator('.studio-center [data-model="' + kind + '"] .stage-actions')
        .waitFor({ timeout: 14000 });
      await p.locator(".studio-export .primary:enabled").waitFor();
      assert.equal(await p.getByRole("alert").count(), 0);
    };
    const exportModel = async (kind) => {
      await click("Export set");
      await btn("Show files").waitFor();
      const folder = await btn("Show files").getAttribute("title");
      const receipt = JSON.parse(
        require("node:fs").readFileSync(path.join(folder, "design.json")),
      );
      assert.equal(receipt.kind, kind);
      assert.equal(path.dirname(folder), root);
      console.log(
        "EXPORTED",
        kind,
        path.basename(folder),
        receipt.parts.map((p) => p.triangles).join("/"),
        receipt.figureColors,
        receipt.files.length,
      );
      await screen(kind + "-saved");
      return receipt;
    };
    await click("Project studio");
    await click("Print catalog");
    await p.waitForFunction(() =>
      [...document.querySelectorAll(".print-catalog img")].every(
        (img) => img.naturalWidth === 640,
      ),
    );
    await screen("gallery");
    const { catalog } = require("../app/studio/catalog.mjs");
    const { designs } = require("../app/studio/designs.cjs");
    for (const kind of [
      "stumpcache",
      "counter",
      "wraps",
      "screwcache",
      "rockcache",
      "arcanist",
      "pal",
    ]) {
      current = kind;
      await panel
        .getByRole("button", { name: designs[kind].title, exact: true })
        .click();
      await screen(kind + "-card");
      await click("Build in Studio");
      await preview(kind);
      if (catalog[kind].parts > 1) {
        await click("Show assembled");
        await btn("Print layout").waitFor();
        await p.locator(".studio-export .primary:enabled").waitFor();
      }
      const result = await exportModel(kind);
      assert.equal(result.files.length, catalog[kind].parts + 3);
      if (kind === "rockcache") {
        await click("Preview fit test");
        await preview(kind + "-fit");
        const gauge = await exportModel(kind + "-fit");
        assert.equal(gauge.files.length, 6);
        await app.evaluate(
          (_, file) => {
            globalThis.testClearanceFile = file;
          },
          path.join(
            await btn("Show files").getAttribute("title"),
            "design.json",
          ),
        );
        await click("Back to full model");
        await preview(kind);
        await click("Open fit test");
        await preview(kind + "-fit");
        await p.getByText("Saved measurements").waitFor();
        const buttons = p
          .getByRole("group", { name: "Test clearances" })
          .getByRole("button");
        await buttons.nth(2).click();
        await click("Apply to full model");
        await preview(kind);
        assert.equal(
          await label("Radial thread clearance").inputValue(),
          "0.45",
        );
      }
      await screen(kind + "-result");
      await click("Change project");
      await click("Print catalog");
    }

    assert.deepEqual(errors, []);
  } catch (e) {
    const p = await app.firstWindow();
    console.log(
      "Check failed",
      current,
      e.message.slice(0, 230),
      (await p.getByRole("alert").allTextContents()).join(",").slice(0, 200),
    );
    await p.screenshot({ path: path.join(root, "error.png") });
    process.exitCode = 1;
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.log(e.message);
  process.exitCode = 1;
});
