const test = require("node:test");
const assert = require("node:assert/strict");
const {
  designs,
  fitOptions,
  parameters,
} = require("../app/studio/designs.cjs");
const { createParts, createFitParts } = require("../app/studio/solids.cjs");
const { buildModel } = require("../app/studio/models.cjs");
const { inspectTriangles } = require("../app/mesh-worker.cjs");

let kernel;
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
});

const kinds = ["screwcache", "rockcache", "stumpcache"];
const art = new Uint8Array(192 * 192).fill(255);
const hollow = Uint8Array.from(art, (_, i) =>
  Math.hypot((i % 192) - 96, Math.floor(i / 192) - 96) < 60 ? 0 : 255,
);
const bound = (kind, limit) =>
  Object.fromEntries(
    Object.entries(designs[kind].fields).map(([key, field]) => [
      key,
      field[limit],
    ]),
  );
const pin = (r, height, z) =>
  kernel.Manifold.cylinder(height, r, r, 120).translate(0, 0, z);
const near = (a, b, tolerance = 0.001) =>
  assert.ok(Math.abs(a - b) < tolerance, a + " differs from " + b);
const clear = (shape, probe) =>
  near(shape.intersect(probe).volume(), 0, 0.0001);
const hit = (shape, probe) =>
  assert.ok(shape.intersect(probe).volume() > 0.001);
const assembled = ({ shape, assembled: { rotation, offset } }) =>
  shape.rotate([rotation, 0, 0]).translate(...offset);

function checkPrintLayout(parts) {
  const boxes = [];
  for (const { shape, offset, rotation } of parts) {
    assert.equal(shape.status(), "NoError");
    assert.equal(shape.decompose().length, 1);
    assert.ok(shape.volume() > 0);
    assert.equal(rotation, 0);
    near(shape.boundingBox().min[2], 0);
    assert.ok(shape.slice(0.02).area() > 80);
    const box = shape.translate(...offset).boundingBox();
    for (const other of boxes) {
      assert.ok(
        [0, 1].some(
          (axis) =>
            box.min[axis] > other.max[axis] + 1 ||
            box.max[axis] < other.min[axis] - 1,
        ),
      );
    }
    boxes.push(box);
  }
}

// Probe radial clearance halfway down the thread, at varying angular
// offsets. Check the physical limits of both parts and the seat itself.
function checkClosure(body, seated, shoulder, gap, wall) {
  clear(body, seated);
  hit(body, seated.translate(0, 0, -0.03));
  hit(body, seated.translate(0, 0, 2.5));
  const z = shoulder - 6.427;
  const radii = [];
  for (let a = 0.11; a < 2 * Math.PI; a += 0.33) {
    const ray = [
      [0, 0, z],
      [130 * Math.cos(a), 130 * Math.sin(a), z],
    ];
    const [socketFace, exterior] = body.rayCast(...ray);
    const [interior, screwFace] = seated.rayCast(...ray);
    const socket = socketFace.distance * 130;
    const plug = screwFace.distance * 130;
    assert.ok(exterior.distance * 130 - socket >= wall - 0.01);
    assert.ok(plug - interior.distance * 130 >= wall - 0.01);
    near(socket - plug, gap, 0.003);
    radii.push(plug);
  }
  near(Math.max(...radii) - Math.min(...radii), 1.2, 0.025);
}

test("All cache sizes retain the declared log space, wall thickness and seated plug clearance", () => {
  for (const kind of kinds) {
    const min = bound(kind, "min");
    const max = bound(kind, "max");
    assert.equal(designs[kind].goal, "Functional");
    for (const field of Object.keys(min)) {
      for (const n of [NaN, min[field] - 0.1, max[field] + 0.1])
        assert.throws(() => parameters(kind, { [field]: n }), /between/i);
    }
    for (const [values, motif] of [
      [min, "minimal"],
      [{}, "classic"],
      [max, "radial"],
      [{ ...max, depth: min.depth, gap: min.gap }, "minimal"],
      [{ ...min, wall: max.wall, gap: 0.487, depth: max.depth }, "radial"],
    ]) {
      const { parts, values: p } = createParts(
        kernel,
        kind,
        values,
        art,
        motif,
      );
      assert.equal(parts.length, 2);
      checkPrintLayout(parts);
      const [body, lid] = parts.map((part) => part.shape);
      const [shell, cover] = parts.map(assembled);
      const stone = kind === "rockcache";
      near(shell.boundingBox().min[2], 0);
      near(
        cover.boundingBox().min[2],
        stone ? 0.7 : body.boundingBox().max[2] - 11.8,
      );
      clear(shell, cover);
      const top = body.boundingBox().max[2];
      const plugHeight = lid.boundingBox().max[2] - 11.8;
      const shoulder = stone ? top - plugHeight - 0.7 : top;
      const closed = stone
        ? cover.rotate([180, 0, 0]).translate(0, 0, top)
        : cover;
      checkClosure(body, closed, shoulder, p.gap, p.wall);
      const floor = shoulder - 12.8 - p.depth;
      const r = p.bore / 2;
      assert.ok(floor >= p.wall - 0.001);
      const log = pin(r, p.depth - 0.01, floor + 0.005);
      clear(body, log);
      clear(closed, log);
      clear(body, pin(r, top, floor + 0.005));
      hit(body, log.translate(0.08, 0, 0));
      hit(body, log.translate(0, 0, -0.08));
      const wall = pin(
        r + p.wall - 0.03,
        p.depth - 0.01,
        floor + 0.005,
      ).subtract(pin(r + 0.03, p.depth + 1, floor));
      near(wall.subtract(body).volume(), 0, 0.0001);
    }
  }
});

test("The tightest thread opens through more than two turns without touching the rim", () => {
  for (const kind of kinds) {
    const { parts } = createParts(kernel, kind, { gap: 0.2 }, art);
    const [body, lid] = parts.map(assembled);
    const sign = kind === "rockcache" ? -1 : 1;
    for (let degrees = 17; degrees < 925; degrees += 47) {
      const turn = sign * degrees;
      const moving = lid.rotate([0, 0, turn]).translate(0, 0, (5 * turn) / 360);
      clear(body, moving);
    }
    hit(body, lid.rotate([0, 0, 180]));
  }
});

test("The ring gauges preserve the full profile and radial steps, including custom gaps", () => {
  for (const [kind, values, expected] of [
    ["screwcache", bound("screwcache", "min"), [0.2, 0.3, 0.4]],
    ["rockcache", { gap: 0.387 }, [0.287, 0.387, 0.487]],
    ["stumpcache", bound("stumpcache", "max"), [0.4, 0.5, 0.6]],
  ]) {
    assert.deepEqual(fitOptions(kind, values), expected);
    const { parts, gaps, values: p } = createFitParts(kernel, kind, values);
    checkPrintLayout(parts);
    assert.equal(parts.length, 4);
    assert.deepEqual(gaps, expected);
    const [plug, ...rings] = parts;
    assert.equal(plug.name, "thread-gauge");
    const seated = plug.shape.rotate([180, 0, 0]).translate(0, 0, 14.3);
    near(seated.boundingBox().min[2], 0.5);
    for (const [i, { name, shape }] of rings.entries()) {
      assert.equal(
        name,
        "thread-ring-" + gaps[i].toFixed(3).replace(/0$/, "") + "mm",
      );
      near(shape.boundingBox().max[2], 12.3);
      checkClosure(shape, seated, 12.3, gaps[i], p.wall);
    }
  }
});

test("Artwork changes inside the lid without changing the grip, throat or decorative face", () => {
  for (const kind of kinds) {
    const { parts, values: p } = createParts(kernel, kind, {}, art);
    const alternate = createParts(kernel, kind, {}, hollow);
    const [body, lid] = parts.map((part) => part.shape);
    const other = alternate.parts[1].shape;
    near(body.volume(), alternate.parts[0].shape.volume());
    const face = lid.boundingBox().max[2] - 11.8;
    const center = pin(0.3, 0.2, face + p.relief - 0.25);
    hit(lid, center);
    clear(other, center);
    clear(lid, center.translate(0, 0, 0.3));
    near(lid.slice(0.2).area(), other.slice(0.2).area());
    assert.ok(lid.slice(0.2).numContour() > 1);
    const simple = createParts(kernel, kind, {}, art, "minimal");
    assert.ok(Math.abs(simple.parts[0].shape.volume() - body.volume()) > 0.1);
  }
});

test("Worker exports keep STLs on the bed and close only the assembled preview", async () => {
  const { STLLoader } = await import("three/addons/loaders/STLLoader.js");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { Box3 } = await import("three");
  for (const [kind, fit] of [
    ["screwcache", false],
    ["rockcache", false],
    ["stumpcache", false],
    ["rockcache", true],
  ]) {
    const model = await buildModel({
      kind,
      fit,
      values: {},
      art,
      motif: "classic",
      color: "#795e45",
    });
    const { scene } = await new GLTFLoader().parseAsync(model.glb.buffer, "");
    const nodes = scene.children[0].children;
    assert.equal(nodes.length, fit ? 4 : 2);
    assert.equal(model.parts.length, nodes.length);
    if (fit) assert.equal(model.assembledGlb, undefined);
    else {
      const { scene: closed } = await new GLTFLoader().parseAsync(
        model.assembledGlb.buffer,
        "",
      );
      const [body, lid] = closed.children[0].children;
      const bounds = (node) => new Box3().setFromObject(node, true);
      scene.updateMatrixWorld();
      closed.updateMatrixWorld();
      assert.ok(bounds(nodes[0]).max.x < bounds(nodes[1]).min.x);
      near(bounds(body).min.y * 1000, 0);
      near(lid.position.x, 0);
      near(body.position.x, 0);
      const stone = kind === "rockcache";
      if (stone) near(bounds(lid).min.y * 1000, 0.7);
      else near((bounds(body).max.y - bounds(lid).min.y) * 1000, 11.8);
      near(Math.abs(body.quaternion.x), stone ? 1 : 0);
      near(Math.abs(lid.quaternion.x), stone ? 0 : 1);
    }
    for (const [i, part] of model.parts.entries()) {
      assert.equal(nodes[i].name, part.name.replaceAll(".", ""));
      assert.equal(part.buffer.length, 84 + 50 * part.triangles);
      const geometry = new STLLoader().parse(part.buffer.buffer);
      geometry.computeBoundingBox();
      near(geometry.boundingBox.min.z, 0);
      // Only shallow face engravings and finger wells need short bridges.
      // The neck, branch and helical flanks stay within 45 degrees.
      const { position, normal } = geometry.attributes;
      for (let j = 0; j < position.count; j++) {
        if (position.getZ(j) > 5.21)
          assert.ok(normal.getZ(j) > -0.708, part.name + " overhang");
      }
      const { report } = inspectTriangles(geometry.attributes.position.array);
      assert.equal(report.components, 1);
      assert.ok(report.signedVolume > 0);
      for (const key of [
        "invalid",
        "boundaryEdges",
        "nonManifoldEdges",
        "inconsistentEdges",
        "duplicates",
        "degenerate",
      ])
        assert.equal(report[key], 0, part.name + " " + key);
    }
  }
});
