const test = require("node:test");
const assert = require("node:assert/strict");
const { parameters } = require("../app/studio/designs.cjs");
const { createParts } = require("../app/studio/solids.cjs");
const { buildModel } = require("../app/studio/models.cjs");
const { inspectTriangles } = require("../app/mesh-worker.cjs");

let kernel;
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
});

const art = new Uint8Array(192 * 192).fill(255);
const near = (n, expected) =>
  assert.ok(Math.abs(n - expected) < 0.001, n + " != " + expected);

function checkPrint(triangles) {
  const { report } = inspectTriangles(triangles);
  assert.equal(report.components, 1);
  assert.ok(report.signedVolume > 0);
  for (const field of [
    "invalid",
    "boundaryEdges",
    "nonManifoldEdges",
    "inconsistentEdges",
    "duplicates",
    "degenerate",
  ])
    assert.equal(report[field], 0, field);
  return report;
}

test("Glitchfin stays one closed shell with the requested height, fin reach and band diameter", () => {
  for (const [input, motif] of [
    [{ height: 55, finReach: 20, band: 37 }, "radial"],
    [{ height: 120, finReach: 9, band: 25 }, "minimal"],
    [{ height: 84.75, finReach: 10.73, band: 30.5 }, "classic"],
  ]) {
    const { parts, values: p } = createParts(kernel, "pal", input, art, motif);
    assert.equal(parts.length, 1);
    const [{ shape, offset, rotation }] = parts;
    assert.deepEqual(offset, [0, 0, 0]);
    assert.equal(rotation, 0);
    assert.equal(shape.status(), "NoError");
    assert.equal(shape.decompose().length, 1);
    assert.equal(shape.genus(), 0);
    near(shape.boundingBox().min[2], 0);
    const k = p.height / 80;
    assert.ok(shape.slice(0.01).area() > 3000 * k * k);
    assert.ok(shape.slice(15 * k).area() > 550 * k * k);
    const seat = 29.5 * Math.sqrt(1 - (p.band / (70 * k)) ** 2);
    const edge = shape.slice((42.5 + seat + 1.4) * k).bounds();
    near(edge.max[0] - edge.min[0], p.band);

    // Check the float32 print triangles as well as the Manifold solid.
    const { vertProperties, triVerts } = shape.getMesh();
    const triangles = new Float32Array(triVerts.length * 3);
    triVerts.forEach((v, i) =>
      triangles.set(vertProperties.subarray(v * 3, v * 3 + 3), i * 3),
    );
    const report = checkPrint(triangles);
    near(report.dimensions[0], 70 * k + 2 * p.finReach);
    assert.ok(report.dimensions[1] > 75 * k);
    near(report.dimensions[2], p.height);
  }
  for (const invalid of [
    { height: 54.9 },
    { height: 120.1 },
    { finReach: 0 },
    { band: 38 },
  ])
    assert.throws(() => parameters("pal", invalid), /between/);
});

test("The face, fins, star and forked tail have raised geometry and use the selected palette", () => {
  const tones = {
    body: "#209899",
    belly: "#8fe3eb",
    fins: "#eeeabb",
    glasses: "#ce8933",
    hat: "#ffd239",
  };
  const {
    parts: [{ shape }],
    paints,
  } = createParts(
    kernel,
    "pal",
    {},
    art,
    "classic",
    undefined,
    undefined,
    tones,
  );
  const surface = (x, z, color, rear = false) => {
    const y = rear ? 90 : -90;
    const [hit] = shape.rayCast([x, y, z], [x, -y, z]);
    assert.ok(hit, "Missing surface at " + x + ", " + z);
    assert.equal(paints.get(hit.originalID), color);
    return Math.abs(hit.position[1]);
  };
  surface(0, 60, tones.body);
  surface(0, 26, tones.belly);
  surface(10, 70, tones.hat);
  surface(0, 74, "#fff3b0");
  assert.ok(surface(0, 48.8, tones.glasses) > 30);
  assert.ok(surface(0, 33.2, "#3a2a2a") > 30);
  for (const s of [-1, 1]) {
    assert.ok(surface(s * 12.7, 48.7, "#202028") > 29);
    surface(s * 12.7 - 1.75, 50.75, "#ffffff");
    surface(s * 20.82, 48.7, tones.glasses);
    surface(s * 41, 47, tones.fins);
    surface(s * 19.6, 56.5, tones.belly, true);
    // Probe the full thickness of the fin root where it joins the cheek.
    assert.deepEqual(
      shape.windingNumber([0, 2, 4, 6].map((y) => [35 * s, y, 42.5])),
      [1, 1, 1, 1],
    );
  }
  assert.ok(surface(14, 52, tones.fins, true) > 40);
  assert.ok(surface(14, 31, tones.fins, true) > 40);
  assert.ok(surface(15, 42, tones.body, true) < 30);
  // The unpainted plinth picks up the Studio color control.
  surface(0.3, 3.1, undefined);
});

test("The worker exports a full-depth STL, matching 3MF and multicolor Glitchfin preview", async () => {
  const model = await buildModel({
    kind: "pal",
    art,
    motif: "classic",
    color: "#2c5574",
    values: {},
  });
  assert.equal(model.parts.length, 1);
  const [part] = model.parts;
  assert.equal(part.name, "glitchfin");
  assert.equal(part.dimensions[0], 96);
  assert.equal(part.dimensions[2], 80);
  assert.equal(part.buffer.length, 84 + 50 * part.triangles);
  const { STLLoader } = await import("three/addons/loaders/STLLoader.js");
  const stl = new STLLoader().parse(part.buffer.buffer);
  const report = checkPrint(stl.attributes.position.array);
  assert.equal(report.triangles, part.triangles);
  assert.deepEqual(
    report.dimensions.map((n) => +n.toFixed(2)),
    part.dimensions,
  );
  stl.computeBoundingBox();
  near(stl.boundingBox.min.z, 0);

  const { unzipSync } = await import("three/addons/libs/fflate.module.js");
  const xml = new TextDecoder().decode(
    unzipSync(model.printPackage)["3D/3dmodel.model"],
  );
  assert.equal(xml.match(/<triangle /g)?.length, part.triangles);
  assert.match(xml, /unit="millimeter"/);

  const bytes = Buffer.from(model.glb);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  const gltf = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  const { Color } = await import("three");
  const colors = new Set(
    gltf.meshes.flatMap(({ primitives }) =>
      primitives.map(({ material }) => {
        const rgba =
          gltf.materials[material].pbrMetallicRoughness.baseColorFactor;
        return rgba ? new Color().fromArray(rgba).getHexString() : "ffffff";
      }),
    ),
  );
  for (const color of [
    "4fbff7",
    "a7dffb",
    "e7e2cf",
    "c8902e",
    "ffd45c",
    "2c5574",
  ]) {
    assert.ok(colors.has(color), "Missing exported color " + color);
  }
});
