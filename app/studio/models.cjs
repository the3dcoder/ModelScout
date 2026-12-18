const { Worker } = require("node:worker_threads");
const path = require("node:path");
const fs = require("node:fs/promises");
const crypto = require("node:crypto");
const { rejectLinks, inside, hashFile } = require("../files.cjs");
const { parameters, designs } = require("./designs.cjs");

const physical = (file) =>
  file.replace(
    path.sep + "app.asar" + path.sep,
    path.sep + "app.asar.unpacked" + path.sep,
  );
function buildModel(input, signal = new AbortController().signal) {
  signal.throwIfAborted();
  const { kind, color, motif, art } = input;
  const fit = input.fit === true;
  if (fit && !["stand", "capsule"].includes(kind))
    throw new Error("Choose the workout stand or capsule to build a fit test.");
  const values = parameters(kind, input.values);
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
        art,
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
      error ? reject(error) : resolve(result);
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

async function saveSet(parent, plan, preview) {
  await rejectLinks(parent);
  const root = await fs.realpath(parent);
  if (plan.folder && inside(plan.folder, root))
    throw new Error("Choose an export location outside the source project.");
  const directory = path.join(
    root,
    "Studio-" + plan.kind + "-" + crypto.randomUUID().slice(0, 12),
  );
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
    await save(plan.kind + ".glb", glb);
    if (png) await save("preview.png", png);
    const { angle, ...measurementsMm } = values || {};
    const receipt = {
      version: 1,
      created: new Date().toISOString(),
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
module.exports = { buildModel, saveSet, pngBytes };
