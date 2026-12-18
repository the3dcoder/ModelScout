const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { create } = require("tar-reader");
const { makeProject, collection } = require("./studio-fixtures.cjs");
const { fixture } = require("./helpers.cjs");
const { hashFile } = require("../app/files.cjs");
const { repositoryName, visitSnapshot } = require("../app/studio/github.cjs");
const { analyze, inventory } = require("../app/studio/project.cjs");
const {
  generateConcepts,
  reviewDesigns,
} = require("../app/studio/providers.cjs");
const { designs, pairs, parameters } = require("../app/studio/designs.cjs");
const { createParts } = require("../app/studio/solids.cjs");
const { buildModel, saveSet } = require("../app/studio/models.cjs");
const { checkGlb, meshyTask, downloadGlb } = require("../app/studio/meshy.cjs");

const signal = new AbortController().signal;
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=";
const art = Uint8Array.from({ length: 192 * 192 }, (_, i) => {
  const x = (i % 192) - 96,
    y = Math.floor(i / 192) - 96;
  return (x * x + y * y < 75 ** 2 && x * x + y * y > 58 ** 2) ||
    Math.abs(x) + Math.abs(y) < 45
    ? 255
    : 0;
});
const input = (kind, values = {}) => ({
  kind,
  art,
  values,
  color: "#007a65",
  motif: "classic",
});

test("GitHub snapshots and folders use the same read-only evidence filters", async () => {
  assert.equal(
    repositoryName("https://github.com/studio/Example.git"),
    "studio/Example",
  );
  for (const value of [
    "--help",
    "notgithub.com/name/project",
    "org/..",
    "abc/x/other",
    "org/repo?token=123",
    "org/repo#branch",
  ])
    assert.throws(() => repositoryName(value));
  const dir = await fixture("studio-reader");
  const folder = await makeProject(dir);
  await fs.mkdir(path.join(folder, "node_modules"));
  await fs.writeFile(path.join(folder, "node_modules", "game.md"), "phaser");
  const inv = inventory();
  await visitSnapshot(create({ gzip: true, cwd: dir }, ["Trail"]), inv, signal);
  const remote = inv.result({ name: "studio/project" });
  const local = await analyze({ folder }, signal);
  for (const project of [remote, local]) {
    assert.equal(project.title, "Trail Loom");
    assert.deepEqual(project.colors, ["#156757"]);
    assert.equal(project.domain, "trails");
    assert.equal(project.candidates[0].path, "appicon.svg");
    assert.ok(project.workflows.includes("field logbook"));
    assert.equal(project.counts.documents, 1);
    assert.equal(project.counts.code, 3);
    assert.equal(project.skipped["sensitive or generated files"], 1);
    assert.doesNotMatch(JSON.stringify(project), /LocalOnly|phaser/);
  }
  assert.equal(remote.skipped["build or dependency files"], 1);
  assert.equal(local.skipped["excluded folders"], 1);
  assert.equal(inv.plan("../wrong.md", 2), undefined);
  assert.equal(inv.plan("folder/client.key", 20), undefined);
  assert.equal(inv.plan("large.md", 3 * 1024 ** 2), undefined);
  await assert.rejects(analyze({ folder }, AbortSignal.abort()), /abort/i);
});
test("review rejects unrecognized, unsafe and out-of-range model instructions", () => {
  assert.equal(
    reviewDesigns(JSON.stringify(collection)).concepts[0].values.diameter,
    70,
  );
  for (const bad of [
    { kind: "constructor" },
    { kind: "stand" },
    { values: { diameter: 500 } },
    { values: { script: "command" } },
    {
      mark: [
        [
          [1, 1],
          [2, 2],
          [4, 150],
        ],
      ],
    },
    { motif: "untrusted" },
  ]) {
    const draft = structuredClone(collection);
    Object.assign(draft.concepts[0], bad);
    assert.throws(() => reviewDesigns(JSON.stringify(draft)));
  }
  assert.throws(() => parameters("stand", { angle: 12 }), /degrees/);
  assert.throws(() => parameters("stand", { slot: "15" }), /Case slot/);
  assert.throws(() => reviewDesigns("invalid response"));
});
test("Codex simulation separates research from the attached art and keeps files isolated", async () => {
  const root = await fixture("studio-codex"),
    userData = path.join(root, "studio");
  const calls = [];
  const pass = async (input) => {
    calls.push(input);
    return input.search
      ? {
          body: "Mock findings",
          sources: ["https://example.org/one", "javascript:bad()"],
        }
      : { body: JSON.stringify(collection) };
  };
  const result = await generateConcepts(
    { provider: "codex", brief: "A cache and badge", search: true, image: png },
    { pass, userData, signal },
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[0].imageFile, undefined);
  assert.equal(calls[0].image, undefined);
  assert.match(calls[1].prompt, /Mock findings/);
  assert.equal(calls[1].search, false);
  assert.equal(path.dirname(calls[1].folder), userData);
  assert.equal(await fs.readFile(calls[1].imageFile, "base64"), png.slice(22));
  assert.equal(result.sources.length, 2);
  await assert.rejects(
    generateConcepts({ provider: "claude", brief: "A trail kit" }, { signal }),
    /key/,
  );
});
test("Meshy task tracking rejects unexpected hosts, external textures and mismatched jobs", async (t) => {
  const responses = [
    { id: "task-123", status: "PENDING" },
    { id: "wrong-123" },
    {
      id: "task-123",
      status: "SUCCEEDED",
      progress: 100,
      output: { model_urls: { glb: "https://unapproved.invalid/demo.glb" } },
    },
  ];
  const calls = [];
  t.mock.method(global, "fetch", async (url, init) => {
    calls.push({ url, init });
    return Response.json(responses.shift());
  });
  await assert.rejects(meshyTask({ id: "../../other" }, "test", signal));
  await assert.rejects(meshyTask({ prompt: "" }, "test", signal));
  const { id } = await meshyTask(
    { prompt: "Sculpt a mountain" },
    "test",
    signal,
  );
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.redirect, "error");
  await assert.rejects(meshyTask({ id }, "test", signal), /Unexpected/);
  const result = await meshyTask({ id }, "test", signal);
  await assert.rejects(downloadGlb(result.download, signal), /host/);
  assert.equal(calls.length, 3);
  const meta = JSON.stringify({
    meshes: [{}],
    images: [{ uri: "https://example.org/image.png" }],
  });
  const glb = Buffer.alloc(20 + meta.length);
  glb.write("glTF");
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(meta.length, 12);
  glb.write("JSON", 16);
  glb.write(meta, 20);
  assert.throws(() => checkGlb(glb), /embedded/);
});
test("all project types pair the two goals, every family makes checked printable solids at its range limits", async () => {
  for (const pair of Object.values(pairs))
    assert.deepEqual(
      pair.map((k) => designs[k].goal),
      ["Promotional", "Functional"],
    );
  for (const [kind, d] of Object.entries(designs)) {
    for (const bound of ["min", "max"]) {
      const measurements = Object.fromEntries(
        Object.entries(d.fields).map(([k, f]) => [
          k,
          f.options ? f.options.at(bound === "max" ? -1 : 0) : f[bound],
        ]),
      );
      const model = await buildModel(input(kind, measurements));
      checkGlb(Buffer.from(model.glb));
      assert.equal(
        model.parts.length,
        kind === "counter"
          ? 3
          : [
                "stand",
                "capsule",
                "fieldkit",
                "screwcache",
                "stumpcache",
                "rockcache",
                "wraps",
              ].includes(kind)
            ? 2
            : 1,
      );
      for (const p of model.parts) {
        assert.ok(p.volume > 0);
        assert.equal(p.buffer.byteLength, 84 + p.triangles * 50);
        assert.ok(p.dimensions.every((n) => n > 0));
      }
    }
  }
  await assert.rejects(
    buildModel({ ...input("plate"), art: new Uint8Array(192 * 192) }),
    /empty/,
  );
});
test("stand tabs fit every indexed angle and clear the base along the insertion path", async () => {
  const kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
  for (const angle of [0, 10, 20, 30]) {
    for (const width of [86, 108, 135]) {
      const {
        parts: [base, cradle],
      } = createParts(
        kernel,
        "stand",
        { angle, width, slot: 23, gap: 0.12 },
        art,
      );
      const rad = (angle * Math.PI) / 180;
      assert.equal(cradle.rotation, 90 - angle);
      const assembled = cradle.shape
        .rotate([cradle.rotation, 0, 0])
        .translate(...cradle.offset);
      for (const lift of [0, 3, 7, 12]) {
        const step = assembled.translate(
          0,
          lift * Math.sin(rad),
          lift * Math.cos(rad),
        );
        const overlap = step.intersect(base.shape).volume();
        assert.ok(
          Math.abs(overlap) < 1e-4,
          "overlap " +
            overlap +
            " at " +
            angle +
            "°, width " +
            width +
            ", lift " +
            lift,
        );
      }
      assert.ok(Math.abs(cradle.shape.boundingBox().min[2]) < 0.001);
    }
  }
});
test("reviewed exports keep verified sets separate and never write into the selected project", async () => {
  const root = await fixture("studio-export"),
    folder = await makeProject(root);
  const model = await buildModel(input("capsule", { depth: 43, gap: 0.4 }));
  const plan = {
    kind: "capsule",
    folder,
    model,
    description: { project: "Trail Loom" },
  };
  await assert.rejects(saveSet(folder, plan, png), /outside/);
  const first = await saveSet(root, plan, png),
    second = await saveSet(root, plan, png);
  assert.notEqual(first.directory, second.directory);
  assert.match(
    path.basename(first.directory),
    /^Trail-Loom-capsule-\d{4}-\d{2}-\d{2}-[a-f0-9]{10}$/,
  );
  const named = await saveSet(
    root,
    { ...plan, description: { project: "../../C:\\沿途:Trail*?|. /logo" } },
    png,
  );
  assert.equal(path.dirname(named.directory), root);
  assert.match(path.basename(named.directory), /^C-沿途-Trail-logo-capsule-/);
  for (const file of first.files)
    assert.equal(
      await hashFile(path.join(first.directory, file.name)),
      file.sha256,
    );
  const receipt = JSON.parse(
    await fs.readFile(path.join(first.directory, "design.json")),
  );
  assert.equal(receipt.measurementsMm.depth, 43);
  assert.equal(receipt.files.length, 4);
  assert.deepEqual(
    receipt.parts.map((p) => p.name),
    ["body", "cap"],
  );
  assert.ok(!JSON.stringify(receipt).includes(root));
});
