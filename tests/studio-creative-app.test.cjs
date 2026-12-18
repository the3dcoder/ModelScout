const { _electron: electron } = require("playwright");
const { fixture } = require("./helpers.cjs");
const { makeWorkspace } = require("./studio-fixtures.cjs");
const { creativeDirections } = require("../app/studio/directions.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

(async () => {
  const root = await fixture("studio-creative");
  console.log("Creative Studio evidence", root);
  const source = await makeWorkspace(root),
    out = path.join(root, "exports");
  await fs.mkdir(out);
  const env = { ...process.env, SCOUT_TEST_DATA: path.join(root, "profile") };
  delete env.ELECTRON_RUN_AS_NODE;
  let hash, width;
  for (const restart of [false, true]) {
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
    const page = await app.firstWindow(),
      errors = [];
    const screen = (name) =>
      page.screenshot({ path: path.join(root, name + ".png") });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const label = (name) => page.getByLabel(name, { exact: true });
    const panel = page.locator(".studio-panel[open]");
    const waitPreview = async (kind) => {
      await page
        .locator('.studio-center [data-model="' + kind + '"] .stage-actions')
        .waitFor();
      await page.locator(".studio-export .primary:enabled").waitFor();
    };
    const save = async (title, note) => {
      await button("Save revision").click();
      await label("Revision name").fill(title);
      await label("Notes (optional)").fill(note);
      await button("Save new revision").click();
      await panel.waitFor({ state: "detached" });
    };
    const exportCrest = async () => {
      await button("Export set").click();
      const folder = await button("Show files").getAttribute("title");
      const receipt = JSON.parse(
        await fs.readFile(path.join(folder, "design.json"), "utf8"),
      );
      assert.equal(receipt.kind, "crest");
      assert.ok(receipt.outline.length >= 6);
      assert.equal(receipt.measurementsMm.width, Number(width));
      return receipt.files.find((f) => f.name.endsWith(".stl")).sha256;
    };
    const history = async () => {
      await button("History").click();
      await panel.locator("article").first().waitFor();
    };
    const row = (name) =>
      panel
        .locator("article")
        .filter({ has: page.getByRole("heading", { name }) });
    try {
      page.setDefaultTimeout(25000);
      page.on("pageerror", (e) => errors.push(e.message));
      await button("Project studio").waitFor();
      await app.evaluate(
        ({ dialog, BrowserWindow }, { source, out }) => {
          dialog.showOpenDialog = async (_w, opts) => ({
            canceled: false,
            filePaths: [opts.title.startsWith("Select") ? source : out],
          });
          global.calls = [];
          global.fetch = async () => {
            global.calls.push("unexpected network");
            throw new Error("No services in this check.");
          };
          BrowserWindow.getAllWindows()[0].setSize(1390, 890);
        },
        { source, out },
      );
      await button("Project studio").click();
      await button("Open folder").click();
      await page.getByText("Outline ready for review").waitFor();
      if (!restart) {
        await button("Explore shapes").click();
        await panel
          .getByRole("button", { name: "Generate six more" })
          .waitFor();
        await panel
          .locator("button:enabled")
          .filter({ hasText: "Generate six more" })
          .waitFor({ timeout: 90000 });
        assert.equal(
          await panel.locator("[role=alert]").count(),
          0,
          await panel.innerText(),
        );
        await panel
          .getByText("6 of 6 saved in History")
          .waitFor({ timeout: 90000 });
        await panel.locator(".stage-actions").waitFor();
        const cards = panel.locator(".scout-pairs button");
        assert.equal(await cards.count(), 6);
        assert.equal(await cards.locator("img").count(), 6);
        assert.equal(
          new Set(
            await cards
              .locator("img")
              .evaluateAll((imgs) => imgs.map((i) => i.src)),
          ).size,
          6,
        );
        await screen("collection");
        for (const [i, kind] of [
          "crest",
          "caddy",
          "crest",
          "stand",
          "crest",
          "caddy",
        ].entries()) {
          await cards.nth(i).click();
          await panel
            .locator('[data-model="' + kind + '"] .stage-actions')
            .waitFor();
          if (i === 3) await screen("domain-pair");
        }
        await cards.first().click();
        await button("Edit model").click();
        await waitPreview("crest");
        width = await label("Crest width").inputValue();
        await save("First silhouette", "Ready for an initial print");
        hash = await exportCrest();
        await button("Edit outline").click();
        const point = button("Outline point 1");
        const x = await label("Point X").inputValue();
        await label("Point X").fill("101");
        await panel.getByTestId("outline-error").waitFor();
        assert.ok(await button("Apply outline").isDisabled());
        await button("Reset outline").click();
        assert.equal(await label("Point X").inputValue(), x);
        assert.ok(await button("Apply outline").isDisabled());
        await point.focus();
        await point.press(Number(x) < 50 ? "ArrowRight" : "ArrowLeft");
        assert.notEqual(await label("Point X").inputValue(), x);
        await button("Reset outline").click();
        const node = await point.boundingBox();
        const cx = node.x + node.width / 2,
          cy = node.y + node.height / 2;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.move(cx + (Number(x) < 50 ? 7 : -7), cy, { steps: 4 });
        await page.mouse.up();
        assert.notEqual(await label("Point X").inputValue(), x);
        const together = label("Apply to both");
        assert.equal(await together.isChecked(), false);
        await together.check();
        await screen("outline");
        await button("Apply outline").click();
        await panel.waitFor({ state: "detached" });
        await waitPreview("crest");
        assert.notEqual(await exportCrest(), hash);
        const checkPair = await fs.readdir(
          path.join(root, "profile", "studio", "revisions"),
        );
        const recordPath = path.join(
          root,
          "profile",
          "studio",
          "revisions",
          checkPair[0],
        );
        const saved = await Promise.all(
          (await fs.readdir(recordPath))
            .filter((f) => f.endsWith(".json"))
            .map(async (f) =>
              JSON.parse(await fs.readFile(path.join(recordPath, f), "utf8")),
            ),
        );
        const updated = saved
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 2);
        assert.deepEqual(
          updated.map((r) => r.concept.kind),
          ["caddy", "crest"],
        );
        assert.deepEqual(
          updated[0].concept.outline,
          updated[1].concept.outline,
        );
        assert.ok(updated.every((r) => r.parent));
        assert.notEqual(updated[0].parent, updated[1].parent);
        await label("Crest width").fill("124");
        assert.equal(await button("Save revision").isDisabled(), true);
        await label("Base color").fill("#b64d21");
        await button("Update 3D preview").click();
        await waitPreview("crest");
        await save("Wide copper", "Alternate finish");
        await screen("editor");
        await history();
        assert.equal(await panel.locator("article").count(), 11);
        await row("First silhouette").getByRole("checkbox").check();
        await row("Wide copper").getByRole("checkbox").check();
        await screen("history");
        await button("Compare (2/2)").click();
        const views = panel.locator(".stage-actions");
        await views.nth(1).waitFor();
        await views.first().waitFor();
        await panel.getByRole("row", { name: /Crest width.*124 mm/ }).waitFor();
        await panel.getByRole("row", { name: /Base color.*b64d21/ }).waitFor();
        await panel.getByRole("row", { name: /Silhouette/ }).waitFor();
        await screen("compare");
        await views.nth(1).getByRole("button", { name: "Side view" }).click();
        assert.equal(
          await views
            .first()
            .getByRole("button", { name: "Side view" })
            .getAttribute("aria-pressed"),
          "true",
        );
        const canvases = panel.locator("canvas");
        const capture = () => canvases.nth(1).evaluate((c) => c.toDataURL());
        const before = await capture();
        const box = await canvases.first().boundingBox();
        await page.mouse.move(box.x + 90, box.y + 80);
        await page.mouse.down();
        await page.mouse.move(box.x + 150, box.y + 130, { steps: 6 });
        await page.mouse.up();
        assert.notEqual(await capture(), before);
        const afterDrag = await capture();
        await page.mouse.wheel(0, -100);
        await page.waitForFunction(
          (old) =>
            document
              .querySelectorAll(".scout-compare canvas")[1]
              .toDataURL() !== old,
          afterDrag,
        );
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()
            .find((w) => w.isVisible())
            .setSize(1000, 680),
        );
        await page.waitForFunction(() => window.innerWidth <= 1000);
        await screen("compare-compact");
        assert.ok(
          await panel.evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth &&
              el.scrollHeight <= el.clientHeight + 1,
          ),
        );
        await button("Back to history").click();
        await row("First silhouette").getByRole("button").click();
        await waitPreview("crest");
        assert.equal(await label("Crest width").inputValue(), width);
        await screen("working-copy");
        await label("Crest width").fill("103");
        await button("Back to collection").click();
        await button("Keep editing").click();
        assert.equal(await label("Crest width").inputValue(), "103");
        await button("Back to collection").click();
        await button("Leave without saving").click();
        await waitPreview("crest");
        assert.equal(await label("Crest width").inputValue(), "124");
        await button("View collection").click();
        await panel.locator(".stage-actions").waitFor();
        await screen("collection-compact");
        await page.keyboard.press("Escape");
        await panel.waitFor({ state: "detached" });
        await label("Design direction").selectOption("1");
        await page.locator(".studio-concepts button").last().click();
        await waitPreview("stand");
        await label("Phone fit guide").selectOption("landscape");
        await label("Phone width").fill("83");
        await save("Landscape", "Case included");
        await history();
        await row("Landscape").getByRole("button").click();
        await button("Back to collection").waitFor();
        assert.equal(await label("Phone width").inputValue(), "83");
        assert.equal(await label("Phone fit guide").inputValue(), "landscape");
        await button("Back to collection").click();
        await label("Phone fit guide").selectOption("off");
        await waitPreview("stand");
        await label("Emblem").selectOption("initials");
        await button("View collection").click();
        await panel.getByText("0 of 6 saved in History").waitFor();
        assert.equal(
          await panel.locator(".scout-pairs button:enabled").count(),
          0,
        );
        await page.keyboard.press("Escape");
        await label("Emblem").selectOption("0");
        await waitPreview("stand");
        await button("Design").click();
        await label("Refine current model").check();
        assert.ok(await button("Send & refine model").isVisible());
        await page.locator(".studio-concepts button").first().click();
        assert.ok(!(await label("Refine current model").isChecked()));
      } else {
        await history();
        assert.equal(await panel.locator("article").count(), 12);
        await label("Sets only").check();
        assert.equal(await panel.locator("article").count(), 1);
        await screen("saved-set");
        await button("Reopen set").click();
        await panel.getByText("6 of 6 saved in History").waitFor();
        assert.equal(
          await panel.locator(".scout-pairs button:enabled").count(),
          6,
        );
        await button("Edit model").click();
        await waitPreview("crest");
        assert.equal(await exportCrest(), hash);
        await button("Back to collection").click();
        await history();
        assert.equal(await panel.locator("article").count(), 12);
        await label("Filter loaded revisions").fill("initial print");
        assert.equal(await panel.locator("article").count(), 1);
        await row("First silhouette").getByRole("button").click();
        await waitPreview("crest");
        assert.equal(await exportCrest(), hash);
        await save("Branch after restart", "Earlier silhouette preserved");
        await history();
        await row("Branch after restart")
          .getByText(/From First silhouette/)
          .waitFor();
        assert.equal(await panel.locator("article").count(), 13);
        await button("Close Design history").click();
        await button("Back to collection").click();
        await button("Build local previews").click();
        await waitPreview("plate");
        await history();
        assert.equal(await panel.locator("article").count(), 15);
        await button("Close Design history").click();
        await button("Explore shapes").click();
        await button("Stop").click();
        await panel.waitFor({ state: "detached" });
        await page.getByText(/Kept the previous collection/).waitFor();
        await waitPreview("plate");
        await button("Dismiss error").click();
        await button("Explore shapes").click();
        await panel
          .getByText("6 of 6 saved in History")
          .waitFor({ timeout: 60000 });
        const firstOutline = await panel
          .locator(".scout-pairs img")
          .first()
          .getAttribute("src");
        await button("Generate six more").click();
        await panel
          .locator("button:enabled")
          .filter({ hasText: "Generate six more" })
          .waitFor({ timeout: 60000 });
        assert.notEqual(
          await panel.locator(".scout-pairs img").first().getAttribute("src"),
          firstOutline,
        );
        await button("Edit model").click();
        await waitPreview("crest");
        await history();
        assert.equal(await panel.locator("article").count(), 20);
        await button("Load older revisions").click();
        await row("First silhouette").waitFor();
        assert.ok((await panel.locator("article").count()) >= 27);
        await button("Close Design history").click();
        // Exercise an explicit refinement via a simulated Responses transport.
        // Neither comparison, local builds nor replay may contact it.
        assert.deepEqual(await app.evaluate(() => global.calls), []);
        const mock = creativeDirections({
          title: "Practice",
          domain: "fitness",
        })[0];
        mock.concepts[0].title = "Revised crest";
        mock.concepts[0].values.width = 102;
        await app.evaluate((_e, card) => {
          global.fetch = async (url, init) => {
            if (new URL(url).hostname !== "api.openai.com")
              throw Error("Unexpected host");
            global.calls.push(JSON.parse(init.body));
            return Response.json({
              output: [
                {
                  content: [
                    { type: "output_text", text: JSON.stringify(card) },
                  ],
                },
              ],
            });
          };
        }, mock);
        await button("Design").click();
        await label("Design service").selectOption("openai");
        await label("openai session key").fill("test-session");
        await button("Set").click();
        await label("Research public references first").uncheck();
        await label("Include selected artwork").uncheck();
        await label("Refine current model").check();
        await label("Brief to send").fill("Change the width to 102 mm.");
        await button("Send & refine model").click();
        await page
          .locator(".studio-concepts")
          .getByText("Revised crest")
          .waitFor();
        await waitPreview("crest");
        assert.equal(await label("Crest width").inputValue(), "102");
        const requests = await app.evaluate(() => global.calls);
        assert.equal(requests.length, 1);
        const prompt = JSON.stringify(requests[0].input);
        assert.match(prompt, /Current geometry/);
        assert.doesNotMatch(
          prompt,
          /data:image|Ready for an initial print|First silhouette|LocalOnly|private/i,
        );
        await history();
        await row("Revised crest")
          .getByText(/From Emblem contour crest/)
          .waitFor();
        await button("Close Design history").click();
        await button("View collection").click();
        assert.equal(
          await panel.locator(".scout-pairs button:enabled").count(),
          6,
        );
      }
      assert.deepEqual(errors, []);
      if (!restart)
        assert.deepEqual(await app.evaluate(() => global.calls), []);
    } catch (e) {
      await screen(restart ? "failure-restart" : "failure");
      console.error(
        await page
          .locator(".studio-dialog")
          .innerText({ timeout: 1000 })
          .catch(() => ""),
        errors,
      );
      throw e;
    } finally {
      await app.close();
    }
  }
  console.log(
    "Studio creative gallery, linked cameras, revisions and exact STL replay passed",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
