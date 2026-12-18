const test = require("node:test");
const assert = require("node:assert/strict");
const { parameters } = require("../app/studio/designs.cjs");
const { gymDesigns } = require("../app/studio/gym-designs.cjs");
const { createParts } = require("../app/studio/solids.cjs");
const { buildModel } = require("../app/studio/models.cjs");

let kernel;
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
});

const block = new Uint8Array(192 * 192).fill(255);
const hollow = block.slice();
for (let y = 60; y < 132; y++) hollow.fill(0, y * 192 + 60, y * 192 + 132);

const bounds = (kind, end) =>
  Object.fromEntries(
    Object.entries(gymDesigns[kind].fields).map(([key, field]) => [
      key,
      field[end],
    ]),
  );
const cases = (kind) => [
  [{}, "classic"],
  [bounds(kind, "min"), "minimal"],
  [bounds(kind, "max"), "radial"],
  [
    kind === "counter"
      ? { diameter: 54, thickness: 5.35, gap: 0.6, relief: 1.875 }
      : { wrapWidth: 84.75, rollDiameter: 36, slot: 8, gap: 0.387 },
    "radial",
  ],
];
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, a + " != " + b);
const overlap = (a, b) => Math.abs(a.intersect(b).volume());
const clear = (a, b) =>
  assert.ok(overlap(a, b) < 1e-4, "Unexpected interference");
const hit = (a, b) => assert.ok(overlap(a, b) > 1e-3, "Missing stop or wall");

function assembled({ shape, assembled }, angle = 0, lift = 0) {
  assert.equal(assembled.rotation, 0);
  const [x, y, z] = assembled.offset;
  return shape.rotate([0, 0, angle]).translate(x, y, z + lift);
}

// A circumscribed polygon encloses every angle of the rotating part. Where
// a shaft is present, leave an inscribed bore for it.
function sweep(r, height, z, bore = 0) {
  const outer = r / Math.cos(Math.PI / 128);
  const cylinder = (radius, h) =>
    kernel.Manifold.cylinder(h, radius, radius, 128);
  let shape = cylinder(outer, height);
  if (bore)
    shape = shape.subtract(cylinder(bore, height + 2).translate(0, 0, -1));
  return shape.translate(0, 0, z);
}

test("Workout dials seat at ten marked positions and must lift to advance", () => {
  for (const [values, motif] of cases("counter")) {
    const { parts, values: p } = createParts(
      kernel,
      "counter",
      values,
      block,
      motif,
    );
    const base = assembled(parts[0]);
    const [, left, right] = parts;
    const r = p.diameter / 2;
    const x = r + 14;
    const seat = 4.6;
    near(left.shape.boundingBox().max[1], r);
    near(left.shape.volume(), right.shape.volume());
    // One shaft and ten index holes, all open through the bed face.
    assert.equal(left.shape.slice(0.01).numContour(), 12);
    for (let i = 0; i < 10; i++) {
      const angle = -36 * i;
      const wheel = assembled(left, angle);
      clear(base, wheel);
      clear(base, assembled(right, angle));
      // Every selected number has raised ink aligned below its arrow.
      const digit = kernel.Manifold.cube([6, 11, 0.2]).translate(
        -x - 3,
        0.725 * r - 5.5,
        seat + p.thickness + p.relief - 0.3,
      );
      hit(wheel, digit);
    }
    const rest = assembled(left);
    clear(rest, assembled(right));
    clear(base, rest.translate(p.gap - 0.02, 0, 0));
    hit(base, rest.translate(p.gap + 0.02, 0, 0));
    hit(base, rest.translate(0, 0, -0.02));
    hit(base, assembled(left, 18));
    const lifted = assembled(left, 18, 3);
    clear(base, lifted);
    const envelope = sweep(r, p.thickness + 2, seat + 3, 4.5 + p.gap - 0.01);
    clear(base, envelope.translate(-x, 0, 0));
    clear(base, envelope.translate(x, 0, 0));
    // The tall post still guides the lifted dial.
    hit(base, lifted.translate(0, p.gap + 0.04, 0));
  }
});

test("Wrap turntable clears its seat through rotation, fits the cloth and releases the roll", () => {
  for (const [values, motif] of cases("wraps")) {
    const { parts, values: p } = createParts(
      kernel,
      "wraps",
      values,
      block,
      motif,
    );
    const base = assembled(parts[0]);
    const table = parts[1].shape;
    const seat = 4.4;
    const top = 7.2;
    const seated = assembled(parts[1]);
    near(table.boundingBox().max[2], top + p.wrapWidth + 4.5);
    near(table.boundingBox().max[0], p.rollDiameter / 2 + 10);
    // Six open windows and the grip. At maximum roll diameter the center
    // pad must remain connected to the full rim by all six spokes.
    assert.equal(base.decompose().length, 1);
    assert.equal(base.slice(0.01).numContour(), 8);
    clear(base, sweep(p.rollDiameter / 2 + 10, top, seat));
    for (const angle of [0, 7.5, 11.25, 15, 37, 92, 183, 275]) {
      clear(base, seated.rotate([0, 0, angle]));
    }
    clear(base, seated.translate(p.gap - 0.02, 0, 0));
    hit(base, seated.translate(p.gap + 0.02, 0, 0));
    hit(base, seated.translate(0, 0, -0.02));

    const { Manifold: M } = kernel;
    const cloth = M.cube([160, p.slot - 0.02, p.wrapWidth]).translate(
      -80,
      -p.slot / 2 + 0.01,
      top + 0.02,
    );
    clear(table, cloth);
    clear(base, cloth.translate(0, 0, seat));
    for (const side of [-1, 1]) {
      hit(table, cloth.translate(0, side * 0.04, 0));
      clear(table, cloth.translate(0, side * 0.12, p.wrapWidth * 0.8));
    }
    const roll = M.cylinder(
      p.wrapWidth,
      p.rollDiameter / 2,
      p.rollDiameter / 2,
      96,
    )
      .subtract(
        M.cylinder(p.wrapWidth + 2, 13.05, 13.05, 96).translate(0, 0, -1),
      )
      .translate(0, 0, top + 0.01);
    for (const lift of [0, p.wrapWidth / 2, p.wrapWidth]) {
      clear(table, roll.translate(0, 0, lift));
    }
    hit(table, roll.translate(0, 0, -0.02));
  }
});

test("Artwork and motif change the physical gym prints without altering mating dimensions", () => {
  for (const kind of Object.keys(gymDesigns)) {
    const make = (motif, art) =>
      createParts(kernel, kind, {}, art, motif).parts;
    const normal = make("classic", block);
    const sparse = make("minimal", block);
    const open = make("classic", hollow);
    assert.ok(normal[0].shape.volume() > open[0].shape.volume());
    near(normal[1].shape.volume(), open[1].shape.volume());
    const changed = kind === "counter" ? 0 : 1;
    assert.notEqual(
      normal[changed].shape.volume(),
      sparse[changed].shape.volume(),
    );
    for (const [key, field] of Object.entries(gymDesigns[kind].fields)) {
      for (const value of [field.min - 0.01, field.max + 0.01, NaN])
        assert.throws(() => parameters(kind, { [key]: value }), /between/);
    }
  }
});

// All overhanging area should be confined to the print bed. Ignore tiny
// projections from float rounding on otherwise vertical numeral edges.
function checkBed(array) {
  let area = 0;
  let bottom = Infinity;
  for (let i = 0; i < array.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.subarray(i, i + 9);
    bottom = Math.min(bottom, az, bz, cz);
    if (Math.max(az, bz, cz) > 0.001) {
      const z = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      area += Math.max(0, -z / 2);
    }
  }
  near(bottom, 0);
  assert.ok(area < 0.001, "Unsupported projected area " + area);
}

test("Gym worker exports bed-facing STLs, a flat layout and a seated assembly", async () => {
  const { STLLoader } = await import("three/addons/loaders/STLLoader.js");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { Box3, Vector3 } = await import("three");
  for (const kind of Object.keys(gymDesigns)) {
    for (const [values, motif] of cases(kind).slice(0, 3)) {
      const model = await buildModel({
        kind,
        values,
        motif,
        art: hollow,
        color: "#0e5e67",
      });
      assert.equal(model.parts.length, kind === "counter" ? 3 : 2);
      const { scene } = await new GLTFLoader().parseAsync(model.glb.buffer, "");
      const assembled = await new GLTFLoader().parseAsync(
        model.assembledGlb.buffer,
        "",
      );
      const { parts } = createParts(kernel, kind, values, hollow, motif);
      scene.updateMatrixWorld();
      const occupied = [];
      for (const [i, part] of model.parts.entries()) {
        assert.ok(part.volume > 0);
        const geo = new STLLoader().parse(part.buffer.buffer);
        checkBed(geo.attributes.position.array);
        const node = scene.getObjectByName(part.name);
        const seated = assembled.scene.getObjectByName(part.name);
        for (let d = 0; d < 3; d++) {
          near(node.position.getComponent(d), parts[i].offset[d]);
          near(seated.position.getComponent(d), parts[i].assembled.offset[d]);
        }
        const box = new Box3().setFromObject(node, true);
        near(box.min.y * 1000, 0);
        for (const other of occupied) assert.ok(!other.intersectsBox(box));
        occupied.push(box);
      }
      const plate = new Box3()
        .setFromObject(scene, true)
        .getSize(new Vector3());
      assert.ok(plate.x <= 0.256 && plate.z <= 0.256);
    }
  }
});
