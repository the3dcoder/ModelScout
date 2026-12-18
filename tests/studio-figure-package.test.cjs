const test = require("node:test");
const assert = require("node:assert/strict");
const { buffer } = require("node:stream/consumers");
const { crc32 } = require("node:zlib");
const { fromBufferPromise } = require("yauzl");
const { DOMParser } = require("@xmldom/xmldom");
const { inspectTriangles } = require("../app/mesh-worker.cjs");
const { figurePackage } = require("../app/studio/figure-package.cjs");

let kernel, zipSync, BufferGeometry;
test.before(async () => {
  kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
  ({ zipSync } = await import("three/addons/libs/fflate.module.js"));
  ({ BufferGeometry } = await import("three"));
});

// Two differently colored overlapping solids, with optional hard-normal
// seams. The middle palette entry deliberately has no triangles.
function fixture(split = false) {
  const { Manifold: M } = kernel;
  const foot = M.cube([10.25, 12, 5]).asOriginal();
  const crown = M.cube([5, 7, 3]).translate(2, 2, 4).asOriginal();
  const body = foot.add(crown).translate(-3, -0.125, 0);
  const data = (split ? body.calculateNormals(0, 30) : body).getMesh();
  const geo = new BufferGeometry();
  data.runOriginalID.forEach((id, i) => {
    const start = data.runIndex[i];
    const count = data.runIndex[i + 1] - start;
    if (count) geo.addGroup(start, count, id === foot.originalID() ? 0 : 2);
  });
  return {
    name: 'Test "A" & <B> ★',
    colors: ["#12516A", "#fa9003", "#de523e"],
    groups: geo.groups,
    data,
    zipSync,
  };
}

async function parse(bytes) {
  assert.ok(bytes instanceof Uint8Array);
  const zip = await fromBufferPromise(Buffer.from(bytes));
  const entries = new Map();
  try {
    for await (const entry of zip.eachEntry()) {
      assert.equal(entry.compressionMethod, 8);
      assert.ok(!entries.has(entry.fileName));
      const payload = await buffer(await zip.openReadStreamPromise(entry));
      assert.equal(crc32(payload), entry.crc32);
      const xml = new TextDecoder("utf-8", { fatal: true }).decode(payload);
      assert.doesNotMatch(xml, /<!DOCTYPE|<!ENTITY/);
      const parser = new DOMParser({
        errorHandler: (severity, message) => assert.fail(message),
      });
      entries.set(
        entry.fileName,
        parser.parseFromString(xml, "application/xml").documentElement,
      );
    }
  } finally {
    zip.close();
  }
  assert.deepEqual([...entries.keys()].sort(), [
    "3D/3dmodel.model",
    "[Content_Types].xml",
    "_rels/.rels",
  ]);
  return entries;
}

const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const one = (node, tag) => {
  const items = all(node, tag);
  assert.equal(items.length, 1, tag);
  return items[0];
};
const attr = (element, key) => {
  assert.ok(element.hasAttribute(key), key);
  return element.getAttribute(key);
};

test("3MF archive contains only the internal millimetre model and OPC declarations", async () => {
  const input = fixture();
  const bytes = figurePackage(input);
  assert.deepEqual(bytes, figurePackage(input));
  const entries = await parse(bytes);
  const types = entries.get("[Content_Types].xml");
  assert.equal(
    types.namespaceURI,
    "http://schemas.openxmlformats.org/package/2006/content-types",
  );
  assert.deepEqual(
    Object.fromEntries(
      all(types, "Default").map((t) => [
        attr(t, "Extension"),
        attr(t, "ContentType"),
      ]),
    ),
    {
      rels: "application/vnd.openxmlformats-package.relationships+xml",
      model: "application/vnd.ms-package.3dmanufacturing-3dmodel+xml",
    },
  );
  const links = entries.get("_rels/.rels");
  assert.equal(
    links.namespaceURI,
    "http://schemas.openxmlformats.org/package/2006/relationships",
  );
  const link = one(links, "Relationship");
  assert.equal(
    attr(link, "Type"),
    "http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel",
  );
  assert.equal(attr(link, "Target"), "/3D/3dmodel.model");
  assert.ok(!link.hasAttribute("TargetMode"));
  const model = entries.get("3D/3dmodel.model");
  assert.equal(
    model.namespaceURI,
    "http://schemas.microsoft.com/3dmanufacturing/core/2015/02",
  );
  assert.equal(attr(model, "unit"), "millimeter");
  const object = one(one(model, "resources"), "object");
  assert.equal(attr(object, "name"), input.name);
  assert.equal(attr(object, "type"), "model");
  const item = one(one(model, "build"), "item");
  assert.equal(attr(item, "objectid"), attr(object, "id"));
  assert.ok(!item.hasAttribute("transform"));
});

test("Indexed 3MF retains winding and face colors across Manifold property seams", async () => {
  for (const split of [false, true]) {
    const input = fixture(split);
    const { data, colors, groups } = input;
    assert.equal(data.mergeFromVert.length > 0, split);
    assert.equal(groups.length, 2);
    const model = (await parse(figurePackage(input))).get("3D/3dmodel.model");
    const bases = one(model, "basematerials");
    assert.deepEqual(
      all(bases, "base").map((b) => attr(b, "displaycolor")),
      colors,
    );
    const object = one(model, "object");
    assert.notEqual(attr(bases, "id"), attr(object, "id"));
    assert.equal(attr(object, "pid"), attr(bases, "id"));
    assert.equal(attr(object, "pindex"), "0");
    const mesh = one(object, "mesh");
    const positions = all(mesh, "vertex").map((v) =>
      ["x", "y", "z"].map((k) => Number(attr(v, k))),
    );
    assert.equal(
      positions.length,
      data.vertProperties.length / data.numProp - data.mergeFromVert.length,
    );
    const triangles = all(mesh, "triangle");
    assert.equal(triangles.length, data.triVerts.length / 3);
    const edges = new Set();
    const points = [];
    triangles.forEach((face, i) => {
      const run = groups.find(
        (g) => g.start <= i * 3 && i * 3 < g.start + g.count,
      );
      assert.equal(attr(face, "pid"), attr(bases, "id"));
      const ids = ["v1", "v2", "v3"].map((k) => Number(attr(face, k)));
      ids.forEach((id, j) => {
        assert.equal(attr(face, "p" + (j + 1)), String(run.materialIndex));
        const start = data.triVerts[i * 3 + j] * data.numProp;
        assert.deepEqual(
          positions[id],
          Array.from(data.vertProperties.subarray(start, start + 3)),
        );
        points.push(...positions[id]);
        const edge = id + "," + ids[(j + 1) % 3];
        assert.ok(!edges.has(edge));
        edges.add(edge);
      });
    });
    for (const edge of edges)
      assert.ok(edges.has(edge.split(",").reverse().join(",")));
    const { report } = inspectTriangles(new Float32Array(points));
    assert.equal(report.components, 1);
    const expectedVolume = 10.25 * 12 * 5 + 5 * 7 * 2;
    assert.ok(Math.abs(report.signedVolume - expectedVolume) < 1e-8);
  }
});

test("3MF packaging rejects invalid names, color mapping, references and open meshes", () => {
  const input = fixture();
  const {
    groups: [first, last],
    data,
  } = input;
  const pack = (overrides) => figurePackage({ ...input, ...overrides });
  for (const name of ["../bad", "bad\\name", "bad\0name"])
    assert.throws(() => pack({ name }), /name/);
  assert.throws(() => pack({ colors: ['#ffffff" x="1'] }), /colors/);
  for (const bad of [
    [first],
    [{ ...first, count: first.count - 1 }, last],
    [first, { ...last, materialIndex: input.colors.length }],
    [first, { ...last, start: 0 }],
  ])
    assert.throws(() => pack({ groups: bad }), /color/);
  const triVerts = data.triVerts.slice();
  triVerts[0] = 999;
  assert.throws(() => pack({ data: { ...data, triVerts } }), /indices/);
  const vertProperties = data.vertProperties.slice();
  vertProperties[2] = NaN;
  assert.throws(() => pack({ data: { ...data, vertProperties } }), /vertex/);
  assert.throws(
    () =>
      pack({
        groups: [first, { ...last, count: last.count - 3 }],
        data: { ...data, triVerts: data.triVerts.slice(0, -3) },
      }),
    /closed/,
  );
});
