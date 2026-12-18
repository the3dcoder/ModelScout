const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { crc32, deflateSync } = require("node:zlib");
const { fixture } = require("./helpers.cjs");
const { collection } = require("./studio-fixtures.cjs");
const {
  saveRevision,
  readRevision,
  listRevisions,
} = require("../app/studio/revisions.cjs");

const signal = new AbortController().signal;
function image(side) {
  function chunk(type, data) {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length);
    b.write(type, 4);
    data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4);
    return b;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side);
  header.writeUInt32BE(side, 4);
  header[8] = 8;
  header[9] = 6;
  const file = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc(side * (4 * side + 1)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return "data:image/png;base64," + file.toString("base64");
}

const design = {
  label: "Trail blue",
  note: "Ready for the first color test.",
  parent: null,
  preview: image(256),
  domain: "trails",
  brief: "A cache hunt medallion.",
  concept: {
    ...collection.concepts[0],
    outline: [
      [10, 30],
      [50, 10],
      [90, 30],
      [90, 70],
      [50, 90],
      [10, 70],
    ],
  },
  art: { mode: "image", png: image(192), threshold: 74, inverted: false },
  phone: { mode: "portrait", Width: "76", Height: "155", Thickness: "11" },
};

async function setup() {
  const dir = await fixture("studio-revisions");
  const folder = path.join(dir, "fictional-repository");
  const userData = path.join(dir, "profile");
  await fs.mkdir(folder);
  await fs.mkdir(userData);
  const project = {
    origin: { folder, name: "owner/scout" },
    root: "apps/Trail",
    id: randomUUID(),
    candidates: [{ data: "SOURCE-ONLY" }],
    providerKey: "SECRET-ONLY",
  };
  return { userData, project, dir };
}

test("saved designs restore after reopening the app, with immutable, independently named branches", async () => {
  const { userData, project } = await setup();
  assert.deepEqual(await listRevisions(userData, project, signal), {
    items: [],
    skipped: 0,
    nextOffset: null,
  });
  const first = await saveRevision(userData, project, design, signal);
  assert.equal(first.kind, design.concept.kind);
  assert.equal(first.title, design.concept.title);
  assert.equal(first.preview, design.preview);
  assert.equal(first.note, design.note);
  assert.ok(Number.isFinite(Date.parse(first.createdAt)));
  const reopened = { ...project, id: randomUUID(), title: "Renamed project" };
  const child = {
    ...design,
    parent: first.id,
    label: "First print",
    art: { ...design.art, mode: "custom" },
  };
  const branch = {
    ...design,
    parent: first.id,
    label: "Other grip",
    art: { ...design.art, mode: "initials" },
  };
  const [copy, alternative] = await Promise.all([
    saveRevision(userData, project, child, signal),
    saveRevision(userData, reopened, branch, signal),
  ]);
  assert.notEqual(copy.id, alternative.id);
  for (const [meta, payload] of [
    [first, design],
    [copy, child],
    [alternative, branch],
  ]) {
    assert.deepEqual(await readRevision(userData, reopened, meta.id, signal), {
      ...payload,
      id: meta.id,
      createdAt: meta.createdAt,
    });
  }
  const list = await listRevisions(userData, reopened, signal);
  assert.equal(list.items.length, 3);
  for (const row of list.items) {
    assert.ok(!("art" in row || "concept" in row || "brief" in row));
    if (row.id !== first.id) assert.equal(row.parent, first.id);
  }
  assert.equal(list.items.at(-1).id, first.id);
  assert.deepEqual(await fs.readdir(project.origin.folder), []);
  const files = await fs.readdir(userData, { recursive: true });
  const raw = await fs.readFile(
    path.join(
      userData,
      files.find((x) => x.endsWith(first.id + ".json")),
    ),
    "utf8",
  );
  for (const text of [
    "SOURCE-ONLY",
    "SECRET-ONLY",
    "fictional-repository",
    "apps/Trail",
    "owner/scout",
  ])
    assert.ok(!raw.includes(text));
});

test("GitHub commit changes preserve history without sharing local folders, other apps or other repositories", async () => {
  const { userData, project } = await setup();
  const sourceRevision = "a".repeat(40);
  const remote = {
    ...project,
    origin: { name: "Owner/Scout", revision: sourceRevision },
  };
  const later = {
    ...project,
    origin: { name: "owner/scout", revision: "b".repeat(40) },
  };
  const local = await saveRevision(userData, project, design, signal);
  assert.equal(local.sourceRevision, undefined);
  const saved = await saveRevision(userData, remote, design, signal);
  assert.equal(saved.sourceRevision, sourceRevision);
  assert.deepEqual((await listRevisions(userData, later, signal)).items, [
    saved,
  ]);
  assert.equal(
    (await readRevision(userData, later, saved.id, signal)).sourceRevision,
    sourceRevision,
  );
  for (const another of [
    project,
    { ...remote, root: "apps/Trail/Watch" },
    { ...remote, root: "apps/trail" },
    { ...remote, origin: { ...remote.origin, name: "owner/other" } },
  ]) {
    await assert.rejects(readRevision(userData, another, saved.id, signal));
    await assert.rejects(
      saveRevision(userData, another, { ...design, parent: saved.id }, signal),
    );
  }
  assert.deepEqual((await listRevisions(userData, project, signal)).items, [
    local,
  ]);
  for (const bad of [randomUUID(), "../" + saved.id, "", "x", 42]) {
    await assert.rejects(readRevision(userData, project, bad, signal));
    await assert.rejects(
      saveRevision(userData, project, { ...design, parent: bad }, signal),
    );
  }
});

test("revision fields reject raw inputs, credentials, bad measurements and forged images before writing", async () => {
  const { userData, project } = await setup();
  const invalid = [
    { label: "   " },
    { note: "x".repeat(1001) },
    { brief: "x".repeat(8001) },
    { brief: "sk-proj-abcdefghijklmnop" },
    { brief: "Authorization: Bearer samplecredentialvalue" },
    { sourceRevision: "c".repeat(40) },
    { apiKey: "forbidden" },
    { rawSource: "private" },
    { model: { glb: "mesh" } },
    { concept: { ...design.concept, provider: "anything" } },
    { concept: { ...design.concept, values: { apiKey: 1 } } },
    { concept: { ...design.concept, values: { diameter: NaN } } },
    { concept: { ...design.concept, mark: [[[1, 4]]] } },
    { concept: { ...design.concept, outline: [[40, 54]] } },
    { phone: { ...design.phone, Thickness: 100 } },
    { phone: { ...design.phone, password: "forbidden" } },
    { domain: "__proto__" },
    { preview: image(257) },
    { preview: design.preview + "junk" },
    { preview: "data:image/png;base64," + "A".repeat(400000) },
    { preview: "https://example.org/img.png" },
    { art: { ...design.art, png: null } },
    { art: { ...design.art, png: image(191) } },
    { art: { ...design.art, threshold: 246 } },
    { art: { ...design.art, source: "file:///repo/logo.png" } },
  ];
  for (const patch of invalid)
    await assert.rejects(
      saveRevision(userData, project, { ...design, ...patch }, signal),
    );
  const abort = AbortSignal.abort();
  await assert.rejects(
    saveRevision(userData, project, design, abort),
    /abort/i,
  );
  await assert.rejects(listRevisions(userData, project, abort), /abort/i);
  await assert.rejects(
    readRevision(userData, project, randomUUID(), abort),
    /abort/i,
  );
  assert.deepEqual(await fs.readdir(userData, { recursive: true }), []);
});

test("partial writes, corrupted records and forged copies never become restorable", async () => {
  const { userData, project } = await setup();
  const base = await saveRevision(userData, project, design, signal);
  const saved = await saveRevision(
    userData,
    project,
    { ...design, parent: base.id },
    signal,
  );
  const entries = await fs.readdir(userData, { recursive: true });
  const file = path.join(
    userData,
    entries.find((name) => name.endsWith(saved.id + ".json")),
  );
  const folder = path.dirname(file);
  const bytes = await fs.readFile(file);
  const other = { ...project, root: "apps/Trail/Watch" };
  const watch = await saveRevision(userData, other, design, signal);
  const watchDir = path.dirname(
    path.join(
      userData,
      (await fs.readdir(userData, { recursive: true })).find((f) =>
        f.endsWith(watch.id + ".json"),
      ),
    ),
  );
  for (const name of (await fs.readdir(folder)).filter((f) =>
    f.includes(saved.id),
  )) {
    await fs.writeFile(
      path.join(watchDir, name),
      await fs.readFile(path.join(folder, name)),
      { flag: "wx" },
    );
  }
  await assert.rejects(
    readRevision(userData, other, saved.id, signal),
    /identity/,
  );
  assert.deepEqual(await listRevisions(userData, other, signal), {
    items: [watch],
    skipped: 1,
    nextOffset: null,
  });
  const orphan = randomUUID();
  await fs.writeFile(path.join(folder, orphan + ".json"), bytes, {
    flag: "wx",
  });
  await assert.rejects(readRevision(userData, project, orphan, signal));
  const handle = await fs.open(file, "r+");
  try {
    await handle.write(Buffer.from("P"), 0, 1, bytes.indexOf("Trail blue"));
  } finally {
    await handle.close();
  }
  await assert.rejects(readRevision(userData, project, saved.id, signal));
  await assert.rejects(
    saveRevision(userData, project, { ...design, parent: saved.id }, signal),
  );
  const list = await listRevisions(userData, project, signal);
  assert.equal(list.skipped, 1);
  assert.deepEqual(list.items, [base]);
});

test("a queued save captures the selected app and model before the next edit", async () => {
  const { userData, project } = await setup();
  const draft = structuredClone(design);
  const original = structuredClone(project);
  const pending = saveRevision(userData, project, draft, signal);
  draft.concept.title = "Another model";
  draft.art.threshold = 150;
  draft.apiKey = "forbidden";
  project.root = "other";
  const saved = await pending;
  assert.deepEqual(await readRevision(userData, original, saved.id, signal), {
    ...design,
    id: saved.id,
    createdAt: saved.createdAt,
  });
  assert.deepEqual((await listRevisions(userData, project, signal)).items, []);
});

test("many concurrent saves page in deterministic order without exposing full design data", async () => {
  const { userData, project } = await setup();
  const snapshots = await Promise.all(
    Array.from({ length: 24 }, (_, i) =>
      saveRevision(
        userData,
        project,
        { ...design, label: "Version " + i },
        signal,
      ),
    ),
  );
  const first = await listRevisions(userData, project, signal);
  const second = await listRevisions(
    userData,
    project,
    signal,
    first.nextOffset,
  );
  assert.equal(first.items.length, 20);
  assert.equal(first.nextOffset, 20);
  assert.equal(second.items.length, 4);
  assert.equal(second.nextOffset, null);
  const all = first.items.concat(second.items);
  assert.equal(new Set(all.map((x) => x.id)).size, 24);
  assert.deepEqual(
    all.map((x) => x.id).sort(),
    snapshots.map((x) => x.id).sort(),
  );
  assert.ok(
    all.every((entry, i) => i === 0 || entry.createdAt <= all[i - 1].createdAt),
  );
  assert.deepEqual(first, await listRevisions(userData, project, signal));
  for (const offset of ["0", -1, 0.5])
    await assert.rejects(listRevisions(userData, project, signal, offset));
});

test("storage refuses junctions and project overlap", async () => {
  const { userData, project, dir } = await setup();
  const other = path.join(dir, "unrelated");
  await fs.mkdir(other);
  await fs.symlink(other, path.join(userData, "studio"), "junction");
  await assert.rejects(
    saveRevision(userData, project, design, signal),
    /link/i,
  );
  await assert.rejects(listRevisions(userData, project, signal), /link/i);
  await assert.rejects(
    readRevision(userData, project, randomUUID(), signal),
    /link/i,
  );
  await assert.rejects(
    saveRevision(project.origin.folder, project, design, signal),
  );
  assert.deepEqual(await fs.readdir(other), []);
  assert.deepEqual(await fs.readdir(project.origin.folder), []);
});
