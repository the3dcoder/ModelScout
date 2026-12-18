const { _electron: electron } = require("playwright");
const { fixture } = require("./helpers.cjs");
const { makeProject } = require("./studio-fixtures.cjs");
const { collection } = require("./studio-plan-fixture.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

(async () => {
  const root = await fixture("studio-guided");
  console.log("Guided Studio evidence", root);
  const source = await makeProject(root);
  const asset = path.join(source, "monsters", "Moss sprite.svg");
  await fs.mkdir(path.dirname(asset));
  await fs.writeFile(
    asset,
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="white"/><path fill="#127182" d="M30 3L40 20L56 29L37 48L32 60L3 30Z"/></svg>',
    { flag: "wx" },
  );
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
  const page = await app.firstWindow(),
    errors = [];
  const screen = (name) =>
    page.screenshot({ path: path.join(root, name + ".png") });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const panel = page.locator(".studio-panel[open]");
  const size = (w, h) =>
    app.evaluate(
      ({ BrowserWindow }, [w, h]) =>
        BrowserWindow.getAllWindows()[0].setSize(w, h),
      [w, h],
    );
  const fits = async (selector) =>
    assert.equal(
      await page
        .locator(selector)
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      true,
      selector,
    );
  const link = "https://cachepal.com/pal/" + "a".repeat(32);
  const portrait = async () => {
    await button("Game artwork").click();
    await label("Public profile URL").fill(link);
    await button("Load public profile").click();
    await label("Artwork crop").waitFor();
    await label("Subject name").fill("Moss");
    await label("Zoom percent").fill("115");
    await label("Artwork crop").press("ArrowLeft");
    await button("Reset crop").click();
    assert.equal(await label("Center X").inputValue(), "16");
    await screen("crop");
    await button("Use artwork").click();
    await page.getByText("Outline ready for review").waitFor();
  };
  const gallery = async () => {
    await panel
      .getByText("6 of 6 saved in History")
      .waitFor({ timeout: 85000 });
    await panel.locator(".stage-actions").waitFor();
    assert.equal(await panel.locator(".scout-pairs img").count(), 6);
    assert.equal(await panel.locator(".scout-pairs button:enabled").count(), 6);
  };
  try {
    page.setDefaultTimeout(14000);
    page.on("pageerror", (e) => errors.push(e.message));
    await button("Project studio").waitFor();
    await page.route(/^https?:\/\//, (route) => {
      errors.push("Unexpected renderer request");
      return route.abort();
    });
    await app.evaluate(
      ({ dialog }, { source, asset, link, plans }) => {
        dialog.showOpenDialog = async (_w, opts) => ({
          canceled: false,
          filePaths: [opts.title === "Select artwork" ? asset : source],
        });
        global.calls = [];
        global.fetch = async (url, opts) => {
          const script = "https://cachepal.com/v/123456789abc/fixture.js";
          if (url === link)
            return new Response(
              '<!doctype html><div id="pal-home"><canvas class="pal-canvas" width="32" height="32"></canvas></div><script src="' +
                script +
                '"></script>',
              { headers: { "Content-Type": "text/html" } },
            );
          if (url === script)
            return new Response(
              [
                'const c=document.querySelector("canvas").getContext("2d");',
                'c.fillStyle="#143347";for(const [x,y,w,h] of [[5,9,22,13],[6,4,5,5],[21,4,5,5],[7,22,18,4],[8,26,4,3],[20,26,4,3],[3,14,2,6],[27,14,2,6]]) c.fillRect(x,y,w,h);',
                'c.fillStyle="#57b3a8";c.fillRect(7,11,18,9);c.fillRect(9,20,14,4);',
                'c.fillStyle="#ffe0a4";c.fillRect(7,5,3,4);c.fillRect(22,5,3,4);c.fillRect(14,16,4,2);',
                "c.clearRect(10,13,2,3);c.clearRect(20,13,2,3);",
              ].join(""),
              { headers: { "Content-Type": "text/javascript" } },
            );
          if (url === "https://api.meshy.ai/openapi/v2/image-to-3d") {
            global.calls.push(JSON.parse(opts.body));
            return Response.json({
              id: "fixture-image-sculpt",
              status: "PENDING",
              progress: 5,
            });
          }
          if (url === "https://api.openai.com/v1/responses") {
            const body = JSON.parse(opts.body);
            global.calls.push(body);
            const text = body.tools
              ? "Check the grip dimensions."
              : JSON.stringify(plans[body.text.format.name]);
            return Response.json({
              status: "completed",
              output: [
                { type: "message", content: [{ type: "output_text", text }] },
              ],
            });
          }
          global.calls.push("unplanned request");
          throw Error("No live services.");
        };
      },
      {
        source,
        asset,
        link,
        plans: {
          collection_draft: collection(false, "fieldkit", true),
          collection_refinement: collection(true, "fieldkit", true),
        },
      },
    );
    await size(1390, 890);
    await button("Project studio").click();
    await portrait();
    await screen("workspace");
    await button("Guided design").click();
    assert.equal(
      await page
        .getByRole("combobox", { name: "Collection style", exact: true })
        .inputValue(),
      "game",
    );
    assert.equal(
      await page
        .getByRole("combobox", { name: "Project companion", exact: true })
        .inputValue(),
      "dock",
    );
    assert.equal(
      await page
        .getByRole("combobox", { name: "Planning service", exact: true })
        .inputValue(),
      "local",
    );
    await screen("brief");
    await button("Prepare plan").click();
    const height = label("Promotional Silhouette height");
    await height.waitFor();
    await height.fill("142");
    assert.ok(await button("Build six models").isDisabled());
    await height.fill("74");
    await button("Back to brief").click();
    await label("Planning brief").fill("An alternative brief.");
    await button("Resume previous plan").click();
    assert.equal(await height.inputValue(), "74");
    const rail = panel.locator(".plan-rail > button");
    assert.equal(await rail.count(), 3);
    await rail.nth(1).click();
    assert.equal(await label("Functional family").inputValue(), "dock");
    await label("Functional family").selectOption("tray");
    await button("Reset pair").click();
    assert.equal(await label("Functional family").inputValue(), "dock");
    await rail.first().click();
    await screen("review");
    await size(1024, 700);
    await fits(".guided-plan");
    await screen("compact");
    await size(1390, 890);
    await button("Build six models").click();
    await gallery();
    await screen("collection");
    await button("Review plan").click();
    assert.equal(await height.inputValue(), "74");
    await button("Build six models").waitFor();
    await button("Close Guided design").click();
    await button("View collection").click();
    await gallery();
    await button("Edit model").click();
    await page
      .locator('.studio-center [data-model="figurine"] .stage-actions')
      .waitFor();
    await screen("standee");
    const traceStats = await page.getByText(/character-standee ·/).innerText();
    await button("Sculpt").click();
    await label("meshy session key").fill("fixture-only-key");
    await button("Set").click();
    await page.getByText("Session key set").first().waitFor();
    await page
      .getByRole("combobox", { name: "Sculpture source", exact: true })
      .selectOption("image");
    const approved = await page
      .getByAltText("Artwork to send to Meshy")
      .getAttribute("src");
    assert.equal(
      Buffer.from(approved.split(",")[1], "base64").readUInt32BE(16),
      768,
    );
    assert.ok(await button("Start Meshy generation").isDisabled());
    assert.deepEqual(await app.evaluate(() => global.calls), []);
    await label("I reviewed the image and credit use").check();
    await button("Start Meshy generation").click();
    await page.getByText("PENDING · 5%").waitFor();
    const calls = await app.evaluate(() => global.calls);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].image_url, approved);
    assert.ok(!JSON.stringify(calls[0]).includes("fixture-only-key"));
    await button("Change project").click();
    await portrait();
    await button("History").click();
    await label("Sets only").check();
    await button("Reopen set").click();
    await gallery();
    await button("Edit model").click();
    await page
      .locator('.studio-center [data-model="figurine"] .stage-actions')
      .waitFor();
    assert.equal(
      await page.getByText(/character-standee ·/).innerText(),
      traceStats,
    );
    await label("Silhouette height").fill("80");
    await button("Guided design").click();
    await button("Prepare plan").click();
    await button("Build six models").click();
    await button("Keep editing").click();
    await button("Close Guided design").click();
    assert.equal(await label("Silhouette height").inputValue(), "80");
    await button("Change project").click();
    await button("Open folder").click();
    await page.getByText("Outline ready for review").waitFor();
    await button("Game artwork").click();
    await label("Find project artwork").fill("mOSS spRite");
    assert.equal(await label("Project image").locator("option").count(), 2);
    await label("Project image").selectOption({ index: 1 });
    await button("Load project image").click();
    await page.getByText("Center in source pixels (64 × 64).").waitFor();
    assert.equal(await label("Public profile URL").inputValue(), "");
    await label("Remove background").check();
    await screen("picker");
    await button("Use artwork").click();
    await page.getByText("Outline ready for review").waitFor();
    await button("Guided design").click();
    assert.equal(
      await page
        .getByRole("combobox", { name: "Collection style", exact: true })
        .inputValue(),
      "game",
    );
    await page
      .getByRole("combobox", { name: "Planning service" })
      .selectOption("openai");
    await panel.getByLabel("openai session key").fill("fixture-provider-key");
    await panel.getByRole("button", { name: "Set", exact: true }).click();
    await panel.getByText("Session key set").waitFor();
    await label("Research public references").check();
    await label("Send the displayed artwork with the draft").check();
    await button("Send for planning").click();
    await panel.getByText("Revised workshop set with taller relief.").waitFor();
    const planned = await app.evaluate(() => global.calls.slice(1));
    assert.equal(planned.length, 3);
    assert.deepEqual(
      planned.map((b) => b.input[0].content.length),
      [1, 2, 1],
    );
    assert.doesNotMatch(
      JSON.stringify(planned),
      /LocalOnly|fixture-provider-key|Moss sprite\.svg/,
    );
    assert.equal(await label("Promotional Raised detail").inputValue(), "1.4");
    await button("Back to brief").click();
    await button("Resume previous plan").click();
    await button("Close Guided design").click();
    await button("Change project").click();
    await button("Game artwork").click();
    await button("Choose image").click();
    await label("Artwork crop").waitFor();
    await label("Remove background").check();
    await button("Use artwork").click();
    await page.getByText("Outline ready for review").waitFor();
    assert.equal(await app.evaluate(() => global.calls.length), 4);
    assert.deepEqual(errors, []);
    console.log(
      "Profile, crop, plan, local build, image handoff, history replay and repository picker passed",
    );
  } catch (e) {
    await screen("failure");
    console.error(
      (
        await page
          .locator(".studio-dialog")
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(-1200),
      errors,
    );
    throw e;
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
