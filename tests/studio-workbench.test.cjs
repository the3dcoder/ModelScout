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
  assert.throws(() => api.studioClose(project.id), /Reopen/);
  api.studioClose(other.id);
  await assert.rejects(api.studioExport(model.id), /current preview/);
  await assert.rejects(api.studioChooseApp(other.id, project.appId), /Reopen/);
  assert.throws(() => api.studioReveal(), /Export a design/);
});

test("fit-test worker builds distinct, valid samples and refuses unsupported kinds and invalid measurements", async () => {
  const {
    root,
    api,
    project: { id },
    destinations,
  } = await startup();
  await assert.rejects(
    api.studioFit(fitInput(id, "tag")),
    /stand, capsule or field kit/,
  );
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
    ["fieldkit", { pencilLength: 123, gap: 0.35 }],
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

test("repeated sample previews keep both full models available for export", async () => {
  const { api, root, project, destinations } = await startup();
  const art = Uint8Array.from({ length: 192 ** 2 }, (_, i) =>
    Math.abs((i % 192) - 96) + Math.abs(Math.floor(i / 192) - 96) < 60
      ? 255
      : 0,
  );
  const full = (kind, keep) =>
    api.studioBuild({
      ...fitInput(project.id, kind),
      art,
      motif: "classic",
      keep,
    });
  const badge = await full("plate", []);
  const stand = await full("stand", [badge.id]);
  const keep = [badge.id, stand.id];
  let first;
  for (let i = 0; i < 11; i++) {
    const sample = await api.studioFit({
      ...fitInput(project.id, "stand", { angle: (i % 4) * 10 }),
      keep,
    });
    first ??= sample.id;
  }
  destinations.push(root, root);
  for (const id of keep)
    assert.ok((await api.studioExport(id)).files.length >= 3);
  await assert.rejects(api.studioExport(first), /current preview/);
});

test("reopening calibration restores only checked measurements and optional print notes", async () => {
  const { api, project, root, destinations } = await startup();
  const input = fitInput(project.id, "stand", {
    angle: 20,
    width: 119,
    slot: 14.5,
  });
  const original = await api.studioFit(input);
  await assert.rejects(
    api.studioExport(original.id, undefined, { notes: "A".repeat(501) }),
    /settings notes/,
  );
  const setup = {
    printer: "Printer A",
    material: "PETG",
    notes: "0.20 mm\n3 walls",
  };
  destinations.push(root);
  const exportResult = await api.studioExport(original.id, undefined, {
    ...setup,
    path: "Ignored field",
  });
  assert.match(
    path.basename(exportResult.directory),
    /^Pulse-Steps-stand-fit-\d{4}-\d{2}-\d{2}-[a-f0-9]{10}$/,
  );
  const receiptFile = path.join(exportResult.directory, "design.json");
  const saved = JSON.parse(await fs.readFile(receiptFile, "utf8"));
  assert.deepEqual(saved.calibration.setup, setup);
  api.studioClose(project.id);
  const fresh = await api.studioRead(null);
  const other = await api.studioChooseApp(fresh.id, fresh.apps[1].id);
  const open = async (file, kind = "stand") => {
    destinations.push(file);
    return api.studioOpenFit(
      fitInput(other.id, kind, { angle: 0, width: 105 }),
    );
  };
  assert.equal(await open(null), null);
  await assert.rejects(open(receiptFile, "capsule"), /Workout phone stand/);
  const restored = await open(receiptFile);
  assert.deepEqual(restored.setup, setup);
  assert.deepEqual(restored.values, original.values);
  assert.deepEqual(restored.gaps, original.gaps);
  destinations.push(root);
  const repeated = await api.studioExport(restored.id);
  const second = JSON.parse(
    await fs.readFile(path.join(repeated.directory, "design.json"), "utf8"),
  );
  assert.equal(second.project, other.title);
  assert.equal(second.applicationRoot, other.root);
  assert.deepEqual(second.calibration.setup, setup);
  assert.deepEqual(second.parts, saved.parts);
  const cases = [
    ["malformed", "{broken", /Could not read/],
    ["oversized", " ".repeat(65537), /64 KiB/],
    ["model", { kind: "stand" }, /fit test/],
    ["unknown", { version: 2 }, /fit test/],
    ["angle", { previewTiltDegrees: 45 }, /degrees/],
    [
      "range",
      { measurementsMm: { ...saved.measurementsMm, slot: 99 } },
      /slot/,
    ],
    [
      "extra",
      {
        measurementsMm: {
          ...saved.measurementsMm,
          url: "https:\/\/example.org",
        },
      },
      /Unsupported/,
    ],
    ["absent", { measurementsMm: {} }, /measurements/],
    [
      "bogus",
      { calibration: { ...saved.calibration, clearancesMm: [0.1, 0.2, 0.3] } },
      /clearances/,
    ],
    [
      "setup",
      {
        calibration: { ...saved.calibration, setup: { printer: ["invalid"] } },
      },
      /printer/,
    ],
  ];
  for (const [name, change, message] of cases) {
    const file = path.join(root, name + ".json");
    await fs.writeFile(
      file,
      typeof change === "string"
        ? change
        : JSON.stringify({ ...saved, ...change }),
      { flag: "wx" },
    );
    await assert.rejects(open(file), message);
  }
  const capsule = await api.studioFit(
    fitInput(other.id, "capsule", { bore: 21, gap: 0.365 }),
  );
  destinations.push(root);
  const exported = await api.studioExport(capsule.id);
  const loaded = await open(
    path.join(exported.directory, "design.json"),
    "capsule",
  );
  assert.deepEqual(loaded.values, capsule.values);
  assert.equal(loaded.setup, undefined);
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
