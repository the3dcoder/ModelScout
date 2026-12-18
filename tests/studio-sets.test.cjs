const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { crc32 } = require("node:zlib");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fixture } = require("./helpers.cjs");
const { image } = require("./studio-fixtures.cjs");
const { parameters } = require("../app/studio/designs.cjs");
const {
  saveRevision,
  listRevisions,
  readRevision,
} = require("../app/studio/revisions.cjs");

const signal = new AbortController().signal;
const project = {
  origin: { name: "example/fictional", revision: "a".repeat(40) },
  root: "apps/Trail",
};
const directions = ["Soft orbit", "Summit patch", "Signal star"];
const kinds = ["crest", "caddy", "crest", "capsule", "crest", "caddy"];
const common = {
  parent: null,
  domain: "trails",
  brief: "Pocket trail emblem",
  preview: image(192),
  art: { mode: "image", png: image(192), threshold: 74, inverted: false },
};
function member(slot, kind = kinds[slot]) {
  const title = directions[Math.floor(slot / 2)] + " " + kind;
  return {
    ...common,
    label: title,
    concept: {
      title,
      kind,
      motif: "classic",
      color: "#206558",
      values: parameters(kind),
    },
  };
}

async function start() {
  const dir = await fixture("studio-sets");
  const save = (payload, source = project) =>
    saveRevision(dir, source, payload, signal);
  const previous = [];
  for (let i = 0; i < 5; i++) {
    const row = await save(member(i));
    assert.ok(!("collection" in row));
    previous.push(row.id);
  }
  return {
    dir,
    save,
    previous,
    last: { ...member(5), collection: { previous, directions } },
  };
}

function alternateArtwork() {
  // A second valid 192 x 192 PNG, with an explicit color profile.
  const prefix = "data:image/png;base64,";
  const png = Buffer.from(common.art.png.slice(prefix.length), "base64");
  const srgb = Buffer.alloc(13);
  srgb.writeUInt32BE(1);
  srgb.write("sRGB", 4);
  srgb.writeUInt32BE(crc32(srgb.subarray(4, 9)), 9);
  const bytes = Buffer.concat([png.subarray(0, 33), srgb, png.subarray(33)]);
  return prefix + bytes.toString("base64");
}

test("the sixth root links the original collection in generation order across restarts", async () => {
  const { dir, save, previous, last } = await start();
  const final = await save(last);
  assert.deepEqual(final.collection, last.collection);
  const reopened = {
    ...project,
    id: randomUUID(),
    origin: { ...project.origin, revision: "b".repeat(40) },
  };
  const { items } = await listRevisions(dir, reopened, signal);
  assert.equal(items.length, 6);
  assert.deepEqual(items[0], final);
  assert.ok(items.slice(1).every((r) => !("collection" in r)));
  const ids = [...items[0].collection.previous, items[0].id];
  assert.deepEqual(ids, [...previous, final.id]);
  for (const [slot, id] of ids.entries()) {
    const rec = await readRevision(dir, reopened, id, signal);
    assert.equal(rec.concept.kind, kinds[slot]);
    assert.deepEqual(rec.collection, slot === 5 ? last.collection : undefined);
  }
  const branch = await save({ ...member(5), parent: final.id });
  assert.ok(!("collection" in branch));
});

test("collection links reject invalid fields, repeated, absent, cross-app, non-root or reordered members", async () => {
  const { dir, save, previous, last } = await start();
  const other = await save(member(4), { ...project, root: "apps/Trail/Watch" });
  const branch = await save({ ...member(4), parent: previous[4] });
  const wrong = await save(member(4, "tag"));
  const changed = await save({ ...member(4), brief: "Different brief" });
  const altered = await save({
    ...member(4),
    art: { ...common.art, inverted: true },
  });
  const differentImage = await save({
    ...member(4),
    art: { ...common.art, png: alternateArtwork() },
  });
  const newer = await save(member(4), {
    ...project,
    origin: { ...project.origin, revision: "c".repeat(40) },
  });
  const swapped = previous.slice();
  [swapped[0], swapped[2]] = [swapped[2], swapped[0]];
  const badLinks = [
    { previous: previous.slice(1) },
    { previous: swapped },
    { directions: ["X", "Y"] },
    { directions: ["A", " ", "C"] },
    { directions: ["A", "B", "api_key=private"] },
    { extra: "raw" },
    ...[
      "../invalid",
      randomUUID(),
      previous[0],
      other.id,
      branch.id,
      wrong.id,
      changed.id,
      altered.id,
      differentImage.id,
      newer.id,
    ].map((id) => ({ previous: [...previous.slice(0, 4), id] })),
  ];
  const before = await fs.readdir(dir, { recursive: true });
  for (const patch of badLinks)
    await assert.rejects(
      save({ ...last, collection: { ...last.collection, ...patch } }),
    );
  for (const override of [
    { parent: previous[0] },
    { concept: member(4).concept },
    { domain: "fitness" },
    { art: { ...common.art, threshold: 75 } },
    { art: { ...common.art, mode: "initials" } },
  ])
    await assert.rejects(save({ ...last, ...override }));
  assert.deepEqual(await fs.readdir(dir, { recursive: true }), before);
  const final = await save(last);
  assert.deepEqual(final.collection, last.collection);
});

test("guided collection families must match the actual models and alternate purposes", async () => {
  const { save, dir } = await start();
  const families = ["tag", "dock", "plate", "stand", "token", "tray"];
  const previous = [];
  for (const [slot, family] of families.slice(0, 5).entries())
    previous.push((await save(member(slot, family))).id);
  const publish = (kinds) =>
    save({
      ...member(5, "tray"),
      collection: { directions, previous, families: kinds },
    });
  for (const invalid of [
    families.slice(0, 5),
    families.with(1, "plate"),
    families.with(5, "dock"),
    families.with(0, "crest"),
    families.with(2, "constructor"),
    null,
  ])
    await assert.rejects(publish(invalid), /collection/);
  const final = await publish(families);
  const restored = await readRevision(dir, project, final.id, signal);
  assert.deepEqual(restored.collection, { directions, previous, families });
});

test("a corrupted earlier revision cannot publish a collection or prevent individual saves", async () => {
  const { dir, save, previous, last } = await start();
  const pathName = (await fs.readdir(dir, { recursive: true })).find((s) =>
    s.endsWith(previous[0] + ".json"),
  );
  await fs.appendFile(path.join(dir, pathName), " ");
  await assert.rejects(save(last), /checksum/);
  const single = await save(member(5));
  const history = await listRevisions(dir, project, signal);
  assert.equal(history.skipped, 1);
  assert.equal(history.items.length, 5);
  assert.equal(history.items[0].id, single.id);
  assert.ok(history.items.every((item) => !("collection" in item)));
});
