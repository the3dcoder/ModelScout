const test = require("node:test");
const assert = require("node:assert/strict");
const {
  designs,
  fitOptions,
  parameters,
} = require("../app/studio/designs.cjs");
const {
  createParts,
  createFitParts,
  markContours,
} = require("../app/studio/solids.cjs");
const { buildModel } = require("../app/studio/models.cjs");
const { inspectTriangles } = require("../app/mesh-worker.cjs");

let kernel;
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
});
const art = new Uint8Array(192 * 192).fill(255);
const bound = (kind, end) =>
  Object.fromEntries(
    Object.entries(designs[kind].fields).map(([key, f]) => [
      key,
      f.options ? f.options.at(end === "min" ? 0 : -1) : f[end],
    ]),
  );
const kits = [
  {},
  bound("fieldkit", "min"),
  bound("fieldkit", "max"),
  {
    logLength: 165,
    pencilLength: 50,
    logDiameter: 12,
    pencilDiameter: 14,
    allowance: 0.417,
    wall: 3.185,
    gap: 0.392,
    relief: 1.765,
  },
  { logLength: 95, pencilLength: 95, logDiameter: 13, pencilDiameter: 13 },
];
const overlap = (a, b) => Math.abs(a.intersect(b).volume());
const clear = (a, b) =>
  assert.ok(overlap(a, b) < 1e-4, "Unexpected interference");
const hit = (a, b) =>
  assert.ok(overlap(a, b) > 1e-3, "Expected a physical stop");
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, a + " != " + b);
const position = ({ shape, rotation, offset }) =>
  shape.rotate([rotation, 0, 0]).translate(...offset);

function checkJoint(tray, lid, gap) {
  for (const lift of [0, 2, 4, 7]) clear(tray, lid.translate(0, 0, lift));
  hit(tray, lid.translate(0, 0, -0.05));
  // The diagonal check probes the rounded corners as well as the flat faces.
  for (const [x, y] of [
    [1, 0],
    [0, -1],
    [Math.SQRT1_2, Math.SQRT1_2],
  ]) {
    const shift = (d) => lid.translate(d * x, d * y, 0);
    clear(tray, shift(gap - 0.02));
    hit(tray, shift(gap + 0.04));
  }
}

test("Shared contour measurements preserve off-center artwork bounds and reject invalid masks", () => {
  const mask = new Uint8Array(192 * 192);
  for (let y = 20; y < 30; y++) mask.fill(255, y * 192 + 10, y * 192 + 40);
  const { loops, ...bounds } = markContours(mask);
  assert.equal(loops.length, 1);
  assert.deepEqual(bounds, { x0: 10, x1: 40, y0: 20, y1: 30, span: 30 });
  assert.throws(() => markContours(new Uint8Array(10)), /artwork/);
  assert.throws(() => markContours(mask.fill(0)), /empty/);
  for (let y = 0; y < 192; y += 10)
    for (let x = 0; x < 192; x += 10) mask[y * 192 + x] = 255;
  assert.throws(() => markContours(mask), /too detailed/);
});

test("Field kit wells fit both measured items, stop their ends and clear the closed lid", () => {
  for (const values of kits) {
    const { parts, values: p } = createParts(kernel, "fieldkit", values, art);
    const [tray, cap] = parts.map((part) => part.shape);
    clear(position(parts[0]), position(parts[1]));
    const { allowance: a, wall: w, logDiameter, pencilDiameter } = p;
    const roof = w + Math.max(logDiameter, pencilDiameter) + 2 * a;
    const height = roof + p.relief;
    const width = Math.max(p.logLength, p.pencilLength) + 2 * (w + a);
    const depth = logDiameter + pencilDiameter + 4 * a + 3 * w;
    for (const [i, shape] of [tray, cap].entries()) {
      const { min, max } = shape.boundingBox();
      near(min[2], 0);
      near(max[0] - min[0], width + i * 2 * (w + p.gap));
      near(max[1] - min[1], depth + i * 2 * (w + p.gap));
      near(max[2], i ? 7 + w : height);
      assert.ok(shape.slice(0.01).area() > 1000);
    }
    const lid = cap.rotate([180, 0, 0]).translate(0, 0, height + w);
    checkJoint(tray, lid, p.gap);
    for (const [length, d, y] of [
      [p.logLength, logDiameter, (pencilDiameter + 2 * a + w) / 2],
      [p.pencilLength, pencilDiameter, -(logDiameter + 2 * a + w) / 2],
    ]) {
      const item = kernel.Manifold.cylinder(length, d / 2, d / 2, 64)
        .rotate([0, 90, 0])
        .translate(-length / 2, y, roof - d / 2 - a);
      clear(tray, item);
      clear(lid, item);
      for (const direction of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, -1],
      ]) {
        const shift = (distance) =>
          item.translate(...direction.map((n) => n * distance));
        clear(tray, shift(a - 0.01));
        hit(tray, shift(a + 0.05));
      }
    }
    const divider = (pencilDiameter - logDiameter) / 2;
    const thumb = kernel.Manifold.cube([6, w / 2, 4]).translate(
      -3,
      divider - w / 4,
      roof - 2,
    );
    clear(tray, thumb);
    hit(tray, thumb.translate(15, 0, 0));
  }
});

test("Field kit grip grooves and internal artwork stay out of the seating surfaces", () => {
  const make = (motif, mask = art) =>
    createParts(kernel, "fieldkit", {}, mask, motif).parts[1].shape;
  const hollow = art.slice();
  for (let y = 60; y < 132; y++) hollow.fill(0, y * 192 + 60, y * 192 + 132);
  const { wall, relief } = parameters("fieldkit");
  const center = kernel.Manifold.cube([1, 1, 0.25]).translate(
    -0.5,
    -0.5,
    wall + relief - 0.3,
  );
  const lid = make("classic");
  hit(lid, center);
  clear(lid, center.translate(0, 0, 0.4));
  clear(make("classic", hollow), center);
  assert.ok(make("minimal").volume() > lid.volume());
  assert.ok(make("radial").volume() < lid.volume());
});

test("Field kit coupons reproduce the lid depth and per-side clearance at all limits", () => {
  assert.deepEqual(fitOptions("fieldkit"), [0.25, 0.35, 0.45]);
  for (const [key, field] of Object.entries(designs.fieldkit.fields)) {
    for (const n of [NaN, field.min - 0.01, field.max + 0.01]) {
      assert.throws(() => parameters("fieldkit", { [key]: n }), /between/);
    }
  }
  for (const values of kits) {
    const {
      parts,
      gaps,
      values: p,
    } = createFitParts(kernel, "fieldkit", values);
    assert.equal(parts[0].name, "tray-gauge");
    const placed = [];
    for (const part of parts) {
      const piece = position(part);
      for (const previous of placed) clear(piece, previous);
      placed.push(piece);
    }
    assert.equal(gaps.length, 3);
    assert.ok(gaps.includes(p.gap));
    for (const [i, gap] of gaps.entries()) {
      assert.ok(gap >= 0.15 && gap <= 0.8);
      if (i) near(gap - gaps[i - 1], 0.1);
      const sample = parts[i + 1];
      assert.equal(
        sample.name,
        "lid-" + gap.toFixed(3).replace(/0$/, "") + "mm",
      );
      const lid = sample.shape.rotate([180, 0, 0]).translate(0, 0, 9 + p.wall);
      checkJoint(parts[0].shape, lid, gap);
    }
  }
});

test("Stand clears the specified case envelope above the base at every indexed tilt", () => {
  for (const angle of designs.stand.fields.angle.options) {
    for (const sizes of [bound("stand", "min"), {}, bound("stand", "max")]) {
      const { parts, values: p } = createParts(
        kernel,
        "stand",
        { ...sizes, angle },
        art,
      );
      const [base, cradle] = parts.map(position);
      clear(base, cradle);
      clear(base, cradle.translate(p.gap - 0.01, 0, 0));
      hit(base, cradle.translate(p.gap + 0.01, 0, 0));
      const support = parts[1].shape;
      near(support.boundingBox().max[1], 26 + p.back);
      for (const [width, height] of [
        [45, 225],
        [225, 45],
      ]) {
        const phone = kernel.Manifold.cube([
          width,
          height,
          p.slot - 0.1,
        ]).translate(-width / 2, 26.05, 6.05);
        clear(support, phone);
        hit(support, phone.translate(0, -0.1, 0));
        hit(support, phone.translate(0, 0, -0.1));
        hit(support, phone.translate(0, 0, 0.1));
        clear(base, position({ ...parts[1], shape: phone }));
      }
    }
  }
});

test("Binary STLs and GLBs preserve the print dimensions and preview transforms", async () => {
  const { STLLoader } = await import("three/addons/loaders/STLLoader.js");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { Box3, Vector3 } = await import("three");
  for (const [kind, fit] of [
    ["fieldkit", false],
    ["fieldkit", true],
    ["stand", false],
  ]) {
    for (const values of [{}, bound(kind, "min"), bound(kind, "max")]) {
      const model = await buildModel({
        kind,
        fit,
        values,
        art,
        color: "#07534e",
        motif: "classic",
      });
      const expected = fit
        ? createFitParts(kernel, kind, values)
        : createParts(kernel, kind, values, art);
      const { scene } = await new GLTFLoader().parseAsync(model.glb.buffer, "");
      scene.updateMatrixWorld();
      const nodes = scene.children[0].children;
      assert.equal(nodes.length, expected.parts.length);
      for (const [i, part] of model.parts.entries()) {
        const { shape } = expected.parts[i];
        assert.equal(shape.status(), "NoError");
        assert.equal(shape.decompose().length, 1);
        assert.equal(part.buffer.length, 84 + 50 * part.triangles);
        const parsed = new STLLoader().parse(part.buffer.buffer);
        const { report } = inspectTriangles(parsed.attributes.position.array);
        assert.equal(report.triangles, part.triangles);
        assert.equal(report.components, 1);
        for (const key of [
          "invalid",
          "boundaryEdges",
          "nonManifoldEdges",
          "inconsistentEdges",
          "duplicates",
          "degenerate",
        ])
          assert.equal(report[key], 0);
        near(report.signedVolume / 1000, shape.volume() / 1000);
        assert.deepEqual(
          report.dimensions.map((n) => +n.toFixed(2)),
          part.dimensions,
        );
        const node = nodes[i];
        assert.equal(node.name, part.name.replaceAll(".", ""));
        const bounds = position(expected.parts[i]).boundingBox();
        const box = new Box3().setFromObject(node, true);
        const size = box.getSize(new Vector3()).multiplyScalar(1000);
        const center = box.getCenter(new Vector3()).multiplyScalar(1000);
        for (const [axis, dimension] of [size.x, size.z, size.y].entries()) {
          near(dimension, bounds.max[axis] - bounds.min[axis]);
          near(
            [center.x, -center.z, center.y][axis],
            (bounds.max[axis] + bounds.min[axis]) / 2,
          );
        }
      }
    }
  }
});
