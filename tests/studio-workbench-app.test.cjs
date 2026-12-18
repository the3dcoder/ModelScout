const { _electron: electron } = require("playwright");
const { fixture } = require("./helpers.cjs");
const { makeWorkspace } = require("./studio-fixtures.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

(async () => {
  const root = await fixture("workbench-desktop");
  const source = await makeWorkspace(root);
  const out = path.join(root, "exports");
  await fs.mkdir(out);
  const env = { ...process.env, SCOUT_TEST_DATA: path.join(root, "profile") };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch(
    process.env.SCOUT_PACKAGED
      ? {
          executablePath: path.resolve(
            "release",
            require("../package.json").version,
            "win-unpacked/Model Scout.exe",
          ),
          env,
          args: [],
        }
      : { args: [path.resolve(".")], env },
  );
  const page = await app.firstWindow();
  const errors = [];
  const screen = (label) =>
    page.screenshot({ path: path.join(root, label + ".png") });
  console.log("Workbench evidence", root);
  try {
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(20000);
    await app.evaluate(
      ({ dialog }, { source, out }) => {
        dialog.showOpenDialog = async (_win, options) => ({
          canceled: false,
          filePaths: [
            options.title.startsWith("Select")
              ? source
              : options.title.startsWith("Open a fit")
                ? global.savedFit
                : out,
          ],
        });
        global.calls = [];
        global.fetch = async (url, init) => {
          global.calls.push(init.method);
          if (new URL(url).hostname !== "api.meshy.ai")
            throw new Error("Unexpected external service");
          if (init.method === "POST")
            return new Response("Temporary outage", { status: 503 });
          return Response.json({
            id: "fixture-1234",
            status: "PENDING",
            progress: 8,
          });
        };
      },
      { source, out },
    );
    const studio = page.getByRole("dialog", { name: "Project studio" });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const label = (name) => studio.getByLabel(name, { exact: true });
    const preview = async (kind) => {
      await studio
        .locator('[data-model="' + kind + '"] .stage-actions')
        .waitFor();
      await studio
        .locator("button:enabled")
        .filter({ hasText: "Export set" })
        .waitFor();
    };
    const application = async (index, title, domain) => {
      await label("Application").selectOption({ index });
      await studio.getByRole("heading", { name: title, exact: true }).waitFor();
      await studio.getByText("Outline ready for review").waitFor();
      assert.equal(await label("Project type").inputValue(), domain);
      assert.ok((await label("Brief to send").inputValue()).includes(title));
    };
    const exportSet = async (kind, count) => {
      await button("Export set").click();
      await studio.getByText(count + " verified files").waitFor();
      const folder = await button("Show files").getAttribute("title");
      if (kind === "stand-fit")
        await app.evaluate(
          (_e, file) => {
            global.savedFit = file;
          },
          path.join(folder, "design.json"),
        );
      assert.equal(path.dirname(folder), out);
      const receipt = JSON.parse(
        await fs.readFile(path.join(folder, "design.json"), "utf8"),
      );
      assert.equal(receipt.applicationRoot, "Fit");
      assert.equal(receipt.kind, kind);
      assert.ok((await fs.stat(path.join(folder, "preview.png"))).size > 3000);
      return receipt;
    };
    await button("Project studio").click();
    await button("Open folder").click();
    await studio.getByText("Outline ready for review").waitFor();
    assert.equal(await label("Application").locator("option").count(), 2);
    await label("Design service").selectOption("claude");
    await label("Research public references first").uncheck();
    await label("Include selected artwork").uncheck();
    await label("Brief to send").fill(
      "Pulse Steps · Only for this fitness app",
    );
    await application(1, "Pulse Watch", "watches");
    assert.doesNotMatch(
      await label("Brief to send").inputValue(),
      /fitness app/,
    );
    await studio.getByText(/files · View evidence/).click();
    await studio.getByText("Fit/Watch/Info.plist", { exact: true }).waitFor();
    await screen("applications");
    await application(0, "Pulse Steps", "fitness");
    assert.equal(await label("Design service").inputValue(), "claude");
    assert.equal(
      await label("Research public references first").isChecked(),
      false,
    );
    assert.equal(await label("Include selected artwork").isChecked(), false);
    assert.match(
      await label("Brief to send").inputValue(),
      /Only for this fitness app/,
    );
    await button("Build local previews").click();
    await preview("plate");
    await studio.getByRole("button", { name: /phone stand/i }).click();
    await preview("stand");
    await label("Preview tilt from vertical").selectOption("30");
    await button("Preview fit test").click();
    await preview("stand-fit");
    const choices = studio
      .getByRole("group", { name: "Test clearances" })
      .getByRole("button");
    assert.equal(await choices.count(), 3);
    assert.equal(await button("Apply to full model").isEnabled(), false);
    await screen("stand-fit");
    await studio.getByText("Print setup · optional").click();
    await label("Printer").fill("Printer A");
    await label("Material").fill("PLA");
    await label("Settings notes").fill("0.20 layer, 3 walls");
    const sample = await exportSet("stand-fit", 7);
    assert.equal(sample.calibration.setup.notes, "0.20 layer, 3 walls");
    await button("Close project studio").click();
    await button("Project studio").click();
    await button("Open folder").click();
    await studio.getByText("Outline ready for review").waitFor();
    await button("Dimensions").click();
    await label("Model family").selectOption("stand");
    await label("Stand width").fill("115");
    await label("Emblem").selectOption("initials");
    await button("Open fit test").click();
    await preview("stand-fit");
    await studio.getByText("Saved measurements").waitFor();
    assert.equal(await label("Printer").inputValue(), "Printer A");
    assert.equal(await label("Material").inputValue(), "PLA");
    await screen("reopened");
    await button("Back to full model").click();
    assert.equal(await label("Stand width").inputValue(), "115");
    assert.equal(await label("Preview tilt from vertical").inputValue(), "10");
    await button("Open fit test").click();
    await preview("stand-fit");
    await studio.getByText("Print setup · optional").click();
    assert.deepEqual(sample.calibration.clearancesMm, [0.17, 0.22, 0.27]);
    assert.equal(sample.previewTiltDegrees, 30);
    await choices.nth(2).click();
    await button("Apply to full model").click();
    await preview("stand");
    assert.equal(await label("Tab clearance per side").inputValue(), "0.27");
    assert.equal(await label("Preview tilt from vertical").inputValue(), "30");
    const full = await exportSet("stand", 5);
    assert.equal(full.measurementsMm.width, sample.measurementsMm.width);
    assert.equal(full.artwork, "Project initials");
    assert.doesNotMatch(JSON.stringify(full), /Printer A|3 walls/);
    await button("Review render").click();
    const captured = studio.getByAltText("Render to send");
    const currentView = await captured.getAttribute("src");
    await label("Review question").fill("Check for lens obstructions.");
    await label("Capture layout").selectOption("sheet");
    await studio
      .locator(
        'select[aria-label="Capture layout"] option[value="sheet"]:checked',
      )
      .waitFor({ state: "attached" });
    const sheet = await captured.getAttribute("src");
    assert.match(sheet, /^data:image\/png;base64,/);
    assert.notEqual(sheet, currentView);
    const png = Buffer.from(sheet.slice(22), "base64");
    assert.equal(png.readUInt32BE(16), 960);
    assert.equal(png.readUInt32BE(20), 960);
    await fs.writeFile(path.join(root, "sheet.png"), png, { flag: "wx" });
    assert.equal(
      await label("Review question").inputValue(),
      "Check for lens obstructions.",
    );
    await screen("review-sheet");
    await label("Capture layout").selectOption("single");
    assert.notEqual(await captured.getAttribute("src"), sheet);
    await button("Back to brief").click();
    await application(1, "Pulse Watch", "watches");
    await application(0, "Pulse Steps", "fitness");
    assert.equal(await button("Export set").count(), 0);
    await button("Dimensions").click();
    assert.equal(await label("Tab clearance per side").inputValue(), "0.27");
    assert.equal(await label("Preview tilt from vertical").inputValue(), "30");
    assert.equal(full.measurementsMm.gap, 0.27);
    assert.equal(full.calibration, undefined);
    assert.equal(full.previewTiltDegrees, 30);
    assert.deepEqual(full.measurementsMm, {
      ...sample.measurementsMm,
      gap: 0.27,
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        ?.setSize(1000, 680),
    );
    await label("Model family").selectOption("capsule");
    await label("Radial clearance").fill("0.15");
    await button("Preview fit test").click();
    await preview("capsule-fit");
    assert.deepEqual(
      (await choices.allTextContents()).map((t) => t.match(/[\d.]+ mm/)[0]),
      ["0.15 mm", "0.25 mm", "0.35 mm"],
    );
    assert.ok(
      await studio.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await screen("capsule-fit-small");
    await choices.nth(1).click();
    await button("Back to full model").click();
    assert.equal(await label("Radial clearance").inputValue(), "0.15");
    await button("Update 3D preview").click();
    await preview("capsule");
    assert.deepEqual(await app.evaluate(() => global.calls), []);
    await button("Sculpt").click();
    await label("meshy session key").fill("test-session");
    await button("Set").click();
    await studio
      .locator(".studio-key:visible")
      .getByText("Session key set")
      .waitFor();
    const review = label("I reviewed the prompt and credit use");
    const submit = button("Start Meshy generation");
    await review.check();
    await submit.click();
    await studio.getByText(/A task may already be running/).waitFor();
    assert.equal(await review.isChecked(), false);
    await review.check();
    assert.equal(await submit.isDisabled(), true);
    await label("Meshy task ID").fill("fixture-1234");
    await button("Check task").click();
    await studio.getByText("PENDING · 8%").waitFor();
    assert.deepEqual(await app.evaluate(() => global.calls), ["POST", "GET"]);
    assert.deepEqual(errors, []);
    console.log("Studio workbench desktop checks passed");
  } catch (error) {
    await screen("failure");
    console.error(
      (
        await page
          .locator("dialog")
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(-1300),
      errors,
    );
    throw error;
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
