const { parameters, designs } = require("./designs.cjs");
const { contours } = require("d3-contour");

function createParts(kernel, kind, input, art, motif = "classic") {
  const { Manifold: M, CrossSection: C } = kernel;
  const p = parameters(kind, input);
  const round = (width, depth, r = 3) =>
    C.square([width - 2 * r, depth - 2 * r], true).offset(r, "Round", 2, 48);
  const cyl = (r, h, z = 0) => M.cylinder(h, r, r, 96).translate(0, 0, z);
  const band = (outside, inside, h, z) =>
    cyl(outside, h, z).subtract(cyl(inside, h + 2, z - 1));
  const box = (x, y, z, w, d, h) =>
    M.cube([w, d, h]).translate(x - w / 2, y - d / 2, z);
  const from = (cross, h, z = 0) => cross.extrude(h).translate(0, 0, z);
  const parts = [];
  const highlights = new Set();
  const accent = (shape) => {
    const a = shape.asOriginal();
    highlights.add(a.originalID());
    return a;
  };
  const union = (...items) => M.union(items);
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
  const mark = C.evenOdd(
    loops.map((loop) =>
      loop.map(([x, y]) => [
        (x - (x0 + x1) / 2) / span,
        ((y1 + y0) / 2 - y) / span,
      ]),
    ),
  );
  function emblem(width, z, x = 0, y = 0) {
    const shape = mark.scale(width).simplify(Math.max(0.08, width / 170));
    if (shape.area() < 0.5)
      throw new Error(
        "The mark is too small for this design. Choose a simpler outline.",
      );
    return accent(from(shape, p.relief + 0.25, z - 0.25).translate(x, y, 0));
  }
  const put = (name, shape, offset = [0, 0, 0], rotation = 0) =>
    parts.push({ name, shape, offset, rotation });
  const r = p.diameter / 2,
    t = p.thickness,
    w = p.wall;
  const count = motif === "radial" ? 32 : motif === "minimal" ? 8 : 16;
  if (kind === "token") {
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
      r = b + w,
      h = p.depth + w,
      cap = r + p.gap + w;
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
      union(sleeve, M.union(ribs), accent(band(r + 0.7, r - 0.5, 1.8, h - 12))),
      [-cap - 4, 0, 0],
    );
    const lid = cyl(cap, 10 + w).subtract(cyl(r + p.gap, 11, w));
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
  } else if (kind === "stand") {
    // Each row is a pair of blind mortises cut along the insertion direction.
    // The cradle and front stop tilt together so the case slot stays constant.
    const foot = from(round(p.width, 140, 10), 16);
    const sockets = [],
      labels = [],
      tabs = [-p.width / 4, p.width / 4];
    const row = (angle) => -33 + 1.8 * angle;
    for (const [i, angle] of designs.stand.fields.angle.options.entries()) {
      for (const x of tabs)
        sockets.push(
          box(x, 0, -13, 18 + 2 * p.gap, 6 + 2 * p.gap, 19)
            .rotate([-angle, 0, 0])
            .translate(0, row(angle), 16),
        );
      const digits = String(angle);
      for (let d = 0; d < digits.length; d++) {
        const x = p.width / 2 - 7.25 + 5 * (d - (digits.length - 1) / 2);
        const segments = ["abcdef", "bc", "abdeg", "abcdg"][Number(digits[d])];
        for (const segment of segments) {
          const [dx, dy, a, b] = {
            a: [0, 3, 3.65, 0.85],
            b: [1.4, 1.5, 0.85, 3.3],
            c: [1.4, -1.5, 0.85, 3.3],
            d: [0, -3, 3.65, 0.85],
            e: [-1.4, -1.5, 0.85, 3.3],
            f: [-1.4, 1.5, 0.85, 3.3],
            g: [0, 0, 3.65, 0.85],
          }[segment];
          labels.push(box(x + dx, row(angle) + dy, 15.7, a, b, 1));
        }
      }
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
    const tenons = tabs.map((x) => box(x, 0, -13, 18, 6, 20));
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
      [0, row(p.angle) + 3 * Math.cos(rad), 16 - 3 * Math.sin(rad)],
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
  return { parts, highlights, values: p };
}
module.exports = { createParts };
