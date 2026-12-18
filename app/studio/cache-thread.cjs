const tau = 2 * Math.PI;
const pitch = 5;
const tooth = 1.2;
const sectors = 120;
const throat = 12.8;
const plugLength = 11.8;

// Each radial section starts and ends on a horizontal face. Stitch columns
// independently so a thread can cross the seam without a vertical step.
function radialSolid(M, count, section) {
  const xyz = [0, 0, 0, 0, 0, 0];
  const triangles = [];
  const columns = [];
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count;
    const column = section(a, i).map(([r, z, skew = 0]) => {
      const id = xyz.length / 3;
      xyz.push(r * Math.cos(a + skew), r * Math.sin(a + skew), z);
      return { id, z };
    });
    columns.push(column);
  }
  xyz[2] = columns[0][0].z;
  xyz[5] = columns[0].at(-1).z;
  for (let k = 0; k < count; k++) {
    const a = columns[k];
    const b = columns[(k + 1) % count];
    triangles.push(0, b[0].id, a[0].id, 1, a.at(-1).id, b.at(-1).id);
    let i = 0;
    let j = 0;
    while (i + 1 < a.length || j + 1 < b.length) {
      triangles.push(a[i].id, b[j].id);
      if (j + 1 === b.length || (i + 1 < a.length && a[i + 1].z <= b[j + 1].z))
        triangles.push(a[++i].id);
      else triangles.push(b[++j].id);
    }
  }
  return new M({
    numProp: 3,
    vertProperties: new Float32Array(xyz),
    triVerts: new Uint32Array(triangles),
  });
}

function dimensions(p) {
  // The polygon's flats, not its vertices, define usable bore diameter.
  const bore = p.bore / 2 / Math.cos(Math.PI / sectors);
  const root = bore + 0.12;
  const outside = root + tooth + p.gap + p.wall + 0.12;
  return { bore, root, outside, inside: root - p.wall - 0.55 };
}

// Right-handed trapezoid with 1 mm flats and 1.5 mm runs on the flanks.
// The assembled plug is flipped around X. Both angle and axial position
// change sign, preserving handedness and matching the symmetric profile.
function thread(M, p, socket) {
  const { root } = dimensions(p);
  const levels = socket
    ? [-12.6, -1.5, -1, -0.5, 0, 0.4]
    : [-0.4, 0.5, 1, 1.5, 2, 9.9, 10.4, 10.9, 11.4, plugLength];
  return radialSolid(M, sectors, (_, i) => {
    const phase = (i * pitch) / sectors;
    const points = new Set(levels);
    for (let turn = -4; turn <= 3; turn++) {
      for (const edge of [-2, -0.5, 0.5, 2]) {
        const z = turn * pitch + edge + phase;
        if (z > levels[0] + 1e-6 && z < levels.at(-1) - 1e-6)
          points.add(Math.round(z * 1e6) / 1e6);
      }
    }
    return [...points]
      .sort((a, b) => a - b)
      .map((z) => {
        const dz = z - phase;
        const distance = Math.abs(dz - pitch * Math.round(dz / pitch));
        const ridge = Math.min(tooth, Math.max(0, 0.8 * (2 - distance)));
        if (socket) {
          const flare = Math.min(tooth, 0.8 * (z + 1.5));
          return [root + p.gap + Math.max(ridge, flare), z];
        }
        const bevel = Math.max(0, z - 11.4);
        const lead = 0.8 * Math.max(0, Math.min(z - 0.5, 11.4 - z));
        return [root - bevel + Math.min(ridge, lead), z];
      });
  });
}

function chamber({ M }, p, floor, shoulder) {
  const { bore } = dimensions(p);
  const well = M.cylinder(p.depth + 1.1, bore, bore, sectors).translate(
    0,
    0,
    floor,
  );
  return well.add(thread(M, p, true).translate(0, 0, shoulder));
}

function cap({ M }, p, plate, height, emblem) {
  const { inside } = dimensions(p);
  const shank = thread(M, p, false).translate(0, 0, height);
  const hole = M.cylinder(
    plugLength + height + 2,
    inside,
    inside,
    sectors,
  ).translate(0, 0, emblem ? height : -1);
  const shell = plate.add(shank).subtract(hole);
  return emblem ? shell.add(emblem(inside * 1.25, height)) : shell;
}

function cacheSamples(tools, values, gaps, gapText) {
  const { M, accent, cyl, from, numerals, put, round, union } = tools;
  const radius = dimensions({ ...values, gap: Math.max(...gaps) }).outside;
  const step = Math.max(36, 2 * radius + 10);
  const offset = (i) => [
    ((i % 2 ? 1 : -1) * step) / 2,
    ((i < 2 ? 1 : -1) * (step + 12)) / 2,
    0,
  ];
  put("thread-gauge", cap(tools, values, cyl(radius + 1, 2), 2), offset(0));
  // Leave half a millimetre underneath the seated plug so the rings can
  // be tried on a flat workbench without the screw bottoming out.
  const height = plugLength + 0.5;
  gaps.forEach((gap, i) => {
    const label = gapText(gap);
    const face = -radius - 4.5;
    const plaque = from(round(27, 11, 2), 1.2).translate(0, face, 0);
    const ring = cyl(radius, height).subtract(
      thread(M, { ...values, gap }, true).translate(0, 0, height),
    );
    put(
      "thread-ring-" + label + "mm",
      union(ring, plaque, accent(M.union(numerals(label, 0, face, 1.2)))),
      offset(i + 1),
    );
  });
}

module.exports = {
  radialSolid,
  dimensions,
  throat,
  chamber,
  cap,
  cacheSamples,
};
