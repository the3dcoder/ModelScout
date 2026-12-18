const { parameters, designs, fitOptions } = require("./designs.cjs");
const { contours } = require("d3-contour");
const { creativeSolid } = require("./creative-solids.cjs");
const { fieldKit, fieldKitSamples } = require("./engineered-solids.cjs");
const {
  cacheDesigns,
  cacheParts,
  cacheSamples,
} = require("./cache-designs.cjs");
const { gymDesigns, gymParts } = require("./gym-designs.cjs");
const { palParts } = require("./pal-figure.cjs");
const { arcanistParts } = require("./arcanist.cjs");

const baseHeight = 16;
const tabDepth = 13;
const engagement = 10;
const bodyRadius = (p) => p.bore / 2 + p.wall;
const socketRadius = (p, gap) => bodyRadius(p) + gap;
const gapText = (gap) => gap.toFixed(3).replace(/0$/, "");

function tooling(kernel) {
  const { Manifold: M, CrossSection: C } = kernel;
  const round = (width, depth, r = 3) =>
    C.square([width - 2 * r, depth - 2 * r], true).offset(r, "Round", 2, 48);
  const cyl = (r, h, z = 0) => M.cylinder(h, r, r, 96).translate(0, 0, z);
  const band = (outside, inside, h, z) =>
    cyl(outside, h, z).subtract(cyl(inside, h + 2, z - 1));
  const box = (x, y, z, w, d, h) =>
    M.cube([w, d, h]).translate(x - w / 2, y - d / 2, z);
  const from = (cross, h, z = 0) => cross.extrude(h).translate(0, 0, z);
  const parts = [];
  const paints = new Map();
  const paint = (shape, color) => {
    const surface = shape.asOriginal();
    paints.set(surface.originalID(), color);
    return surface;
  };
  const highlights = new Set();
  const accent = (shape) => {
    const a = shape.asOriginal();
    highlights.add(a.originalID());
    return a;
  };
  const union = (...items) => M.union(items);
  const put = (name, shape, offset = [0, 0, 0], rotation = 0) =>
    parts.push({ name, shape, offset, rotation });
  const tab = (x) => box(x, 0, -tabDepth, 18, 6, tabDepth + 7);
  const socket = (x, y, angle, gap) =>
    box(x, 0, -tabDepth, 18 + 2 * gap, 6 + 2 * gap, tabDepth + 6)
      .rotate([-angle, 0, 0])
      .translate(0, y, baseHeight);

  // Shared raised numerals for the tilt index and sample measurements.
  const strokes = {
    a: [0, 3, 3.65, 0.85],
    b: [1.4, 1.5, 0.85, 3.3],
    c: [1.4, -1.5, 0.85, 3.3],
    d: [0, -3, 3.65, 0.85],
    e: [-1.4, -1.5, 0.85, 3.3],
    f: [-1.4, 1.5, 0.85, 3.3],
    g: [0, 0, 3.65, 0.85],
    dot: [0, -2.75, 1.3, 1.3],
  };
  function numerals(label, x, y, z) {
    const digits = [
      "abcdef",
      "bc",
      "abdeg",
      "abcdg",
      "bcfg",
      "acdfg",
      "acdefg",
      "abc",
      "abcdefg",
      "abcdfg",
    ];
    const segments = [];
    for (let d = 0; d < label.length; d++) {
      const start = x + 5 * (d - (label.length - 1) / 2);
      const keys = label[d] === "." ? ["dot"] : digits[Number(label[d])];
      for (const key of keys) {
        const [dx, dy, a, b] = strokes[key];
        segments.push(box(start + dx, y + dy, z - 0.3, a, b, 1));
      }
    }
    return segments;
  }
  return {
    M,
    C,
    round,
    cyl,
    band,
    box,
    from,
    parts,
    paints,
    paint,
    highlights,
    accent,
    union,
    put,
    tab,
    socket,
    numerals,
  };
}

// Local planning and the CAD worker must accept the same trace and scale.
function markContours(art) {
  if (!(art instanceof Uint8Array) || art.length !== 192 * 192)
    throw new Error("Select artwork or initials first.");
  const loops = contours()
    .size([192, 192])
    .contour(art, 127.5)
    .coordinates.flat();
  if (
    !loops.length ||
    loops.length > 256 ||
    loops.reduce((n, loop) => n + loop.length, 0) > 12000
  )
    throw new Error(
      "This artwork is empty or too detailed. Adjust contrast or choose initials.",
    );
  const coords = loops.flat(),
    xs = coords.map((a) => a[0]),
    ys = coords.map((a) => a[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const span = Math.max(x1 - x0, y1 - y0);
  return { loops, x0, x1, y0, y1, span };
}

function createParts(
  kernel,
  kind,
  input,
  art,
  motif = "classic",
  outline,
  detail,
  tones = {},
) {
  const tools = tooling(kernel);
  tools.tones = tones;
  const {
    M,
    C,
    round,
    cyl,
    band,
    box,
    from,
    parts,
    highlights,
    accent,
    union,
    put,
    tab,
    socket,
    numerals,
  } = tools;
  const p = parameters(kind, input);
  const { loops, x0, x1, y0, y1, span } = markContours(art);
  const section = (rings) =>
    C.evenOdd(
      rings.map((loop) =>
        loop.map(([x, y]) => [
          (x - (x0 + x1) / 2) / span,
          ((y1 + y0) / 2 - y) / span,
        ]),
      ),
    );
  const mark = section(loops);
  function emblem(width, z, x = 0, y = 0) {
    const shape = mark.scale(width).simplify(Math.max(0.08, width / 170));
    if (shape.area() < 0.5)
      throw new Error(
        "The mark is too small for this design. Choose a simpler outline.",
      );
    return accent(from(shape, p.relief + 0.25, z - 0.25).translate(x, y, 0));
  }
  const r = p.diameter / 2,
    t = p.thickness,
    w = p.wall;
  const count = motif === "radial" ? 32 : motif === "minimal" ? 8 : 16;
  if (kind === "arcanist") {
    arcanistParts(tools, p);
  } else if (kind === "pal") {
    palParts(tools, kind, p, emblem, motif);
  } else if (Object.hasOwn(cacheDesigns, kind)) {
    cacheParts(tools, kind, p, emblem, motif);
  } else if (Object.hasOwn(gymDesigns, kind)) {
    gymParts(tools, kind, p, emblem, motif);
  } else if (kind === "figurine") {
    const { gameSolid } = require("./game-solid.cjs");
    const ink = detail ? section(markContours(detail).loops) : null;
    put("character-standee", gameSolid(tools, p, mark, ink));
  } else if (kind === "crest" || kind === "caddy") {
    put(kind, creativeSolid(tools, kind, p, outline, emblem, count));
  } else if (kind === "token") {
    const ticks = [];
    for (let i = 0; i < count; i++) {
      const major = i % (count / 4) === 0;
      const d = major ? 0.19 * r : 0.095 * r;
      const point = C.evenOdd([
        [
          [-(major ? 2 : 1), r * 0.88],
          [0, r * 0.88 - d],
          [major ? 2 : 1, r * 0.88],
        ],
      ]);
      ticks.push(from(point.rotate((i * 360) / count), 1.05, t - 0.25));
    }
    put(
      "medallion",
      union(
        cyl(r, t),
        accent(band(r - 0.6, r - 1.9, 1.15, t - 0.25)),
        accent(M.union(ticks)),
        emblem(r * 0.94, t),
      ),
    );
  } else if (kind === "plate") {
    const grips = [];
    for (let i = 0; i < 3; i++)
      grips.push(
        from(
          round(0.85 * r, 0.22 * r, 0.095 * r)
            .translate(0, 0.72 * r)
            .rotate(120 * i),
          t + 4,
          -1,
        ),
      );
    const base = M.difference([cyl(r, t), ...grips]);
    put(
      "plate",
      union(
        base,
        accent(band(r - 0.5, 0.93 * r, 1.6, t - 0.35)),
        cyl(0.525 * r, 1.7, t - 0.3),
        accent(band(0.525 * r, 0.49 * r, 0.8, t + 1.15)),
        emblem(0.67 * r, t + 1.4),
      ),
    );
  } else if (kind === "tag") {
    const d = p.width * 0.6;
    const shell = round(p.width, d, 8);
    const border = shell.offset(-1.2).subtract(shell.offset(-2.5));
    put(
      "key-tag",
      union(
        from(shell, t).subtract(
          cyl(p.hole / 2, t + 2, -1).translate(-p.width / 2 + 8, 0, 0),
        ),
        accent(from(border, 1.1, t - 0.25)),
        emblem(d * 0.76, t, 6),
      ),
    );
  } else if (kind === "capsule") {
    const b = p.bore / 2,
      r = bodyRadius(p),
      h = p.depth + w,
      cap = socketRadius(p, p.gap) + w;
    const sleeve = cyl(r, h).subtract(cyl(b, p.depth + 1, w));
    const ribs = [];
    for (let i = 0; i < count; i++) {
      ribs.push(
        box(r - 0.12, 0, 2, 1.45, 1.8, h - 15).rotate([
          0,
          0,
          (i * 360) / count,
        ]),
      );
    }
    put(
      "body",
      union(
        sleeve,
        M.union(ribs),
        accent(band(r + 0.7, r - 0.5, 1.8, h - engagement - 2)),
      ),
      [-cap - 4, 0, 0],
    );
    const lid = cyl(cap, engagement + w).subtract(
      cyl(socketRadius(p, p.gap), engagement + 1, w),
    );
    // Keep the outside of the cap flat on the print bed. Put the mark inside the lid.
    put(
      "cap",
      union(
        lid,
        accent(band(cap + 0.65, cap - 0.4, 1.8, 1.2)),
        emblem(b * 1.18, w),
      ),
      [cap + 4, 0, 0],
    );
  } else if (kind === "fieldkit") {
    fieldKit(tools, p, emblem, count);
  } else if (kind === "stand") {
    // Each row is a pair of blind mortises cut along the insertion direction.
    // The cradle and front stop tilt together so the case slot stays constant.
    const foot = from(round(p.width, 140, 10), baseHeight);
    const sockets = [],
      labels = [],
      tabs = [-p.width / 4, p.width / 4];
    const row = (angle) => -33 + 1.8 * angle;
    for (const [i, angle] of designs.stand.fields.angle.options.entries()) {
      for (const x of tabs) sockets.push(socket(x, row(angle), angle, p.gap));
      labels.push(
        ...numerals(String(angle), p.width / 2 - 7.25, row(angle), baseHeight),
      );
      for (let j = 0; j <= i; j++)
        labels.push(
          box(
            -p.width / 2 + 6,
            row(angle) + (j - i / 2) * 2.2,
            15.7,
            6,
            1.1,
            1,
          ),
        );
    }
    const base = union(
      M.difference([foot, ...sockets]),
      accent(M.union(labels)),
      emblem(25, 16, 0, -51),
    );
    put("indexed-base", base);
    const width = p.width - 12,
      top = p.back + 26,
      start = 3.5;
    const back = from(round(width, top - start, 5), 6, -3)
      .rotate([90, 0, 0])
      .translate(0, 0, (top + start) / 2);
    const tenons = tabs.map(tab);
    const shelf = box(0, -3 - p.slot / 2, 20, width - 4, p.slot + 1, 6);
    const lip = box(0, -5 - p.slot, 20, width - 4, 4, 13);
    const cable = box(0, -15, 9, 21, 40, 27);
    const stripes = [-1, 1].flatMap((side) =>
      [0, 1, 2].map((i) =>
        box(side * (14 + i * 4), -7 - p.slot, 22, 1.6, 1.1, 8),
      ),
    );
    const cradle = union(
      back,
      ...tenons,
      shelf,
      lip,
      accent(M.union(stripes)),
    ).subtract(cable);
    // Print the full back flat. Reverse that transform only in the assembled GLB.
    const rad = (p.angle * Math.PI) / 180;
    const print = cradle.rotate([-90, 0, 0]).translate(0, 0, 3);
    put(
      "phone-cradle",
      print,
      [0, row(p.angle) + 3 * Math.cos(rad), baseHeight - 3 * Math.sin(rad)],
      90 - p.angle,
    );
  } else if (kind === "tray") {
    const shell = round(p.width, p.depth, 10);
    put(
      "tray",
      union(
        from(shell, p.height).subtract(from(shell.offset(-w), p.height, w)),
        accent(from(shell.subtract(shell.offset(-w)), 1, p.height - 0.3)),
        emblem(Math.min(p.width, p.depth) * 0.6, w),
      ),
    );
  } else if (kind === "dock") {
    const r = p.puck / 2 + p.gap,
      h = p.seat + 4,
      d = 2 * r + 49;
    const body = from(round(2 * r + 19, d, 12), h);
    put(
      "watch-dock",
      union(
        M.difference([
          body,
          cyl(r, p.seat + 1, 4).translate(0, 12, 0),
          box(0, d / 2, 3, 7, d - 22, h),
        ]),
        emblem(25, h, 0, -d / 2 + 18),
      ),
    );
  } else if (kind === "spool") {
    const h = 2.7,
      d = p.depth + 5;
    const base = from(round(p.width, d, 3), h);
    const top = base.translate(0, 0, h + p.slot);
    put(
      "spool-clip",
      union(
        base,
        top,
        box(0, d / 2 - 2, 0.5, p.width - 6, 4, 2 * h + p.slot - 1),
        emblem(0.75 * d, 2 * h + p.slot),
      ),
    );
  }
  return { parts, highlights, paints: tools.paints, values: p };
}

function createFitParts(kernel, kind, input) {
  const gaps = fitOptions(kind, input);
  const values = parameters(kind, input);
  const tools = tooling(kernel);
  const {
    M,
    from,
    round,
    band,
    parts,
    highlights,
    accent,
    union,
    put,
    tab,
    socket,
    numerals,
  } = tools;
  if (Object.hasOwn(cacheDesigns, kind)) {
    cacheSamples(tools, values, gaps, gapText);
    return { parts, highlights, values, gaps };
  }
  if (kind === "fieldkit") {
    fieldKitSamples(tools, values, gaps, gapText);
    return { parts, highlights, values, gaps };
  }
  const stand = kind === "stand";
  const radius = stand ? 0 : bodyRadius(values);
  const pitch = stand ? 34 : 2 * (radius + 4);
  const offset = (i) => [
    ((i % 2) - 0.5) * pitch,
    ((i < 2 ? 1 : -1) * (pitch + 12)) / 2,
    0,
  ];
  const mark = (label, y, z) => accent(M.union(numerals(label, 0, y, z)));
  const wall = 1.2;
  if (stand) {
    // Lay the tab on its back, in the same orientation as the full cradle STL.
    const grip = from(round(26, 13, 3), 6).translate(0, 10.5, 0);
    const gauge = union(
      tab(0).rotate([-90, 0, 0]).translate(0, 0, 3),
      grip,
      mark(String(values.angle), 10.5, 6),
    );
    put("tab-gauge", gauge, offset(0));
  } else {
    // Keep the full mating diameter and insertion length. The flange stops at
    // the rim of the socket instead of closing the ring with a solid floor.
    const gauge = union(
      band(radius, radius - wall, engagement + 2, 0),
      accent(band(radius + 2.5, radius - 0.8, 2, 0)),
    );
    put("body-gauge", gauge, offset(0));
  }
  gaps.forEach((gap, i) => {
    const label = gapText(gap);
    const inner = stand ? 0 : socketRadius(values, gap);
    const outer = stand ? 10 : inner + wall;
    const seat = stand
      ? from(round(26, 20, 3), baseHeight).subtract(
          socket(0, 3, values.angle, gap),
        )
      : band(outer, inner, engagement, 0);
    const face = -outer - 4.5;
    const plaque = from(round(27, 11, 2), 1.2).translate(0, face, 0);
    const part = union(seat, plaque, mark(label, face, 1.2));
    put(
      (stand ? "socket-" + values.angle + "deg-" : "ring-") + label + "mm",
      part,
      offset(i + 1),
    );
  });
  return { parts, highlights, values, gaps };
}
module.exports = { createParts, createFitParts, markContours };
