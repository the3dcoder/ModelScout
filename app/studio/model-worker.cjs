const { workerData, parentPort } = require("node:worker_threads");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createParts, createFitParts } = require("./solids.cjs");
const { inspectTriangles } = require("../mesh-worker.cjs");
const { figurePackage } = require("./figure-package.cjs");

async function build() {
  const { modulePath, three, kind, values, art, motif, color, fit, outline } =
    workerData;
  const { default: Module } = await import(pathToFileURL(modulePath).href);
  const kernel = await Module();
  kernel.setup();
  const {
    parts,
    highlights,
    paints,
    gaps,
    values: measurements,
  } = fit
    ? createFitParts(kernel, kind, values)
    : createParts(
        kernel,
        kind,
        values,
        art,
        motif,
        outline,
        workerData.detail,
        workerData.tones,
      );
  const load = (file) => import(pathToFileURL(path.join(three, file)).href);
  const T = await load("build/three.module.js");
  const { STLExporter } = await load("examples/jsm/exporters/STLExporter.js");
  const { GLTFExporter } = await load("examples/jsm/exporters/GLTFExporter.js");
  // The GLTFExporter binary path uses FileReader for its in-memory Blobs.
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((data) => {
        this.result = data;
        this.onloadend();
      });
    }
  };
  const scene = new T.Group(),
    models = [];
  let printPackage;
  const light = new T.Color(color).getHSL({}).l > 0.61;
  const colors = [
    color,
    light ? "#162a39" : "#f6dfac",
    ...new Set(paints?.values()),
  ];
  const mats = colors.map(
    (c) =>
      new T.MeshStandardMaterial({
        color: c,
        roughness: paints?.size ? 0.59 : 0.38,
        metalness: paints?.size ? 0.04 : 0.15,
      }),
  );
  for (const part of parts) {
    const { shape, offset, name } = part;
    if (
      shape.status() !== "NoError" ||
      shape.decompose().length !== 1 ||
      !(shape.volume() > 0)
    )
      throw new Error(
        "The design produced a disconnected part. Change the mark or dimensions.",
      );
    const data = shape.getMesh();
    const raw = new T.BufferGeometry();
    raw.setAttribute("position", new T.BufferAttribute(data.vertProperties, 3));
    raw.setIndex(new T.BufferAttribute(data.triVerts, 1));
    const geo = raw.toNonIndexed();
    geo.computeVertexNormals();
    const { report } = inspectTriangles(geo.attributes.position.array);
    if (
      report.invalid ||
      report.boundaryEdges ||
      report.nonManifoldEdges ||
      report.inconsistentEdges ||
      report.duplicates ||
      report.degenerate ||
      report.components !== 1 ||
      !(report.signedVolume > 0)
    )
      throw new Error(
        "The " +
          name +
          " failed the mesh checks. Try a simpler mark or different dimensions.",
      );
    for (let i = 0; i < data.runOriginalID.length; i++) {
      const start = data.runIndex[i],
        count = data.runIndex[i + 1] - start;
      const id = data.runOriginalID[i];
      if (count)
        geo.addGroup(
          start,
          count,
          paints?.has(id)
            ? colors.indexOf(paints.get(id))
            : highlights.has(id)
              ? 1
              : 0,
        );
    }
    const m = new T.Mesh(geo, mats);
    m.name = name;
    const stl = new STLExporter().parse(m, { binary: true });
    if (paints?.size) {
      const { zipSync } = await load("examples/jsm/libs/fflate.module.js");
      printPackage = figurePackage({
        name,
        data,
        colors,
        groups: geo.groups,
        zipSync,
      });
      // Keep the unmodified triangles for printing. Smooth only the render
      // and keep the creases at panel edges, facial features and gems.
      const { toCreasedNormals } = await load(
        "examples/jsm/utils/BufferGeometryUtils.js",
      );
      toCreasedNormals(geo, Math.PI / 5);
    }
    models.push({
      name,
      buffer: new Uint8Array(stl.buffer),
      dimensions: report.dimensions.map((n) => +n.toFixed(2)),
      triangles: report.triangles,
      volume: +(report.signedVolume / 1000).toFixed(2),
    });
    m.position.fromArray(offset);
    m.rotation.x = (part.rotation * Math.PI) / 180;
    scene.add(m);
  }
  scene.rotation.x = -Math.PI / 2;
  scene.scale.setScalar(0.001);
  const glb = new Uint8Array(
    await new GLTFExporter().parseAsync(scene, { binary: true }),
  );
  let assembledGlb;
  if (parts.every((part) => part.assembled)) {
    scene.children.forEach((m, i) => {
      const { offset, rotation } = parts[i].assembled;
      m.position.fromArray(offset);
      m.rotation.x = (rotation * Math.PI) / 180;
    });
    assembledGlb = new Uint8Array(
      await new GLTFExporter().parseAsync(scene, { binary: true }),
    );
  }
  return {
    glb,
    assembledGlb,
    printPackage,
    parts: models,
    values: measurements,
    gaps,
  };
}
build()
  .then((result) => parentPort.postMessage({ result }))
  .catch((e) => parentPort.postMessage({ error: e.message }));
