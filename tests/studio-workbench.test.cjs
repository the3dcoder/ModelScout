const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { EventEmitter } = require("node:events");
const { registerStudio } = require("../app/studio/index.cjs");
const { checkGlb } = require("../app/studio/meshy.cjs");
const { hashFile } = require("../app/files.cjs");
const { fixture } = require("./helpers.cjs");
const { makeWorkspace, collection } = require("./studio-fixtures.cjs");

async function startup() {
  const root = await fixture("studio-workbench");
  const folder = await makeWorkspace(root);
  const api = {},
    destinations = [],
    opened = [];
  const win = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    webContents: { send: () => {} },
  });
  registerStudio({
    handle: (key, fn) => (api[key] = fn),
    win,
    dialog: {
      showOpenDialog: async (_win, options) => {
        const chosen = options.title.startsWith("Select")
          ? folder
          : destinations.shift();
        return { canceled: !chosen, filePaths: chosen ? [chosen] : [] };
      },
    },
    shell: { openExternal: (url) => opened.push(url) },
    userData: path.join(root, "profile"),
    requireIdle: () => {},
    openAIKey: () => "",
  });
  const project = await api.studioRead(null);
  return { root, folder, api, project, destinations, opened };
}
const fitInput = (id, kind = "stand", values = {}) => ({
  id,
  kind,
  values,
  color: "#205080",
});
test("switching applications scopes artwork, provenance and the active export token", async () => {
  const { root, folder, api, project, destinations } = await startup();
  assert.equal(project.title, "Pulse Steps");
  assert.equal(project.apps.length, 2);
  assert.equal(project.candidates.length, 1);
  assert.ok(project.candidates[0].url.startsWith("data:image/svg+xml"));
  assert.doesNotMatch(
    JSON.stringify(project.apps),
    /data:image|NeverIncludeFakeSecrets|appiconfg/,
  );
  assert.doesNotMatch(JSON.stringify(project.candidates), /Watch/);
  const original = await api.studioFit(fitInput(project.id));
  await assert.rejects(
    api.studioChooseApp(project.id, "missing"),
    /Select an app/,
  );
  const other = await api.studioChooseApp(project.id, project.apps[1].id);
  assert.notEqual(other.id, project.id);
  assert.equal(other.domain, "watches");
  assert.equal(other.candidates.length, 1);
  assert.match(other.candidates[0].path, /Watch/);
  await assert.rejects(api.studioFit(fitInput(project.id)), /Reopen/);
  await assert.rejects(api.studioExport(original.id), /current preview/);
  const model = await api.studioFit(
    fitInput(other.id, "capsule", { gap: 0.15 }),
  );
  destinations.push(folder, root);
  await assert.rejects(api.studioExport(model.id), /outside/);
  const receipt = await api.studioExport(model.id);
  const design = JSON.parse(
    await fs.readFile(path.join(receipt.directory, "design.json"), "utf8"),
  );
  assert.equal(design.project, "Pulse Watch");
  assert.equal(design.applicationRoot, "Fit/Watch");
  assert.equal(design.kind, "capsule-fit");
  assert.equal(design.calibration.measurement, "radial");
  assert.equal(design.calibration.clearancesMm[0], 0.15);
  assert.doesNotMatch(
    JSON.stringify(design),
    /Pulse Steps|artwork|NeverIncludeFakeSecrets/,
  );
});

test("fit-test worker builds distinct, valid samples and refuses unsupported kinds and invalid measurements", async () => {
  const {
    root,
    api,
    project: { id },
    destinations,
  } = await startup();
  await assert.rejects(api.studioFit(fitInput(id, "tag")), /stand or capsule/);
  await assert.rejects(
    api.studioFit(fitInput(id, "stand", { gap: 0 })),
    /clearance/,
  );
  await assert.rejects(
    api.studioBuild({ ...fitInput(id), fit: true }),
    /artwork/,
  );
  for (const [kind, values] of [
    ["stand", { angle: 30, gap: 0.5 }],
    ["stand", { angle: 0, gap: 0.12 }],
    ["capsule", { bore: 65, gap: 0.8 }],
  ]) {
    const model = await api.studioFit(fitInput(id, kind, values));
    assert.equal(model.kind, kind + "-fit");
    assert.equal(model.parts.length, 4);
    assert.equal(new Set(model.gaps).size, 3);
    assert.ok(model.gaps.includes(values.gap));
    assert.deepEqual(
      model.gaps,
      model.gaps.toSorted((a, b) => a - b),
    );
    checkGlb(Buffer.from(model.glb));
    assert.equal(await api.studioExport(model.id), null);
    destinations.push(root);
    const result = await api.studioExport(model.id);
    const receipt = JSON.parse(
      await fs.readFile(path.join(result.directory, "design.json"), "utf8"),
    );
    assert.equal(receipt.parts.length, 4);
    assert.deepEqual(receipt.calibration.clearancesMm, model.gaps);
    assert.equal(receipt.previewTiltDegrees, values.angle);
    assert.equal(
      result.files.filter((file) => file.name.endsWith(".stl")).length,
      4,
    );
    for (const file of result.files)
      assert.equal(
        await hashFile(path.join(result.directory, file.name)),
        file.sha256,
      );
  }
});

test("only reviewed research references for the active app can open in a browser", async (t) => {
  const { api, project, opened } = await startup();
  const url = "https://example.org/measure";
  t.mock.method(global, "fetch", async (_, init) => {
    const research = !!JSON.parse(init.body).tools;
    return Response.json({
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: research ? "Test source." : JSON.stringify(collection),
              annotations: research
                ? [{ type: "url_citation", url, start_index: 0, end_index: 12 }]
                : [],
            },
          ],
        },
      ],
    });
  });
  api.studioKey("openai", "test-key");
  const result = await api.studioConcepts({
    id: project.id,
    provider: "openai",
    search: true,
    brief: "Measure a printed object.",
  });
  assert.ok(result.sources.includes(url));
  assert.deepEqual(opened, []);
  await assert.rejects(
    api.studioReference(project.id, "file:///not-a-source"),
    /reference/,
  );
  await assert.rejects(
    api.studioReference(project.id, "https://example.org/other"),
    /reference/,
  );
  await api.studioReference(project.id, url);
  assert.deepEqual(opened, [url]);
  const other = await api.studioChooseApp(project.id, project.apps[1].id);
  await assert.rejects(api.studioReference(other.id, url), /reference/);
  const first = await api.studioChooseApp(other.id, project.appId);
  await api.studioReference(first.id, url);
  assert.deepEqual(opened, [url, url]);
  const fresh = await api.studioRead(null);
  await assert.rejects(api.studioReference(fresh.id, url), /reference/);
});
