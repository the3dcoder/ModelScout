const { _electron: electron } = require("playwright");
const { fixture } = require("./helpers.cjs");
const { makeProject, collection } = require("./studio-fixtures.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

(async () => {
  const root = await fixture("studio-desktop"),
    source = await makeProject(root),
    fitness = await makeProject(root, true);
  const out = path.join(root, "out");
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
  const screen = async (label) =>
    page.screenshot({ path: path.join(root, label + ".png") });
  console.log("Studio evidence", root);
  try {
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    // Replace every external service before opening the studio. No key, sign-in or network is needed.
    await app.evaluate(
      ({ dialog, shell }, { source, fitness, out, collection, artwork }) => {
        global.references = [];
        shell.openExternal = async (url) => {
          global.references.push(url);
        };
        const projects = [source, fitness];
        dialog.showOpenDialog = async (_win, options) => ({
          canceled: false,
          filePaths: [
            options.title === "Select artwork"
              ? artwork
              : options.title.startsWith("Select")
                ? projects.shift()
                : out,
          ],
        });
        global.calls = [];
        global.fetch = async (url, init) => {
          const host = new URL(url).hostname;
          const data = init.body ? JSON.parse(init.body) : {};
          global.calls.push({ host, data, method: init.method });
          if (host === "api.openai.com")
            return Response.json({
              output: [
                {
                  content: [
                    {
                      type: "output_text",
                      text: data.tools
                        ? "Research summary with a trail theme."
                        : JSON.stringify(collection),
                      annotations: data.tools
                        ? [
                            {
                              type: "url_citation",
                              url: "https://example.org/trail",
                              start_index: 0,
                              end_index: 16,
                            },
                          ]
                        : [],
                    },
                  ],
                },
              ],
            });
          if (host === "api.anthropic.com")
            return Response.json({
              content: [
                {
                  type: "text",
                  text: data.output_config
                    ? JSON.stringify(collection)
                    : "Rendered compass reads clearly.",
                },
              ],
            });
          if (host === "api.meshy.ai") {
            const create = init.method === "POST";
            return Response.json({
              id: "fixture-1234",
              status: create ? "PENDING" : "SUCCEEDED",
              progress: create ? 0 : 100,
              output: create
                ? {}
                : { model_urls: { glb: "https://assets.meshy.ai/sample.glb" } },
            });
          }
          if (host === "assets.meshy.ai")
            return new Response(Buffer.from(global.sample, "base64"));
          throw new Error("Unexpected external service.");
        };
      },
      {
        source,
        fitness,
        out,
        collection,
        artwork: path.join(source, "appicon.svg"),
      },
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    const studio = page.getByRole("dialog", { name: "Project studio" });
    const label = (name) => studio.getByLabel(name);
    const setKey = async (provider) => {
      await label(provider + " session key").fill("test-session");
      await studio.getByRole("button", { name: "Set", exact: true }).click();
      await studio
        .locator(".studio-key:visible")
        .getByText("Session key set")
        .waitFor();
    };
    const waitForPreview = async (kind) => {
      await studio
        .locator('[data-model="' + kind + '"] .stage-actions')
        .waitFor();
      assert.equal(await button("Export set").isEnabled(), true);
    };
    await button("Project studio").click();
    await button("Open folder").waitFor();
    await screen("start");
    await button("Open folder").click();
    await studio.getByText("Outline ready for review").waitFor();
    assert.equal(await label("Project type").inputValue(), "trails");
    assert.match(await label("Brief to send").inputValue(), /Trail Loom/);
    assert.equal(await label("Emblem").inputValue(), "0");
    await button("Choose artwork").click();
    await studio
      .locator('option[value="1"]')
      .first()
      .waitFor({ state: "attached" });
    assert.equal(await label("Emblem").inputValue(), "1");
    await label("Emblem").selectOption("0");
    await screen("review");
    await button("Build local previews").click();
    await waitForPreview("token");
    await button("View from above").click();
    await button("Reset camera").click();
    await screen("token");
    await studio.getByRole("button", { name: /Hidden log capsule/ }).click();
    await waitForPreview("capsule");
    await label("Inside depth").fill("63");
    assert.equal(await button("Export set").count(), 0);
    await button("Update 3D preview").click();
    await waitForPreview("capsule");
    await screen("capsule");
    await button("Export set").click();
    await studio.getByText("5 verified files").waitFor();
    const folder = path.join(out, (await fs.readdir(out))[0]);
    const design = JSON.parse(
      await fs.readFile(path.join(folder, "design.json"), "utf8"),
    );
    assert.equal(design.measurementsMm.depth, 63);
    assert.equal(design.parts.length, 2);
    assert.ok((await fs.stat(path.join(folder, "preview.png"))).size > 3000);
    const sample = await fs.readFile(
      path.join(folder, "capsule.glb"),
      "base64",
    );
    await app.evaluate((_electron, data) => {
      global.sample = data;
    }, sample);
    assert.equal(await app.evaluate(() => global.calls.length), 0);
    await button("Design").click();
    await label("Design service").selectOption("openai");
    await setKey("openai");
    const generate = button("Send & generate models");
    assert.equal(await label("Design service").inputValue(), "openai");
    await generate.click();
    await studio.getByRole("button", { name: /Ridgeline badge/ }).waitFor();
    await waitForPreview("token");
    await button("Design").click();
    await studio.getByText("References · 1").click();
    assert.deepEqual(await app.evaluate(() => global.references), []);
    await button(
      "Open reference in browser · https://example.org/trail",
    ).click();
    assert.deepEqual(await app.evaluate(() => global.references), [
      "https://example.org/trail",
    ]);
    await button("Dimensions").click();
    await label("Emblem").selectOption("custom");
    await button("Update 3D preview").click();
    await waitForPreview("token");
    await label("Emblem").selectOption("0");
    await button("Design").click();
    await label("Design service").selectOption("claude");
    await setKey("claude");
    await label("Research public references first").uncheck();
    await label("Include selected artwork").uncheck();
    assert.equal(await label("Design service").inputValue(), "claude");
    await generate.click();
    await waitForPreview("token");
    await button("Review render").click();
    await label("Review question").fill("Check the compass silhouette.");
    assert.equal(await app.evaluate(() => global.calls.length), 3);
    assert.equal(await label("Design service").inputValue(), "claude");
    await button("Send render for review").click();
    await studio
      .getByRole("note")
      .getByText("Rendered compass reads clearly.")
      .waitFor();
    await screen("render-review");
    await button("Back to brief").click();
    await button("Sculpt").click();
    await setKey("meshy");
    const submit = button("Start Meshy generation");
    assert.equal(await submit.isDisabled(), true);
    await label("I reviewed the prompt and credit use").check();
    await label("Prompt to send").fill(
      "A mountain, a river, and a trail marker.",
    );
    assert.equal(await submit.isDisabled(), true);
    await label("I reviewed the prompt and credit use").check();
    await submit.click();
    await studio.getByText("PENDING · 0%").waitFor();
    assert.equal(await submit.isDisabled(), true);
    await button("Check task").click();
    await button("Preview sculpture").click();
    await waitForPreview("sculpture");
    await button("Export set").click();
    await studio.getByText("3 verified files").waitFor();
    const calls = await app.evaluate(() => global.calls);
    assert.deepEqual(
      calls.map((c) => c.host),
      [
        "api.openai.com",
        "api.openai.com",
        "api.anthropic.com",
        "api.anthropic.com",
        "api.meshy.ai",
        "api.meshy.ai",
        "assets.meshy.ai",
      ],
    );
    assert.doesNotMatch(
      JSON.stringify(calls),
      /LocalOnly|appicon.svg|README.md|test-session/,
    );
    assert.equal(calls[0].data.tools[0].type, "web_search");
    assert.equal(calls[0].data.input[0].content.length, 1);
    assert.equal(calls[1].data.input[0].content[1].type, "input_image");
    assert.equal(calls[1].data.text.format.strict, true);
    assert.deepEqual(
      calls[1].data.text.format.schema,
      calls[2].data.output_config.format.schema,
    );
    assert.match(calls[1].data.input[0].content[0].text, /Research summary/);
    assert.equal(calls[2].data.messages[0].content.length, 1);
    assert.equal(calls[2].data.tools, undefined);
    assert.equal(calls[3].data.messages[0].content[1].type, "image");
    assert.equal(calls[3].data.tools, undefined);
    assert.match(
      calls[3].data.messages[0].content[0].text,
      /Check the compass/,
    );
    assert.equal(
      calls[4].data.prompt,
      "A mountain, a river, and a trail marker.",
    );
    assert.equal(calls[5].method, "GET");
    await button("Change project").click();
    await button("Open folder").click();
    await studio.getByText("Outline ready for review").waitFor();
    assert.equal(await label("Project type").inputValue(), "fitness");
    await label("Emblem").selectOption("initials");
    await button("Build local previews").click();
    await waitForPreview("plate");
    await screen("fitness");
    await studio.getByRole("button", { name: /phone stand/i }).click();
    await waitForPreview("stand");
    await screen("stand");
    for (const mode of ["portrait", "landscape"]) {
      await label("Phone fit guide").selectOption(mode);
      await studio.locator(".stage-actions").waitFor();
      await studio.getByText(/Phone guide ·/).waitFor();
      assert.equal(await button("Export set").isDisabled(), true);
      await screen(mode);
    }
    await label("Phone thickness").fill("16");
    await studio.getByText(/Case fills or exceeds/).waitFor();
    await label("Phone fit guide").selectOption("off");
    await waitForPreview("stand");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        ?.setSize(1000, 680),
    );
    await label("Preview tilt from vertical").selectOption("30");
    await button("Update 3D preview").click();
    await waitForPreview("stand");
    assert.ok(
      await studio.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await screen("small");
    await button("Close project studio").click();
    await page.getByLabel("Scan mode", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log("Project studio desktop checks passed");
  } catch (e) {
    console.error(
      "Studio state:",
      (
        await page
          .locator("dialog")
          .innerText({ timeout: 1000 })
          .catch(() => "no dialog")
      ).slice(0, 1150),
      errors,
    );
    await screen("failure");
    throw e;
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
