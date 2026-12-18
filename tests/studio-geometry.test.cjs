const test = require("node:test");
const assert = require("node:assert/strict");
const {
  designs,
  normalizeOutline,
  parameters,
} = require("../app/studio/designs.cjs");
const { createParts } = require("../app/studio/solids.cjs");
const { inspectTriangles } = require("../app/mesh-worker.cjs");

let kernel;
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
});

const summit = [
  [5, 42],
  [29, 18],
  [50, 2],
  [71, 18],
  [95, 42],
  [95, 72],
  [71, 94],
  [29, 94],
  [5, 72],
];
const burst = Array.from({ length: 16 }, (_, i) => {
  const angle = (i * Math.PI) / 8,
    r = i % 2 ? 35 : 49;
  return [50 + r * Math.sin(angle), 50 - r * Math.cos(angle)];
});
const block = new Uint8Array(192 * 192).fill(255);
const hollow = Uint8Array.from(block, (_, i) => {
  const x = (i % 192) - 96,
    y = Math.floor(i / 192) - 96;
  return Math.abs(x) < 55 && Math.abs(y) < 55 ? 0 : 255;
});

function model(kind, values, outline, motif = "classic", art = block) {
  const { parts, highlights } = createParts(
    kernel,
    kind,
    values,
    art,
    motif,
    outline,
  );
  assert.equal(parts.length, 1);
  const [{ shape, rotation, offset }] = parts;
  assert.equal(rotation, 0);
  assert.deepEqual(offset, [0, 0, 0]);
  assert.equal(shape.status(), "NoError");
  assert.equal(shape.decompose().length, 1);
  assert.ok(shape.volume() > 0);
  assert.ok(Math.abs(shape.boundingBox().min[2]) < 1e-5);
  assert.ok(shape.slice(0.01).area() > 500);
  const mesh = shape.getMesh();
  const runs = new Set(mesh.runOriginalID);
  assert.ok([...runs].some((id) => !highlights.has(id)));
  assert.ok([...runs].filter((id) => highlights.has(id)).length >= 3);
  const triangles = new Float32Array(mesh.triVerts.length * 3);
  mesh.triVerts.forEach((v, i) =>
    triangles.set(mesh.vertProperties.subarray(v * 3, v * 3 + 3), i * 3),
  );
  const { report } = inspectTriangles(triangles);
  for (const field of [
    "invalid",
    "boundaryEdges",
    "nonManifoldEdges",
    "inconsistentEdges",
    "duplicates",
    "degenerate",
  ])
    assert.equal(report[field], 0, kind + " " + field);
  assert.equal(report.components, 1);
  assert.ok(report.signedVolume > 0);
  assert.ok(
    Math.abs(report.dimensions[0] - parameters(kind, values).width) < 0.001,
  );
  return shape;
}

const limits = (kind, key) =>
  Object.fromEntries(
    Object.entries(designs[kind].fields).map(([name, field]) => [
      name,
      field[key],
    ]),
  );
const overlap = (part, tool) => Math.abs(part.intersect(tool).volume());
const clear = (part, tool) =>
  assert.ok(overlap(part, tool) < 1e-4, "Expected an unobstructed opening");
const solid = (part, tool) =>
  assert.ok(overlap(part, tool) > 0.001, "Expected a wall or stop");
const pin = (r, h, x, y, z) =>
  kernel.Manifold.cylinder(h, r, r, 96).translate(x, y, z);

test("Contour validation normalizes winding and enforces the clear center, edge spacing and a single turn", () => {
  assert.deepEqual(normalizeOutline(summit.slice().reverse()), summit);
  const copy = normalizeOutline(burst);
  assert.deepEqual(copy, burst);
  assert.notEqual(copy[0], burst[0]);
  const invalid = [
    undefined,
    null,
    {},
    [],
    Array(33).fill([0, 0]),
    summit.slice(0, 5),
    [...summit, summit[0]],
    summit.concat(summit),
    [[50, 50], ...summit.slice(1)],
    [[-1, 5], ...summit.slice(1)],
    [[0, 101], ...summit.slice(1)],
    [[5, 40, 3], ...summit.slice(1)],
    [["5", 40], ...summit.slice(1)],
    [[NaN, 40], ...summit.slice(1)],
    [summit[1], summit[0], ...summit.slice(2)],
    [[28, 18], ...summit.slice(1)],
  ];
  for (const outline of invalid)
    assert.throws(() => normalizeOutline(outline), /outline/i);
  for (const kind of ["crest", "caddy"]) {
    assert.throws(
      () => createParts(kernel, kind, {}, block, "classic", []),
      /outline/i,
    );
    assert.throws(
      () =>
        createParts(
          kernel,
          kind,
          {},
          new Uint8Array(192 * 192),
          "classic",
          summit,
        ),
      /empty/,
    );
    assert.throws(() => parameters(kind, { width: 999 }), /width/i);
    assert.throws(() => parameters(kind, { outline: summit }), /measurement/);
  }
});

test("Crest prints flat with multiple stepped fields and a reinforced open eyelet", () => {
  for (const [settings, outline, motif] of [
    [limits("crest", "min"), summit, "minimal"],
    [limits("crest", "max"), burst, "radial"],
    [{ width: 64, hole: 8, relief: 2 }, burst, "classic"],
    [{ width: 124.72, hole: 4.67 }, undefined, "classic"],
  ]) {
    const { hole, thickness: t } = parameters("crest", settings);
    const shape = model("crest", settings, outline, motif);
    const center = shape.boundingBox().max[1] - hole / 2 - 3;
    const cord = pin(hole / 2 - 0.04, t + 6, 0, center, -1);
    clear(shape, cord);
    solid(shape, cord.translate(0.12, 0, 0));
    solid(shape, cord.translate(-0.12, 0, 0));
    const areas = [t - 0.5, t + 0.3, t + 1.1, t + 1.9, t + 2.7].map((z) =>
      shape.slice(z).area(),
    );
    assert.ok(areas.every((a, i) => a > 0 && (!i || a < areas[i - 1])));
    solid(shape, pin(0.4, 0.2, 0, center + hole / 2 + 1, t + 0.2));
  }
});

test("Caddy has two open, unequal-height pen wells, closed floors and a usable tray", () => {
  for (const [settings, outline, motif] of [
    [limits("caddy", "min"), summit, "minimal"],
    [limits("caddy", "max"), burst, "radial"],
    [{ width: 110, bore: 32, wall: 4, height: 42 }, burst, "classic"],
    [{ height: 89.7, bore: 21.55, wall: 2.35 }, undefined, "classic"],
  ]) {
    const { height, bore, wall } = parameters("caddy", settings);
    const shape = model("caddy", settings, outline, motif);
    const { min, max } = shape.boundingBox();
    assert.ok(Math.abs(max[2] - height) < 0.001);
    const floor = wall + 0.8,
      r = bore / 2 + wall;
    const y = max[1] - r - 2.5;
    for (const side of [-1, 1]) {
      const h = side > 0 ? height * 0.76 : height;
      const x = (min[0] + max[0]) / 2 + side * (r + 3);
      const pen = pin(bore / 2 - 0.04, height + 10, x, y, floor + 0.05);
      clear(shape, pen);
      solid(shape, pen.translate(0, 0, -0.1));
      solid(shape, pen.translate(0.12, 0, 0));
      solid(shape, pin(0.25, 0.2, x + r - 0.6, y, h - 0.5));
      clear(shape, pin(r + 1, 0.5, x, y, h + 0.02));
    }
    clear(shape, pin(10, 5, 0, 0, floor + 2.1));
    solid(shape, pin(10, 0.5, 0, 0, floor - 0.6));
    assert.ok(shape.slice(floor + 3).numContour() >= 6);
  }
});

test("Outline, motif and emblem each change the physical print independently", () => {
  for (const kind of ["crest", "caddy"]) {
    const initial = model(kind, {}, summit);
    const alternative = model(kind, {}, burst);
    const base = initial.slice(0.25);
    assert.ok(base.subtract(alternative.slice(0.25)).area() > 100);
    const fine = model(kind, {}, summit, "radial");
    const sparse = model(kind, {}, summit, "minimal");
    assert.ok(
      fine.volume() > initial.volume() && initial.volume() > sparse.volume(),
    );
    const mark = model(kind, {}, summit, "classic", hollow);
    const { thickness, wall, relief } = parameters(kind);
    const z = kind === "crest" ? thickness + 2.3 : wall + 0.8;
    const center = pin(0.6, 0.12, 0, 0, z + relief - 0.2);
    solid(initial, center);
    clear(mark, center);
    clear(initial, center.translate(0, 0, 0.3));
    solid(mark, center.translate(0, 0, -relief));
  }
});
