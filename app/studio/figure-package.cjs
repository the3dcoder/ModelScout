// A 3MF Core model with display colors only. No print ticket, external
// relationships, source artwork or slicer-specific filament assignments.
const encoder = new TextEncoder();
const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const types = encoder.encode(
  declaration +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
    "</Types>",
);
const relationships = encoder.encode(
  declaration +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rel1" Target="/3D/3dmodel.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>' +
    "</Relationships>",
);

function objectName(name) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    !name.isWellFormed() ||
    /[\x00-\x1f\ufffe\uffff/\\]/u.test(name)
  )
    throw new Error("Check the 3MF figure name.");
  return name
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function geometry(data, groups, paletteSize) {
  const { vertProperties: v, triVerts: indices, numProp: stride = 3 } = data;
  if (
    !Number.isSafeInteger(stride) ||
    stride < 3 ||
    !(v instanceof Float32Array) ||
    v.length % stride ||
    v.length < stride * 4 ||
    !(indices instanceof Uint32Array) ||
    indices.length % 3 ||
    indices.length < 12
  )
    throw new Error("Check the 3MF figure mesh.");

  // The worker checks the solid using exact XYZ equality. Preserve that same
  // topology when Manifold splits a vertex for different surface properties.
  // No rounding or tolerance-based welding across close features.
  const vertices = new Map();
  const ids = new Uint32Array(v.length / stride);
  const xml = ["<mesh><vertices>"];
  for (let i = 0; i < ids.length; i++) {
    const offset = i * stride;
    const x = v[offset],
      y = v[offset + 1],
      z = v[offset + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z))
      throw new Error("Invalid 3MF vertex position.");
    const key = x + "," + y + "," + z;
    if (!vertices.has(key)) {
      vertices.set(key, vertices.size);
      xml.push(`<vertex x="${x}" y="${y}" z="${z}"/>`);
    }
    ids[i] = vertices.get(key);
  }
  xml.push("</vertices><triangles>");

  // Core uses shared vertex *indices* for edge closure. Each undirected
  // edge must occur exactly twice and the second use must reverse the first.
  const edges = new Map();
  function edge(a, b) {
    const key = a < b ? a + "," + b : b + "," + a;
    const direction = a < b ? 1 : -1;
    const prior = edges.get(key);
    if (prior !== undefined && prior !== -direction)
      throw new Error("Invalid 3MF edge orientation or multiplicity.");
    edges.set(key, prior === undefined ? direction : 0);
  }
  let cursor = 0;
  let volume6 = 0;
  for (const { start, count, materialIndex: p } of groups) {
    if (
      start !== cursor ||
      !Number.isSafeInteger(count) ||
      count <= 0 ||
      count % 3 ||
      start + count > indices.length ||
      !Number.isSafeInteger(p) ||
      p < 0 ||
      p >= paletteSize
    )
      throw new Error("Check the 3MF triangle color groups.");
    const properties = `pid="1" p1="${p}" p2="${p}" p3="${p}"`;
    for (; cursor < start + count; cursor += 3) {
      const i = indices[cursor],
        j = indices[cursor + 1],
        k = indices[cursor + 2];
      const a = ids[i],
        b = ids[j],
        c = ids[k];
      if (
        a === undefined ||
        b === undefined ||
        c === undefined ||
        a === b ||
        b === c ||
        c === a
      )
        throw new Error("Invalid 3MF triangle indices.");
      edge(a, b);
      edge(b, c);
      edge(c, a);
      const x = i * stride,
        y = j * stride,
        z = k * stride;
      volume6 +=
        v[x] * (v[y + 1] * v[z + 2] - v[y + 2] * v[z + 1]) +
        v[x + 1] * (v[y + 2] * v[z] - v[y] * v[z + 2]) +
        v[x + 2] * (v[y] * v[z + 1] - v[y + 1] * v[z]);
      xml.push(`<triangle v1="${a}" v2="${b}" v3="${c}" ${properties}/>`);
    }
  }
  if (cursor !== indices.length)
    throw new Error("Missing 3MF triangle colors.");
  if (edges.size * 2 !== indices.length || !(volume6 > 0))
    throw new Error("The 3MF figure needs a closed, outward-facing mesh.");
  xml.push("</triangles></mesh>");
  return xml.join("\n");
}

function figurePackage({ name, data, colors, groups, zipSync }) {
  const title = objectName(name);
  if (
    !Array.isArray(colors) ||
    !colors.length ||
    ![...colors].every(
      (c) => typeof c === "string" && /^#[\da-f]{6}([\da-f]{2})?$/i.test(c),
    )
  )
    throw new Error("Check the 3MF display colors.");
  const bases = colors.map(
    (color, i) =>
      `<base name="Color ${i + 1} (${color})" displaycolor="${color}"/>`,
  );
  const model = encoder.encode(
    [
      declaration,
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
      '<resources><basematerials id="1">',
      ...bases,
      `</basematerials><object id="2" type="model" pid="1" pindex="0" name="${title}">`,
      geometry(data, groups, colors.length),
      '</object></resources><build><item objectid="2"/></build></model>',
    ].join("\n"),
  );
  return zipSync(
    {
      "[Content_Types].xml": types,
      "_rels/.rels": relationships,
      "3D/3dmodel.model": model,
    },
    { level: 6, mtime: new Date(1980, 0, 1) },
  );
}

module.exports = { figurePackage };
