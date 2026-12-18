const test = require("node:test");
const assert = require("node:assert/strict");
const { catalog, catalogModel, sizes } = require("../app/studio/catalog.mjs");
const { parameters, designs } = require("../app/studio/designs.cjs");
const { localPlan } = require("../app/studio/local-plan.cjs");
const { createParts } = require("../app/studio/solids.cjs");
const {
  figureFromCrop,
  validateTones,
} = require("../app/studio/figure-colors.mjs");
const mask = new Uint8Array(192 * 192);
for (let y = 30; y < 161; y++) mask.fill(255, 192 * y + 31, 192 * y + 147);
test("all gallery sizes are valid and each functional design can anchor a local set", () => {
  for (const [kind, { domain }] of Object.entries(catalog)) {
    for (const size of sizes) {
      const { values } = catalogModel(designs, kind, size);
      assert.deepEqual(parameters(kind, values), values);
    }
    if (designs[kind].goal !== "Functional") continue;
    const plan = localPlan(
      { title: "Example", domain, workflows: [] },
      { mask, companion: kind },
    );
    assert.equal(plan.directions[1].concepts[1].kind, kind);
  }
  assert.throws(() => catalogModel(designs, "constructor"));
  assert.throws(() => catalogModel(designs, "pal", "unknown"));
});
test("only match a figure with paired, distinct features on a clear background", () => {
  const pixels = new Uint8ClampedArray(192 * 192 * 4);
  const dot = (x, y, c) =>
    pixels.set(
      [c, 24, 49, 255],
      4 * (192 * (6 + Math.floor(y * 180)) + 6 + Math.floor(x * 180)),
    );
  for (const [x, y, c] of [
    [0.47, 0.42, 50],
    [0.68, 0.42, 50],
    [0.45, 0.73, 91],
    [0.85, 0.56, 27],
    [0.32, 0.45, 190],
    [0.57, 0.45, 190],
    [0.41, 0.33, 232],
    [0.34, 0.537, 5],
    [0.59, 0.537, 5],
  ])
    dot(x, y, c);
  const { kind, tones } = figureFromCrop(pixels);
  assert.equal(kind, "pal");
  assert.equal(validateTones(kind, tones).body, "#321831");
  assert.throws(() => validateTones("counter", tones));
  assert.throws(() => validateTones(kind, { ...tones, hat: "invalid" }));
  dot(0.12, 0.22, 10);
  assert.equal(figureFromCrop(pixels), null);
  assert.equal(figureFromCrop(pixels.fill(255)), null);
});
test("distinguish a baked-in checkerboard from genuine transparency", async () => {
  const { checkerBackground } = await import("../src/studio/artwork.js");
  const pixels = new Uint8ClampedArray(192 * 192 * 4);
  for (let y = 52; y < 140; y++)
    for (let x = 6; x < 186; x++) {
      const v = (Math.floor(x / 5) + Math.floor(y / 5)) % 2 ? 174 : 255;
      pixels.set([v, v, v, 255], 4 * (192 * y + x));
    }
  assert.deepEqual(checkerBackground(pixels), [210, 210, 210]);
  pixels.fill(0, 4 * 80 * 192, 4 * 115 * 192);
  assert.equal(checkerBackground(pixels), null);
  assert.equal(checkerBackground(pixels.fill(255)), null);
});
test("the Arcanist remains one closed solid at crossed extremes", async () => {
  const kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
  for (const input of [
    { height: 65, brim: 12, sweep: 18 },
    { height: 145, brim: 4, sweep: 2 },
  ]) {
    const { parts } = createParts(kernel, "arcanist", input, mask, "classic");
    assert.equal(parts.length, 1);
    const [{ shape }] = parts;
    assert.equal(shape.status(), "NoError");
    assert.equal(shape.decompose().length, 1);
    assert.ok(Math.abs(shape.boundingBox().min[2]) < 0.001);
    assert.ok(Math.abs(shape.boundingBox().max[2] - input.height) < 0.001);
    assert.ok(shape.volume() > 0);
  }
});
