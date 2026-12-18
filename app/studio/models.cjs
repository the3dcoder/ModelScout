const { Worker } = require("node:worker_threads");
const path = require("node:path");
const fs = require("node:fs/promises");
const crypto = require("node:crypto");
const { rejectLinks, inside, hashFile } = require("../files.cjs");
const { readBounded } = require("./project.cjs");
const { validateTones } = require("./figure-colors.mjs");
const {
  parameters,
  designs,
  fits,
  fitOptions,
  normalizeOutline,
} = require("./designs.cjs");

function printSetup(input = {}) {
  const setup = {};
  for (const [field, limit] of Object.entries({
    printer: 100,
    material: 100,
    notes: 500,
  })) {
    const value = input?.[field];
    if (value === undefined) continue;
    if (
      typeof value !== "string" ||
      value.length > limit ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
    )
      throw new Error(
        "Check the fit test's printer, material and settings notes.",
      );
    if (value.trim()) setup[field] = value.trim();
  }
  return Object.keys(setup).length ? setup : undefined;
}

// Read only dimensions and setup text. Never follow paths, mesh names or links.
async function readFitTest(file, kind, signal) {
  await rejectLinks(file);
  const stat = await fs.lstat(file);
  const limit = 64 * 1024;
  if (
    !stat.isFile() ||
    stat.size < 2 ||
    stat.size > limit ||
    path.extname(file).toLowerCase() !== ".json"
  )
    throw new Error("Choose a fit test design.json up to 64 KiB.");
  const buffer = await readBounded(file, stat, signal);
  let data;
  try {
    data = JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new Error(
      "Could not read this fit test. Choose its exported design.json.",
    );
  }
  if (
    data?.version !== 1 ||
    !Object.keys(fits).some((family) => data.kind === family + "-fit")
  )
    throw new Error("Select a fit test design.json from Model Scout.");
  if (data.kind !== kind + "-fit")
    throw new Error(
      "Switch Model family to " +
        designs[data.kind.slice(0, -4)].title +
        " before opening this fit test.",
    );
  const { calibration, measurementsMm: m, previewTiltDegrees: angle } = data;
  const stand = kind === "stand";
  if (
    !m ||
    typeof m !== "object" ||
    Array.isArray(m) ||
    Object.hasOwn(m, "angle") ||
    (stand ? !Number.isFinite(angle) : angle !== undefined) ||
    Object.keys(designs[kind].fields).some(
      (key) => key !== "angle" && !Object.hasOwn(m, key),
    )
  )
    throw new Error("Missing or invalid fit test measurements.");
  const values = parameters(kind, stand ? { ...m, angle } : m);
  const gaps = fitOptions(kind, values);
  if (
    calibration?.family !== kind ||
    calibration.measurement !== fits[kind] ||
    !Array.isArray(calibration.clearancesMm) ||
    calibration.clearancesMm.length !== gaps.length ||
    !gaps.every((gap, i) => calibration.clearancesMm[i] === gap)
  )
    throw new Error(
      "Fit test clearances do not match its measurements. Check the original design.json.",
    );
  return { values, setup: printSetup(calibration.setup) };
}

const physical = (file) =>
  file.replace(
    path.sep + "app.asar" + path.sep,
    path.sep + "app.asar.unpacked" + path.sep,
  );
function buildModel(input, signal = new AbortController().signal) {
  signal.throwIfAborted();
  const { kind, color, motif, art } = input;
  const detail = kind === "figurine" ? input.detail : null;
  if (
    detail != null &&
    (!(detail instanceof Uint8Array) || detail.length !== 192 * 192)
  )
    throw new Error("Check the artwork detail mask.");
  const fit = input.fit === true;
  if (fit && !Object.hasOwn(fits, kind))
    throw new Error(
      "Choose a threaded cache, workout stand, capsule or field kit to build a fit test.",
    );
  const values = parameters(kind, input.values);
  const tones = validateTones(kind, input.tones);
  let outline;
  if (input.outline != null) {
    if (!["crest", "caddy"].includes(kind))
      throw new Error("Choose a crest or caddy for a custom silhouette.");
    outline = normalizeOutline(input.outline);
  }
  if (
    !/^#[\da-f]{6}$/i.test(color) ||
    (!fit &&
      (!(art instanceof Uint8Array) ||
        art.length !== 192 * 192 ||
        !["classic", "radial", "minimal"].includes(motif)))
  )
    throw new Error("Review the color, motif and artwork.");
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, "model-worker.cjs"), {
      workerData: {
        kind,
        fit,
        values,
        color,
        motif,
        outline,
        art,
        detail,
        tones,
        modulePath: physical(require.resolve("manifold-3d/manifold.js")),
        three: physical(path.dirname(path.dirname(require.resolve("three")))),
      },
      resourceLimits: { maxOldGenerationSizeMb: 384 },
    });
    const stop = () => finish(new Error("Generation cancelled."));
    const timer = setTimeout(
      () =>
        finish(
          new Error("Generation exceeded 45 seconds. Try a simpler mark."),
        ),
      45000,
    );
    function finish(error, result) {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      worker.removeAllListeners();
      worker.terminate();
      error ? reject(error) : resolve({ ...result, outline });
    }
    worker.once("message", ({ error, result }) =>
      finish(error ? new Error(error) : null, result),
    );
    worker.once("error", (e) => finish(e));
    worker.once("exit", () => finish(new Error("Geometry engine stopped.")));
    signal.addEventListener("abort", stop, { once: true });
  });
}

function pngBytes(png) {
  if (
    typeof png !== "string" ||
    !png.startsWith("data:image/png;base64,") ||
    png.length > 8 * 1024 ** 2
  )
    throw new Error("Expected a PNG preview under 6 MiB.");
  const b = Buffer.from(png.slice(22), "base64");
  if (
    b.length < 24 ||
    b.readUInt32BE(0) !== 0x89504e47 ||
    b.readUInt32BE(4) !== 0x0d0a1a0a
  )
    throw new Error("Invalid PNG preview.");
  return b;
}

function exportName(plan, created) {
  const title = String(plan.description?.project || "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .slice(0, 42)
    .toWellFormed()
    .replace(/^-|[-\uFFFD]+$/g, "");
  const localDate = [
    created.getFullYear(),
    String(created.getMonth() + 1).padStart(2, "0"),
    String(created.getDate()).padStart(2, "0"),
  ].join("-");
  return [
    title || "Studio",
    plan.kind,
    localDate,
    crypto.randomBytes(5).toString("hex"),
  ].join("-");
}

async function saveSet(parent, plan, preview) {
  await rejectLinks(parent);
  const root = await fs.realpath(parent);
  if (plan.folder && inside(plan.folder, root))
    throw new Error("Choose an export location outside the source project.");
  const created = new Date();
  const directory = path.join(root, exportName(plan, created));
  const png = preview ? pngBytes(preview) : null;
  await fs.mkdir(directory);
  const files = [];
  const save = async (name, bytes) => {
    await rejectLinks(directory);
    const dest = path.join(directory, name);
    const handle = await fs.open(dest, "wx");
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    if ((await hashFile(dest)) !== sha256)
      throw new Error("Verification failed for " + name);
    files.push({ name, sha256 });
  };
  try {
    const { parts, glb, values } = plan.model;
    for (const part of parts) await save(part.name + ".stl", part.buffer);
    if (plan.model.printPackage)
      await save(parts[0].name + ".model.3mf", plan.model.printPackage);
    await save(plan.kind + ".glb", glb);
    if (plan.model.assembledGlb)
      await save(plan.kind + "-assembled.glb", plan.model.assembledGlb);
    if (png) await save("preview.png", png);
    const { angle, ...measurementsMm } = values || {};
    const receipt = {
      version: 1,
      created: created.toISOString(),
      ...plan.description,
      kind: plan.kind,
      measurementsMm: values ? measurementsMm : undefined,
      previewTiltDegrees: angle,
      parts: parts.map(({ name, dimensions, triangles, volume }) => ({
        name,
        dimensionsMm: dimensions,
        triangles,
        volumeCm3: volume,
      })),
      note: plan.description?.calibration
        ? "Clearance samples only. Print the gauge and mates with the same material and settings as the final object. Apply the best fit to the full model."
        : designs[plan.kind]?.note ||
          "Sculptural concept. Review dimensions and topology separately.",
      files,
    };
    await save("design.json", JSON.stringify(receipt, null, 2) + "\n");
    return { directory, files };
  } catch (e) {
    throw new Error(
      "Export stopped. Inspect the retained files in " +
        directory +
        ". " +
        e.message,
    );
  }
}
module.exports = { buildModel, saveSet, pngBytes, readFitTest, printSetup };
