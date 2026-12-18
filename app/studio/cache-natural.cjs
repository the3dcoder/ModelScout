const { radialSolid, dimensions, throat } = require("./cache-thread.cjs");
const { sin, cos, exp, PI } = Math;
const tau = 2 * PI;

// Stable contours make a reopened revision reproduce its original shell.
function noise(i, j) {
  const v = 43758.5453 * sin(i * 12.9898 + j * 78.233 + 43.11);
  return 2 * (v - Math.floor(v)) - 1;
}

// Taper a crooked fissure along +X. Its largest unsupported span on the
// underside is only the width of the incision.
function fissure(C, length, width, seed) {
  const edge = (side) =>
    Array.from({ length: 9 }, (_, i) => [
      (length * i) / 8,
      (i ? noise(i, seed) * length * 0.046 : 0) +
        side * width * (0.25 + i / 32),
    ]);
  return C.evenOdd([[...edge(1), ...edge(-1).reverse()]]);
}

function stone(tools, p, detail) {
  const { M, C, accent, from, cyl, box } = tools;
  const { bore, outside } = dimensions(p);
  const floor = p.wall + 3 + 0.26 * bore;
  const shoulder = floor + p.depth + throat;
  const height = p.wall + 5.2;
  const end = shoulder + height + 0.7;
  const rim = outside + 1;
  const pocket = rim + 0.95;
  const base = pocket + p.wall + 1.8;
  const span = Math.min(base * 0.62, 0.42 * p.depth + 0.48 * floor);
  const count = 36 + detail * 8;
  // The stone prints crown down. Grow from a sloping fractured crown
  // to a broad shoulder, leaving a complete rim around the hidden plug.
  const rock = radialSolid(M, count, (a, i) => {
    const skew = (noise(i, 3) * 0.24 * tau) / count;
    const t = a + skew;
    const side =
      span *
      (0.92 * cos(t + 0.37) ** 2 +
        0.14 * (1 + sin(3 * t)) +
        0.11 * (1 + cos(5 * t + 0.7)) +
        0.09 * (1 + noise(i, 5)));
    const start = bore + p.wall + 2.2 + 0.73 * side;
    const crown =
      start - floor * (0.34 + 0.32 * sin(3 * t - 1.3)) + 1.35 * noise(i, 17);
    const middle = base + 1.8 + 0.95 * side;
    const brow = floor * (0.52 + 0.27 * cos(t + 1.8) + 0.17 * noise(i, 6));
    const crest = floor + p.depth * (0.24 + 0.06 * sin(t - 1.8));
    const seam = Math.max(
      crest + 1.4,
      floor + p.depth * (0.57 + 0.31 * sin(t - 1.1)) + 1.6 * noise(i, 7),
    );
    const chip = Math.max(0, noise(i, 8));
    const profile = [
      [crown, 0],
      [crown + brow * (0.59 + 0.24 * noise(i, 14)), brow],
      [start + p.depth * 0.25 + 2.4 * noise(i, 15), crest],
      [middle + 2.2 * noise(i, 8), Math.max(crest + 0.7, seam - 2.6)],
      [middle - 1.2 - 3.2 * chip, seam],
      [middle + 0.8 + noise(i, 8), seam + 2.6],
      [middle + 2 + 2.8 * noise(i, 9), shoulder - 5.6 + 2.4 * noise(i, 10)],
      [middle + 2.5 * noise(i, 11), shoulder + 1.4 + 2.5 * noise(i, 12)],
      [base + 0.54 * side + 0.6 * noise(i, 13), end],
    ];
    let previous;
    return profile.map(([radius, z]) => {
      const r = previous
        ? Math.min(radius, previous[0] + 0.85 * (z - previous[1]))
        : radius;
      previous = [r, z, skew];
      return previous;
    });
  });
  const cracks = [0, 1, 2].map((i) =>
    fissure(C, bore * [1.8, 1.3, 0.73][i], 1.5, i + 10)
      .rotate([-27, 158, 219][i])
      .translate(-0.35 * bore, 0.36 * bore),
  );
  const pits = [];
  for (let i = 0; i < 18 + 5 * detail; i++) {
    const r = 1.32 + 0.8 * noise(i, 18);
    const a = 2.4 * i;
    const d = bore * (0.78 + 0.5 * noise(i, 16));
    pits.push(
      M.cylinder(1 + r, r + 0.76, 0.24 * r, 7).translate(
        1.15 * d * cos(a),
        d * sin(a),
        -1,
      ),
    );
  }
  const shell = M.difference([
    rock,
    cyl(pocket, height + 2, shoulder),
    accent(from(C.union(cracks), 1.85, -1)),
    ...pits,
  ]);
  const disc = radialSolid(M, 96, () => [
    [rim - 0.65, 0],
    [rim, 0.9],
    [rim, height],
  ]);
  const well = Math.min(6.2, 0.37 * rim);
  const plate = M.difference([
    disc,
    ...[-1, 1].map((side) =>
      M.cylinder(6.2, well + 0.8, well - 4.16, 48).translate(
        0,
        side * rim * 0.53,
        -1,
      ),
    ),
    box(0, 0, -1, rim * 1.46, 3.1, 4.5),
  ]);
  return {
    floor,
    shoulder,
    shell,
    height,
    plate,
    names: ["weathered-stone", "recessed-plug"],
  };
}

// Close grooves progressively over the first layers instead of bridging
// the full length of a spoke or a growth ring on the underside of the lid.
function incision(M, cross) {
  const cuts = [cross.extrude(1.05).translate(0, 0, -1)];
  for (let z = 0.2; z <= 0.8; z += 0.2) {
    const smaller = cross.offset(-z * 0.82, "Round", 2, 16);
    if (smaller.isEmpty()) break;
    cuts.push(smaller.extrude(z + 0.02).translate(0, 0, -0.02));
  }
  return M.union(cuts);
}

function growthRings({ M, C, from }, radius, count, z) {
  const rings = [];
  for (let i = 1; i <= count; i++) {
    const r = (radius * i) / (count + 1);
    const edge = (side) =>
      Array.from({ length: 80 }, (_, j) => {
        const a = (tau * j) / 80;
        const d =
          r *
            (1 +
              0.035 * sin(a * 3 + i * 0.2) +
              0.021 * sin(5 * a - 1) +
              0.012 * cos(9 * a)) +
          0.42 * side;
        return [d * cos(a) + 0.07 * (radius - r), 0.95 * d * sin(a)];
      });
    rings.push(edge(1), edge(-1));
  }
  const section = C.evenOdd(rings);
  return z < 0 ? incision(M, section) : from(section, 1.8, z);
}

function branch(tools, outside, shoulder) {
  const { M, accent, cyl } = tools;
  const angle = 34;
  const radius = Math.min(outside * 0.35 + 1.2, 0.2 * shoulder);
  const length = Math.min(
    (radius * 2.1 + 5) / sin((angle * PI) / 180),
    shoulder * 0.72,
  );
  const snag = radialSolid(M, 72, (a) => {
    const rough = 0.6 * sin(9 * a) + 0.18 * cos(15 * a);
    return [
      [radius + 0.9 * rough, 0],
      [radius * 0.92 + rough, 0.32 * length],
      [radius * 0.8 + rough, 0.65 * length],
      [radius * 0.79 + rough * 0.45, length - 1],
      [radius * 0.72, length],
    ];
  });
  const tip = radius * 0.68;
  const end = accent(cyl(tip, 1.4, length - 0.8));
  const rings = growthRings(
    tools,
    tip,
    Math.max(1, Math.floor(tip / 2.8)),
    length - 0.2,
  );
  return snag
    .add(end)
    .subtract(rings)
    .rotate([0, angle, 0])
    .translate(outside - radius - 0.4, 0, shoulder * 0.58 - 0.37 * length)
    .rotate([0, 0, -39]);
}

function stump(tools, p, detail) {
  const { M, C, accent, from } = tools;
  const { outside } = dimensions(p);
  const floor = p.wall;
  const shoulder = floor + p.depth + throat;
  const height = p.wall + 4;
  const ribs = Math.round(outside * (0.96 + detail * 0.2));
  const rows = Math.ceil(shoulder / 2.4);
  const roots = [
    [-2.56, 0.8],
    [-1.73, 1.14],
    [-1.16, 0.57],
    [-0.13, 0.92],
    [0.69, 0.59],
    [1.32, 1],
    [2.28, 0.78],
    [2.94, 0.65],
  ];
  const trunk = radialSolid(M, 9 * ribs, (a, i) => {
    const points = [];
    for (let j = 0; j <= rows; j++) {
      const u = j / rows;
      const z = u * shoulder;
      const drift = 0.047 * sin(6 * u + 2 * a) + 0.022 * cos(12 * u - 3 * a);
      let flare = 0;
      for (const [angle, size] of roots) {
        const d = 1 - cos(a + drift - angle);
        flare += size * exp(-d * (34 + 35 * u) - 5.8 * u);
      }
      // Bend the grain around an oval knot in the bark.
      const dx = 2 * outside * sin((a - 4.48) / 2);
      const dz = z - shoulder * 0.55;
      const distance = Math.hypot(dx / 5.6, dz / 8);
      const knot = exp(-(distance ** 2));
      const grain = a + drift - (knot * dx * 0.24) / outside;
      const wave =
        ribs * grain +
        1.8 * sin(5 * grain + 3 * u) +
        0.64 * sin(11 * a - 6 * u);
      const ridge = Math.pow((1 + cos(wave)) / 2, 0.43);
      const bark =
        (1 - knot) *
          (2.25 * ridge + 0.43 * sin(2 * wave + 1.7 * a) + 0.33 * noise(i, j)) +
        knot * (2.4 - 1.34 * cos(10 * distance));
      const r =
        outside +
        1.25 +
        0.34 * cos(5 * a) +
        Math.max(0, bark) +
        flare * (0.54 * outside + 4);
      points.push([
        j ? Math.min(r, points[j - 1][0] + (0.85 * shoulder) / rows) : r,
        z,
      ]);
    }
    return points;
  });
  const shell = trunk.add(branch(tools, outside, shoulder));
  const rim = radialSolid(M, 9 * ribs, (a) => {
    const bark =
      1.3 * ((1 + cos(a * ribs + 1.7 * sin(4 * a))) / 2) ** 0.49 +
      0.4 * cos(5 * a);
    return [
      [outside + 1.5 + bark * 0.4, 0],
      [outside + 1.9 + bark, 1.9],
      [outside + 1.9 + bark, height - 0.9],
      [outside + 1.3 + bark * 0.55, height],
    ];
  });
  const rings = growthRings(
    tools,
    outside,
    Math.floor(outside / (3.1 - detail * 0.45)),
    -1,
  );
  const split = fissure(C, outside * 0.72, 1.4, 11)
    .translate(0.31 * outside, 0)
    .rotate(-28);
  const plate = M.difference([rim, accent(rings), incision(M, split)]);
  return {
    floor,
    shoulder,
    shell,
    height,
    plate,
    names: ["bark-stump", "growth-ring-lid"],
  };
}

module.exports = { stone, stump, incision };
