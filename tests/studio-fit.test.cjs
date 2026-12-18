const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parameters,
  fitOptions,
  designs,
} = require("../app/studio/designs.cjs");
const { createFitParts, createParts } = require("../app/studio/solids.cjs");
const { inspectTriangles } = require("../app/mesh-worker.cjs");

let kernel;
const art = new Uint8Array(192 * 192).fill(255);
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
});
const volume = (set) => set.parts.reduce((sum, p) => sum + p.shape.volume(), 0);
const overlap = (a, b) => Math.abs(a.intersect(b).volume());
const clear = (a, b) => assert.ok(overlap(a, b) < 1e-4, "Solid parts collide");
const collides = (a, b) =>
  assert.ok(overlap(a, b) > 1e-3, "Expected a mechanical stop");

function inspectSet(kind, values) {
  const samples = createFitParts(kernel, kind, values);
  assert.deepEqual(samples.values, parameters(kind, values));
  assert.deepEqual(samples.gaps, fitOptions(kind, values));
  assert.equal(samples.parts.length, 4);
  assert.equal(
    samples.parts[0].name,
    kind === "stand" ? "tab-gauge" : "body-gauge",
  );
  const positioned = [];
  for (const [
    i,
    { shape, name, offset, rotation },
  ] of samples.parts.entries()) {
    if (i) {
      const label = samples.gaps[i - 1].toFixed(3).replace(/0$/, "");
      assert.equal(
        name,
        (kind === "stand"
          ? "socket-" + samples.values.angle + "deg-"
          : "ring-") +
          label +
          "mm",
      );
    }
    assert.equal(rotation, 0);
    assert.equal(shape.status(), "NoError");
    assert.equal(shape.decompose().length, 1);
    const mesh = shape.getMesh();
    const array = new Float32Array(mesh.triVerts.length * 3);
    mesh.triVerts.forEach((index, j) =>
      array.set(mesh.vertProperties.subarray(3 * index, 3 * index + 3), j * 3),
    );
    const { report } = inspectTriangles(array);
    for (const field of [
      "invalid",
      "boundaryEdges",
      "nonManifoldEdges",
      "inconsistentEdges",
      "duplicates",
      "degenerate",
    ])
      assert.equal(report[field], 0, name + " " + field);
    assert.equal(report.components, 1);
    assert.ok(report.signedVolume > 0);
    assert.ok(
      Array.from(mesh.runOriginalID).some((id) => samples.highlights.has(id)),
    );
    assert.ok(Math.abs(shape.boundingBox().min[2]) < 1e-6);
    assert.ok(shape.slice(0.01).area() > 40, "Sufficient flat print face");
    const translated = shape.translate(...offset);
    for (const prior of positioned) clear(translated, prior);
    positioned.push(translated);
  }
  const full = createParts(kernel, kind, values, art);
  assert.ok(volume(samples) < volume(full));
  return samples;
}

test("Fit options preserve the selected precision and remain distinct and in bounds", () => {
  assert.deepEqual(fitOptions("stand"), [0.17, 0.22, 0.27]);
  assert.deepEqual(fitOptions("capsule"), [0.25, 0.35, 0.45]);
  for (const kind of ["stand", "capsule"]) {
    const { min, max } = designs[kind].fields.gap;
    for (let i = min * 1000; i <= max * 1000; i++) {
      const gap = i / 1000;
      const options = fitOptions(kind, { gap });
      assert.equal(options.length, 3);
      assert.ok(options.includes(gap));
      assert.ok(
        options[0] >= min &&
          options[2] <= max &&
          options[0] < options[1] &&
          options[1] < options[2],
      );
    }
  }
  assert.throws(() => fitOptions("dock"), /stand and capsule/);
  assert.throws(() => fitOptions("stand", { angle: 17 }), /degrees/);
  assert.throws(
    () => createFitParts(kernel, "capsule", { gap: 0.99 }),
    /clearance/,
  );
  assert.throws(
    () => createFitParts(kernel, "stand", { gap: NaN }),
    /clearance/,
  );
});

test("Stand samples match one production tab and the selected angled socket through insertion", () => {
  for (const angle of [0, 10, 20, 30]) {
    const rad = (angle * Math.PI) / 180;
    for (const gap of [0.12, 0.22, 0.381, 0.5]) {
      const {
        parts: [gauge, ...mates],
        gaps,
      } = inspectSet("stand", { gap, angle });
      const oriented = gauge.shape.rotate([90 - angle, 0, 0]);
      const seat = (lift, x = 0) =>
        oriented.translate(
          x,
          3 + 3 * Math.cos(rad) + lift * Math.sin(rad),
          16 - 3 * Math.sin(rad) + lift * Math.cos(rad),
        );
      for (const [i, { shape }] of mates.entries()) {
        for (const lift of [0, 2, 6, 10, 13, 16]) clear(seat(lift), shape);
        collides(seat(-0.1), shape);
        clear(seat(0, gaps[i] - 0.01), shape);
        collides(seat(0, gaps[i] + 0.01), shape);
        const {
          parts: [base, cradle],
        } = createParts(kernel, "stand", { angle, gap: gaps[i] }, art);
        const shift = [27, -33 + 1.8 * angle - 3, 0];
        clear(seat(0).translate(...shift), base.shape);
        const full = cradle.shape
          .rotate([cradle.rotation, 0, 0])
          .translate(...cradle.offset);
        clear(full, shape.translate(...shift));
      }
    }
  }
});

test("The full stand has an open charge lead path and the support and base print flat", () => {
  for (const slot of [8, 23]) {
    const {
      parts: [base, cradle],
    } = createParts(kernel, "stand", { slot }, art);
    for (const part of [base, cradle]) {
      assert.ok(Math.abs(part.shape.boundingBox().min[2]) < 1e-6);
      assert.ok(part.shape.slice(0.1).area() > 100);
    }
    // In the print orientation the phone rests at y=26. Check the opening
    // through the whole shelf and lip, and that the shoulders still exist.
    const plug = kernel.Manifold.cube([20, 20, slot + 10]).translate(
      -10,
      10,
      0,
    );
    clear(plug, cradle.shape);
    collides(plug.translate(2, 0, 0), cradle.shape);
    collides(plug.translate(-2, 0, 0), cradle.shape);
  }
});

test("Capsule rings reproduce the full slip fit, ten millimetre stop and radial clearance", () => {
  for (const values of [
    { bore: 20, wall: 1.8, depth: 25, gap: 0.15 },
    { gap: 0.35 },
    { gap: 0.317 },
    { bore: 65, wall: 4, depth: 100, gap: 0.8 },
  ]) {
    const {
      parts: [gauge, ...mates],
      gaps,
    } = inspectSet("capsule", values);
    const plug = gauge.shape.rotate([180, 0, 0]).translate(0, 0, 12);
    for (const [i, { shape }] of mates.entries()) {
      const gap = gaps[i];
      for (const lift of [0, 2, 5, 8, 10])
        clear(plug.translate(0, 0, lift), shape);
      collides(plug.translate(0, 0, -0.1), shape);
      clear(plug.translate(gap - 0.01, 0, 0), shape);
      collides(plug.translate(gap + 0.01, 0, 0), shape);
      const {
        parts: [body, cap],
        values: p,
      } = createParts(kernel, "capsule", { ...values, gap }, art);
      const top = p.depth + p.wall;
      const lid = cap.shape.rotate([180, 0, 0]).translate(0, 0, top + p.wall);
      for (const lift of [0, 5, 10]) {
        clear(lid.translate(0, 0, lift), body.shape);
        clear(lid.translate(0, 0, lift), gauge.shape.translate(0, 0, top - 12));
        clear(
          shape.rotate([180, 0, 0]).translate(0, 0, top + lift),
          body.shape,
        );
      }
      collides(lid.translate(0, 0, -0.1), body.shape);
      collides(lid.translate(gap + 0.01, 0, 0), body.shape);
    }
  }
});
