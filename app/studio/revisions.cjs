const { randomUUID, createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { crc32 } = require("node:zlib");
const { inside, rejectLinks } = require("../files.cjs");
const { designs, pairs, parameters } = require("./designs.cjs");
const { readBounded } = require("./project.cjs");
const { repositoryName } = require("./github.cjs");

const maxBytes = 768 * 1024;
const maxRevisions = 2048;
const pageSize = 20;
const uuid =
  "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const validId = new RegExp("^" + uuid + "$");
const marker = new RegExp("^(\\d{13})-(" + uuid + ")\\.([0-9a-f]{64})\\.done$");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const validCommit = (s) => typeof s === "string" && /^[0-9a-f]{40}$/.test(s);
const credentials =
  /\b(?:(?:sk-|gh[pousr]_|github_pat_|msy_|AKIA)[\w-]{8,}|eyJ[\w-]+\.[\w-]+\.[\w-]+|bearer\s+[\w.-]{8,}|(?:api[-_ ]?key|password|access[-_ ]?token|client[-_ ]?secret|authorization)\s*[:=]\s*\S+)/i;

function check(valid, field) {
  if (!valid) throw new Error("Check the revision " + field + ".");
}
function fields(obj, allowed) {
  check(
    obj &&
      [Object.prototype, null].includes(Object.getPrototypeOf(obj)) &&
      Object.keys(obj).every((key) => allowed.includes(key)),
    "fields",
  );
}
function text(value, max, field, required = false) {
  check(
    typeof value === "string" &&
      value.length <= max &&
      (!required || value.trim()) &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value),
    field,
  );
  if (credentials.test(value))
    throw new Error("Remove credentials from your revision before saving.");
}

// Accept bounded canvas PNGs only. The dimensions precede any decoding.
// Verify the framing, chunk checksums and end marker, including on restore.
function png(url, art) {
  const field = art
    ? "artwork PNG (192 × 192)"
    : "preview PNG (up to 256 × 256)";
  const prefix = "data:image/png;base64,";
  check(
    typeof url === "string" && url.length <= 350000 && url.startsWith(prefix),
    field,
  );
  const encoded = url.slice(prefix.length);
  const b = Buffer.from(encoded, "base64");
  check(
    b.length >= 57 &&
      b.length <= 256 * 1024 &&
      b.toString("base64") === encoded &&
      b.readBigUInt64BE(0) === 0x89504e470d0a1a0an,
    field,
  );
  const w = b.readUInt32BE(16),
    h = b.readUInt32BE(20);
  check(
    art ? w === 192 && h === 192 : w > 0 && h > 0 && w <= 256 && h <= 256,
    field,
  );
  let pixels = 0;
  for (let pos = 8; pos + 12 <= b.length;) {
    const size = b.readUInt32BE(pos),
      end = pos + 8 + size;
    const tag = b.toString("latin1", pos + 4, pos + 8);
    check(
      end + 4 <= b.length &&
        crc32(b.subarray(pos + 4, end)) === b.readUInt32BE(end),
      field,
    );
    check(pos === 8 ? tag === "IHDR" && size === 13 : tag !== "IHDR", field);
    check(!["tEXt", "zTXt", "iTXt", "eXIf", "acTL"].includes(tag), field);
    if (tag === "IDAT") pixels += size;
    if (tag === "IEND") {
      check(size === 0 && end + 4 === b.length && pixels > 0, field);
      return;
    }
    pos = end + 4;
  }
  check(false, field);
}

function polygon(points, min, max) {
  return (
    Array.isArray(points) &&
    points.length >= min &&
    points.length <= max &&
    Array.from(points).every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        Array.from(pair).every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
    )
  );
}

// Only the editable model, reviewed brief and rasterized artwork belong here.
// Never persist renderer drafts, provider responses or the project object.
function validate(input) {
  fields(input, [
    "label",
    "parent",
    "preview",
    "note",
    "concept",
    "brief",
    "domain",
    "art",
    "phone",
    "collection",
  ]);
  const {
    label,
    parent,
    preview,
    note,
    concept: c,
    brief,
    domain,
    art,
    phone,
  } = input;
  text(label, 100, "label", true);
  if (note !== undefined) text(note, 1000, "note");
  text(brief, 8000, "brief");
  check(
    parent === null || (typeof parent === "string" && validId.test(parent)),
    "parent",
  );
  check(
    typeof domain === "string" && Object.hasOwn(pairs, domain),
    "project type",
  );
  fields(c, [
    "kind",
    "title",
    "values",
    "color",
    "motif",
    "reason",
    "critique",
    "sculpt",
    "mark",
    "outline",
  ]);
  check(
    typeof c.kind === "string" && Object.hasOwn(designs, c.kind),
    "model family",
  );
  fields(c.values, Object.keys(designs[c.kind].fields));
  parameters(c.kind, c.values);
  text(c.title, 80, "title", true);
  for (const [key, max] of [
    ["reason", 500],
    ["critique", 450],
    ["sculpt", 600],
  ])
    if (c[key] != null) text(c[key], max, key);
  check(
    typeof c.color === "string" &&
      /^#[a-f0-9]{6}$/i.test(c.color) &&
      ["classic", "radial", "minimal"].includes(c.motif),
    "model details",
  );
  if (c.mark != null)
    check(
      Array.isArray(c.mark) &&
        c.mark.length <= 16 &&
        Array.from(c.mark).every((p) => polygon(p, 3, 48)),
      "mark",
    );
  if (c.outline != null) check(polygon(c.outline, 6, 32), "outline");
  fields(art, ["mode", "threshold", "inverted", "png"]);
  check(
    ["image", "initials", "custom", "game", "raster"].includes(art.mode) &&
      (art.mode !== "custom" || c.mark?.length) &&
      Number.isInteger(art.threshold) &&
      art.threshold >= 12 &&
      art.threshold <= 245 &&
      typeof art.inverted === "boolean",
    "artwork",
  );
  if (["image", "game", "raster"].includes(art.mode) || art.png != null)
    png(art.png, true);
  png(preview, false);
  if (input.collection !== undefined) {
    fields(input.collection, ["previous", "directions", "families"]);
    const { previous, directions, families } = input.collection;
    // Older Explore shapes sets have a fixed sequence. Guided sets can use
    // different models, so bind each slot to its actual family and purpose.
    if (families !== undefined)
      check(
        Array.isArray(families) &&
          families.length === 6 &&
          Array.from(families).every(
            (kind, i) =>
              typeof kind === "string" &&
              Object.hasOwn(designs, kind) &&
              designs[kind].goal === (i % 2 ? "Functional" : "Promotional"),
          ),
        "collection families",
      );
    check(
      parent === null &&
        c.kind === (families?.[5] ?? "caddy") &&
        art.png &&
        Array.isArray(previous) &&
        previous.length === 5 &&
        new Set(previous).size === 5 &&
        Array.from(previous).every(
          (id) => typeof id === "string" && validId.test(id),
        ) &&
        Array.isArray(directions) &&
        directions.length === 3,
      "collection",
    );
    for (const name of directions) text(name, 100, "direction name", true);
  }
  if (phone != null) {
    fields(phone, ["mode", "Width", "Height", "Thickness"]);
    check(
      ["off", "portrait", "landscape"].includes(phone.mode),
      "phone orientation",
    );
    for (const [key, min, max] of [
      ["Width", 45, 120],
      ["Height", 90, 225],
      ["Thickness", 3, 30],
    ]) {
      const n = phone[key];
      check(
        (Number.isFinite(n) ||
          (typeof n === "string" &&
            n.length <= 16 &&
            /^\d+(?:\.\d+)?$/.test(n))) &&
          n >= min &&
          n <= max,
        "phone measurements",
      );
    }
  }
}

async function storage(userData, project, signal) {
  signal.throwIfAborted();
  const { origin, root } = project;
  check(
    typeof root === "string" &&
      root.length <= 2000 &&
      (root === "." ||
        root
          .split("/")
          .every(
            (s) => s && s !== "." && s !== ".." && !/[\\:\x00-\x1f]/.test(s),
          )),
    "application",
  );
  const standalone = origin.artKey !== undefined;
  const github = !standalone && origin.folder === undefined;
  let source;
  if (standalone) {
    check(
      typeof origin.artKey === "string" &&
        /^[a-f0-9]{64}$/.test(origin.artKey) &&
        !origin.folder &&
        !origin.revision,
      "artwork source",
    );
    source = origin.artKey;
  } else if (github) {
    source = repositoryName(origin.name).toLowerCase();
    check(validCommit(origin.revision), "source commit");
  } else {
    check(
      typeof origin.folder === "string" && path.isAbsolute(origin.folder),
      "project folder",
    );
    await rejectLinks(origin.folder);
    source = await fs.realpath(origin.folder);
    if (process.platform === "win32") source = source.toLowerCase();
  }
  // Neither the path nor the project name needs to travel with the record.
  const key = sha256(
    JSON.stringify([
      standalone ? "artwork" : github ? "github" : "folder",
      source,
      root,
    ]),
  );
  const dir = path.resolve(userData, "studio", "revisions", key);
  if (!github && !standalone && inside(source, dir))
    throw new Error("Revision storage would modify the source project.");
  await rejectLinks(dir);
  return { key, dir, github, signal };
}

// A JSON file by itself is never a revision. The final exclusive zero-byte
// marker publishes it only after the file was synced and independently read.
async function index(store) {
  const { dir, signal } = store;
  const entries = [];
  let files = 0;
  signal.throwIfAborted();
  let folder;
  try {
    folder = await fs.opendir(dir);
  } catch (error) {
    if (error.code === "ENOENT") return { files, entries };
    throw error;
  }
  for await (const item of folder) {
    signal.throwIfAborted();
    if (++files > 2 * maxRevisions)
      throw new Error("Too many files in the revision directory.");
    const match = marker.exec(item.name);
    if (match)
      entries.push({
        name: item.name,
        id: match[2],
        digest: match[3],
        time: Number(match[1]),
      });
  }
  entries.sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
  return { files, entries };
}

function metadata({
  id,
  parent,
  createdAt,
  sourceRevision,
  label,
  note,
  preview,
  domain,
  concept,
  collection,
}) {
  return {
    id,
    parent,
    createdAt,
    ...(sourceRevision ? { sourceRevision } : {}),
    ...(collection ? { collection } : {}),
    label,
    note,
    preview,
    domain,
    title: concept.title,
    kind: concept.kind,
  };
}

async function verifyFile(store, id, digest) {
  const file = path.join(store.dir, id + ".json");
  await rejectLinks(file);
  const stat = await fs.lstat(file);
  check(
    stat.isFile() && stat.nlink === 1 && stat.size > 0 && stat.size <= maxBytes,
    "file",
  );
  const data = await readBounded(file, stat, store.signal);
  check(sha256(data) === digest, "checksum");
  return data;
}

async function load(store, entry) {
  if (!entry)
    throw new Error("This revision is unavailable in the selected app.");
  const stamp = path.join(store.dir, entry.name);
  await rejectLinks(stamp);
  const stat = await fs.lstat(stamp);
  check(
    stat.isFile() && stat.nlink === 1 && stat.size === 0,
    "completion marker",
  );
  const bytes = await verifyFile(store, entry.id, entry.digest);
  let record;
  try {
    record = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error("The saved revision is damaged.");
  }
  const { version, scope, id, createdAt, sourceRevision, ...payload } = record;
  check(
    version === 1 &&
      scope === store.key &&
      id === entry.id &&
      createdAt === new Date(entry.time).toISOString() &&
      (store.github
        ? validCommit(sourceRevision)
        : sourceRevision === undefined),
    "identity",
  );
  validate(payload);
  return {
    id,
    createdAt,
    ...(sourceRevision ? { sourceRevision } : {}),
    ...payload,
  };
}

async function listRevisions(userData, project, signal, offset = 0) {
  const store = await storage(userData, project, signal);
  check(
    Number.isInteger(offset) && offset >= 0 && offset <= maxRevisions,
    "page",
  );
  const { entries } = await index(store);
  const items = [];
  let skipped = 0;
  for (const entry of entries.slice(offset, offset + pageSize)) {
    signal.throwIfAborted();
    try {
      items.push(metadata(await load(store, entry)));
    } catch {
      signal.throwIfAborted();
      skipped++;
    }
  }
  return {
    items,
    skipped,
    nextOffset: offset + pageSize < entries.length ? offset + pageSize : null,
  };
}

async function readRevision(userData, project, id, signal) {
  const store = await storage(userData, project, signal);
  check(typeof id === "string" && validId.test(id), "identifier");
  const { entries } = await index(store);
  return load(
    store,
    entries.find((entry) => entry.id === id),
  );
}

// Publish the link only on the last save. The first five records stay
// independently usable if the batch stops or a later record is damaged.
async function verifyCollection(store, entries, final) {
  const kinds = final.collection.families ?? [
    "crest",
    "caddy",
    "crest",
    "functional",
    "crest",
  ];
  let previousTime = 0;
  for (const [slot, id] of final.collection.previous.entries()) {
    store.signal.throwIfAborted();
    const entry = entries.find((e) => e.id === id);
    const item = await load(store, entry);
    const kind = item.concept.kind;
    check(
      item.parent === null &&
        !item.collection &&
        (kinds[slot] === "functional"
          ? designs[kind].goal === "Functional"
          : kind === kinds[slot]) &&
        entry.time > previousTime &&
        item.createdAt < final.createdAt &&
        item.sourceRevision === final.sourceRevision &&
        item.domain === final.domain &&
        item.brief === final.brief &&
        item.art.mode === final.art.mode &&
        item.art.png === final.art.png &&
        item.art.inverted === final.art.inverted &&
        item.art.threshold === final.art.threshold,
      "collection members",
    );
    previousTime = entry.time;
  }
}

async function append(userData, project, payload, signal) {
  signal.throwIfAborted();
  const store = await storage(userData, project, signal);
  const { files, entries } = await index(store);
  if (files + 2 > 2 * maxRevisions || entries.length >= maxRevisions)
    throw new Error(
      "The local history for this app has reached its 2,048 revision limit. Previous versions are retained.",
    );
  if (payload.parent !== null)
    await load(
      store,
      entries.find((r) => r.id === payload.parent),
    );
  const now = Date.now();
  const last = entries[0]?.time || 0;
  const time = last < now + 1000 ? Math.max(now, last + 1) : now;
  const id = randomUUID(),
    createdAt = new Date(time).toISOString();
  const record = {
    version: 1,
    scope: store.key,
    id,
    createdAt,
    ...(store.github ? { sourceRevision: project.origin.revision } : {}),
    ...payload,
    label: payload.label.trim(),
  };
  if (record.collection) await verifyCollection(store, entries, record);
  const data = Buffer.from(JSON.stringify(record));
  check(data.length <= maxBytes, "size (up to 768 KiB)");
  const digest = sha256(data);
  signal.throwIfAborted();
  await fs.mkdir(store.dir, { recursive: true, mode: 0o700 });
  await rejectLinks(store.dir);
  const handle = await fs.open(path.join(store.dir, id + ".json"), "wx", 0o600);
  try {
    await handle.writeFile(data, { signal });
    await handle.sync();
  } finally {
    await handle.close();
  }
  await verifyFile(store, id, digest);
  const done = path.join(store.dir, time + "-" + id + "." + digest + ".done");
  await rejectLinks(store.dir);
  signal.throwIfAborted();
  await fs.writeFile(done, "", { flag: "wx", mode: 0o600 });
  return metadata(record);
}

// Electron runs one instance. Serialize saves in the main process so concurrent
// milestones cannot race the per-app history bound or publish out of order.
let pending = Promise.resolve();
async function saveRevision(userData, project, payload, signal) {
  signal.throwIfAborted();
  validate(payload);
  // Capture only the requested revision and its source identity. A queued
  // operation must not observe later edits to the active design or project.
  const snapshot = structuredClone(payload);
  const { folder, name, revision, artKey } = project.origin;
  const source = {
    root: project.root,
    origin: { folder, name, revision, artKey },
  };
  const operation = pending.then(() =>
    append(userData, source, snapshot, signal),
  );
  pending = operation.catch(() => {});
  return operation;
}

module.exports = { saveRevision, listRevisions, readRevision };
