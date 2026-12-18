const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fixture } = require("./helpers.cjs");
const { makeProject } = require("./studio-fixtures.cjs");

(async () => {
  const root = await fixture("studio-engineering");
  console.log("Engineering Studio evidence", root);
  const folders = [await makeProject(root), await makeProject(root, true)];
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
  const screen = (name) =>
    page.screenshot({ path: path.join(root, name + ".png") });
  const studio = page.getByRole("dialog", { name: "Project studio" });
  const panel = page.locator(".studio-panel[open]");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const openProject = async (domain) => {
    await button("Open folder").click();
    await studio.getByText("Outline ready for review").waitFor();
    assert.equal(await label("Project type").inputValue(), domain);
  };
  const preview = async (kind, phone = false) => {
    await studio
      .locator('.studio-center [data-model="' + kind + '"] .stage-actions')
      .waitFor();
    if (phone) {
      await studio.getByText(/Phone guide ·/).waitFor();
      assert.ok(await button("Export set").isDisabled());
    } else await studio.locator(".studio-export .primary:enabled").waitFor();
  };
  const exportSet = async (kind, count) => {
    await button("Export set").click();
    await studio.getByText(count + " verified files").waitFor();
    const folder = await button("Show files").getAttribute("title");
    assert.equal(path.dirname(folder), out);
    const file = path.join(folder, "design.json");
    if (kind === "fieldkit-fit")
      await app.evaluate((_e, file) => {
        global.savedFit = file;
      }, file);
    const receipt = JSON.parse(await fs.readFile(file, "utf8"));
    assert.equal(receipt.kind, kind);
    assert.equal(receipt.files.length, count - 1);
    return receipt;
  };
  try {
    page.setDefaultTimeout(25000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/^https?:\/\//, (route) => {
      errors.push("Unexpected renderer network request.");
      return route.abort();
    });
    await button("Project studio").waitFor();
    await app.evaluate(
      ({ dialog, BrowserWindow }, { folders, out }) => {
        BrowserWindow.getAllWindows()[0].setSize(1400, 920);
        dialog.showOpenDialog = async (_win, { title }) => {
          if (title === "Select a project folder")
            return { filePaths: [folders.shift()] };
          if (title === "Open a fit test design.json")
            return { filePaths: [global.savedFit] };
          if (title === "Create a new model set here")
            return { filePaths: [out] };
          throw new Error("Unexpected file picker.");
        };
        global.calls = 0;
        global.fetch = async () => {
          global.calls++;
          throw new Error("No external services in this check.");
        };
      },
      { folders, out },
    );

    await button("Project studio").click();
    await openProject("trails");
    await button("Guided design").click();
    assert.equal(
      await panel
        .getByRole("combobox", { name: "Planning service" })
        .inputValue(),
      "local",
    );
    assert.equal(
      await panel
        .getByRole("combobox", { name: "Project companion" })
        .inputValue(),
      "fieldkit",
    );
    await label("Design goal").fill(
      "Compact kit. Log length 67 mm, pencil length 84 mm.",
    );
    await button("Prepare plan").click();
    await panel.getByRole("button", { name: /Project pair/ }).click();
    assert.equal(await label("Functional family").inputValue(), "fieldkit");
    assert.equal(
      await label("Functional Rolled log length").inputValue(),
      "67",
    );
    assert.equal(await label("Functional Pencil length").inputValue(), "84");
    await label("Functional Pencil length").fill("86");
    await screen("kit-plan");
    await button("Build six models").click();
    await panel
      .getByText("6 of 6 saved in History")
      .waitFor({ timeout: 90000 });
    await panel
      .locator('.scout-pairs button[title="Field log and pencil kit"]')
      .click();
    await panel.locator('[data-model="fieldkit"] .stage-actions').waitFor();
    await button("Edit model").click();
    await preview("fieldkit");
    await studio.getByText(/field-tray ·/).waitFor();
    await studio.getByText(/slip-lid ·/).waitFor();
    assert.equal(await label("Pencil length").inputValue(), "86");
    await studio.getByText(/wells are 69 and 88 mm/).waitFor();
    await screen("kit");

    await button("Preview fit test").click();
    await preview("fieldkit-fit");
    const choices = studio
      .getByRole("group", { name: "Test clearances" })
      .getByRole("button");
    assert.equal(await choices.count(), 3);
    assert.ok(await button("Apply to full model").isDisabled());
    await screen("kit-fit");
    await studio.getByText("Print setup · optional").click();
    await label("Material").fill("PLA");
    const sample = await exportSet("fieldkit-fit", 7);
    assert.equal(sample.calibration.measurement, "per side");
    assert.deepEqual(sample.calibration.clearancesMm, [0.25, 0.35, 0.45]);
    assert.equal(sample.measurementsMm.logLength, 67);
    assert.equal(sample.measurementsMm.pencilLength, 86);
    await button("Back to full model").click();
    await label("Pencil length").fill("135");
    await button("Open fit test").click();
    await preview("fieldkit-fit");
    await studio.getByText("Saved measurements").waitFor();
    assert.equal(await label("Material").inputValue(), "PLA");
    await choices.nth(2).click();
    await button("Apply to full model").click();
    await preview("fieldkit");
    assert.equal(await label("Pencil length").inputValue(), "86");
    assert.equal(await label("Lid clearance per side").inputValue(), "0.45");
    await studio.getByText(/0\.45 mm lid gap/).waitFor();
    const kit = await exportSet("fieldkit", 5);
    assert.deepEqual(
      kit.parts.map((part) => part.name),
      ["field-tray", "slip-lid"],
    );
    assert.deepEqual(kit.measurementsMm, {
      ...sample.measurementsMm,
      gap: 0.45,
    });

    await button("Change project").click();
    await openProject("fitness");
    await button("Build local previews").click();
    await preview("plate");
    await studio.getByRole("button", { name: /phone stand/i }).click();
    await preview("stand");
    await label("Preview tilt from vertical").selectOption("20");
    await label("Phone fit guide").selectOption("portrait");
    await label("Phone width").fill("81");
    await label("Phone height").fill("162");
    await label("Phone thickness").fill("24");
    await studio.getByText(/exceed the 23 mm maximum slot/).waitFor();
    assert.equal(await button("Apply phone fit").count(), 0);
    await label("Phone thickness").fill("13.2");
    await label("Spare space (mm)").fill("1.2");
    for (const [mode, width, support] of [
      ["portrait", "97", "54"],
      ["landscape", "135", "34"],
    ]) {
      await label("Phone fit guide").selectOption(mode);
      await button("Apply phone fit").click();
      assert.equal(await button("Export set").count(), 0);
      assert.equal(await label("Stand width").inputValue(), width);
      assert.equal(await label("Support above seat").inputValue(), support);
      assert.equal(await label("Case slot").inputValue(), "14.5");
      assert.equal(
        await label("Preview tilt from vertical").inputValue(),
        "20",
      );
      await button("Update 3D preview").click();
      await preview("stand", true);
      await studio.getByText("indexed-base · " + width + " × 140").waitFor();
      assert.ok(await button("Apply phone fit").isDisabled());
      const fit = studio.locator(".studio-fit");
      await fit.evaluate((el) => el.scrollIntoView({ block: "center" }));
      assert.ok(
        await fit.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await screen("phone-" + mode);
    }
    await studio.getByText("Repeat this setup").click();
    await studio.getByText(/20° row, 73 mm from the front/).waitFor();
    await label("Phone fit guide").selectOption("off");
    await preview("stand");
    const stand = await exportSet("stand", 5);
    assert.equal(stand.previewTiltDegrees, 20);
    assert.equal(stand.measurementsMm.slot, 14.5);
    assert.equal(stand.measurementsMm.width, 135);
    assert.equal(stand.measurementsMm.back, 34);
    assert.equal(await app.evaluate(() => global.calls), 0);
    assert.deepEqual(errors, []);
    console.log("Studio engineering desktop checks passed");
  } catch (error) {
    await screen("failure");
    console.error(
      (
        await page
          .locator("dialog[open]")
          .last()
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(-1400),
      errors,
    );
    throw error;
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
