const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./helpers.cjs");
const { image } = require("./studio-fixtures.cjs");
const { inventory } = require("../app/studio/project.cjs");
const { artworkEndpoint } = require("../app/studio/github.cjs");
const { parameters } = require("../app/studio/designs.cjs");
const {
  buildModel,
  readFitTest,
  saveSet,
} = require("../app/studio/models.cjs");
const {
  listRevisions,
  readRevision,
  saveRevision,
} = require("../app/studio/revisions.cjs");
const path = require("node:path");
const fs = require("node:fs/promises");
const signal = new AbortController().signal;
test("project image lookup pins the reviewed commit and encodes each filename component", () => {
  const origin = { name: "Example/Fixture", revision: "a".repeat(40) };
  assert.equal(
    artworkEndpoint(origin, "hero/snow #2.png"),
    "repos/Example/Fixture/contents/hero/snow%20%232.png?ref=" +
      origin.revision,
  );
  for (const bad of [
    "../hero.png",
    "/hero.png",
    "hero\\item.jpg",
    "hero/./unsafe.jpg",
  ])
    assert.throws(() => artworkEndpoint(origin, bad));
  assert.throws(() =>
    artworkEndpoint({ ...origin, revision: "HEAD" }, "art/mark.png"),
  );
});
const art = Uint8Array.from({ length: 192 ** 2 }, (_, i) => {
  const x = i % 192,
    y = Math.floor(i / 192);
  return (x >= 58 &&
    x < 137 &&
    y > 44 &&
    y < 158 &&
    !(x >= 111 && x < 121 && y > 80 && y < 90)) ||
    (x >= 75 && x < 107 && y > 10 && y < 30)
    ? 255
    : 0;
});
test("standees connect a floating item and reproduce their silhouettes at scale", async () => {
  const params = { kind: "figurine", color: "#123456", motif: "classic", art };
  const small = await buildModel({ ...params, values: { height: 40 } });
  const large = await buildModel({ ...params, values: { height: 80 } });
  assert.equal(large.parts.length, 1);
  assert.equal(large.parts[0].name, "character-standee");
  assert.ok(
    Math.abs(large.parts[0].dimensions[2] - small.parts[0].dimensions[2] - 40) <
      0.2,
  );
  const detail = Uint8Array.from(art, (v, i) =>
    i % 192 >= 90 && i % 192 < 99 && i > 103 * 192 && i < 119 * 192 ? v : 0,
  );
  const raised = await buildModel({
    ...params,
    detail,
    values: { height: 80 },
  });
  assert.deepEqual(raised.parts[0].dimensions, large.parts[0].dimensions);
  assert.ok(raised.parts[0].triangles > large.parts[0].triangles);
  const banner = Uint8Array.from(art, (_, i) =>
    i >= 192 * 50 && i < 192 * 98 ? 255 : 0,
  );
  await assert.rejects(
    buildModel({ ...params, art: banner, values: { height: 55 } }),
    /145 mm/,
  );
  const wide = Uint8Array.from(art, (_, i) =>
    i >= 192 * 50 && i < 192 * 53 ? 255 : 0,
  );
  await assert.rejects(buildModel({ ...params, art: wide }), /upright subject/);
});
test("watch projects keep platform identity and suggest game artwork without selecting an account", () => {
  const inv = inventory();
  for (const [file, contents] of [
    [
      "Runner Watch/Info.plist",
      "<key>CFBundleDisplayName</key><string>Sprout</string><key>WKWatchKitApp</key>",
    ],
    [
      "Runner Watch/Player.swift",
      "import WatchKit\n// A virtual pet game with character artwork",
    ],
    ["Runner Watch/Assets.xcassets/Monsters/Birch.imageset/walk.png", "sprite"],
    ["Runner Watch/Resources/AppIcon.png", "icon"],
  ]) {
    const data = Buffer.from(contents);
    inv.plan(file, data.length)(data);
  }
  const [app] = inv.result({ name: "Example" }).apps;
  assert.equal(app.domain, "watches");
  assert.equal(app.gameArt, true);
  assert.ok(
    app.candidates.some((x) => x.gameArt && x.path.endsWith("walk.png")),
  );
});
test("standalone artwork history follows the profile identity across fresh crops and isolates other subjects", async () => {
  const dir = await fixture("artwork-history"),
    project = {
      origin: { name: "Game artwork", artKey: "a".repeat(64) },
      root: ".",
    };
  const payload = {
    parent: null,
    label: "Sample",
    brief: "Character",
    domain: "games",
    preview: image(120),
    art: { mode: "image", png: image(192), threshold: 60, inverted: false },
    concept: {
      title: "Actor",
      kind: "figurine",
      values: parameters("figurine"),
      color: "#123456",
      motif: "classic",
    },
  };
  const saved = await saveRevision(dir, project, payload, signal);
  const other = {
    ...project,
    origin: { ...project.origin, artKey: "b".repeat(64) },
  };
  assert.equal((await listRevisions(dir, other, signal)).items.length, 0);
  await assert.rejects(
    readRevision(dir, other, saved.id, signal),
    /unavailable/,
  );
  const record = await readRevision(dir, project, saved.id, signal);
  assert.equal(record.concept.title, "Actor");
  assert.ok(!JSON.stringify(record).includes(project.origin.artKey));
  await assert.rejects(
    listRevisions(dir, { ...project, origin: { artKey: "../bad" } }, signal),
    /artwork source/,
  );
});
test("field kit sample receipts retain print settings and reject changed gaps or a different family", async () => {
  const dir = await fixture("fieldkit-receipt");
  const model = await buildModel({
    kind: "fieldkit",
    values: { pencilLength: 87 },
    color: "#123456",
    fit: true,
  });
  const calibration = {
    family: "fieldkit",
    measurement: "per side",
    clearancesMm: model.gaps,
    setup: { material: "Example PETG" },
  };
  const saved = await saveSet(
    dir,
    { kind: "fieldkit-fit", description: { calibration }, model },
    image(128),
  );
  const file = path.join(saved.directory, "design.json");
  const opened = await readFitTest(file, "fieldkit", signal);
  assert.deepEqual(opened, { values: model.values, setup: calibration.setup });
  await assert.rejects(readFitTest(file, "capsule", signal), /Field log/);
  const changed = JSON.parse(await fs.readFile(file, "utf8"));
  changed.calibration.clearancesMm[0] = 0.88;
  const corrupt = path.join(dir, "mismatch.json");
  await fs.writeFile(corrupt, JSON.stringify(changed), { flag: "wx" });
  await assert.rejects(readFitTest(corrupt, "fieldkit", signal), /clearances/);
});
