const { normalizeOutline, shield } = require("./outline.mjs");

// Share the actual print-scale measurements with the offline design review.
function profileMeasurements(outline, width, tray = false) {
  const points = normalizeOutline(outline);
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const k = width / (Math.max(...xs) - Math.min(...xs));
  const span = Math.max(...ys) - Math.min(...ys);
  // Bound the print depth on very tall or very shallow artwork. Keep the
  // original design center so the nested terraces follow asymmetric marks.
  const depth = tray
    ? Math.min(125, Math.max(width * 0.55, span * k * 0.76))
    : Math.min(width * 1.2, Math.max(width * 0.64, span * k));
  const loop = points.map(([x, y]) => [
    (x - 50) * k,
    ((50 - y) * depth) / span,
  ]);
  // Distance to the closest supporting line in actual millimetres.
  const radius = Math.min(
    ...loop.map(([x, y], i) => {
      const [u, v] = loop[(i + 1) % loop.length];
      return Math.abs(x * v - y * u) / Math.hypot(x - u, y - v);
    }),
  );
  return { loop, radius, emblemWidth: radius * (tray ? 0.8 : 0.685) };
}

function crest(
  { C, M, accent, from, union },
  p,
  { shape, radius, emblemWidth },
  emblem,
  count,
) {
  const t = p.thickness;
  // An integral bridge from the central field supports the eyelet even if
  // the outline has sloping shoulders or an asymmetric peak.
  const bore = p.hole / 2,
    outer = bore + 3;
  const y = shape.bounds().max[1] + outer + 0.8;
  const ring = C.circle(outer, 64).translate(0, y);
  const hole = C.circle(bore, 64).translate(0, y);
  const blank = shape
    .add(C.hull([C.circle(outer + 1, 48), ring]))
    .subtract(hole)
    .simplify(0.01);
  const base = from(blank, t);
  const eye = accent(
    from(
      C.circle(outer - 0.45, 64).subtract(C.circle(bore + 0.45, 64)),
      1,
      t - 0.25,
    ).translate(0, y, 0),
  );
  const line = shape.scale(0.965).subtract(shape.scale(0.905));
  const edge = accent(from(line, 1, t - 0.25));
  const relief = shape
    .scale(0.85)
    .extrude(1.55, 0, 0, 0.93)
    .translate(0, 0, t - 0.25);
  const face = shape
    .scale(0.715)
    .extrude(1.25, 0, 0, 0.93)
    .translate(0, 0, t + 1.05);
  // Each ray is a low faceted jewel, inset far enough to leave a square
  // emblem unobstructed even at the minimum center clearance.
  const rays = [];
  const z = t + 2.3,
    r = radius;
  for (let i = 0; i < count; i++) {
    const major = i % (count / 4) === 0;
    const w = major ? 0.066 * r : 0.046 * r;
    const ray = M.hull([
      [0, (major ? 0.48 : 0.53) * r, z - 0.2],
      [w, 0.59 * r, z - 0.2],
      [0, 0.66 * r, z - 0.2],
      [-w, 0.59 * r, z - 0.2],
      [0, 0.59 * r, z + (major ? 1 : 0.65)],
    ]);
    rays.push(ray.rotate([0, 0, (i * 360) / count]));
  }
  return union(
    base,
    eye,
    edge,
    relief,
    face,
    accent(union(...rays)),
    emblem(emblemWidth, z),
  );
}

function caddy(
  { C, M, accent, from, union, cyl, band },
  p,
  { shape, radius, emblemWidth },
  emblem,
  count,
) {
  const floor = p.wall + 0.8;
  const bounds = shape.bounds();
  const bore = p.bore / 2,
    r = bore + p.wall;
  const y = bounds.max[1] + r + 2;
  const center = (bounds.min[0] + bounds.max[0]) / 2;
  const x = [center - r - 3, center + r + 3];
  const bridge = C.hull([
    C.circle(radius * 0.55, 48),
    ...x.map((xx) => C.circle(r + 2.5, 72).translate(xx, y)),
  ]);
  const foot = from(shape.add(bridge).simplify(0.015), floor);
  const rim = shape.subtract(
    shape.offset(-p.wall, "Round", 2, 32).simplify(0.02),
  );
  const lip = from(rim, 8.25, floor - 0.25);
  const trim = accent(from(rim, 1.05, floor + 7.75));
  function cup(index) {
    const h = index ? p.height * 0.76 : p.height;
    // A tapered foot, vertical flutes and twin collars leave the bore
    // unobstructed. Both cups have the same bed-facing solid floor.
    const flare = M.cylinder(5, r + 1.9, r, 96).translate(0, 0, floor - 0.25);
    const flutes = [];
    for (let i = 0; i < count; i++) {
      flutes.push(
        cyl(0.83, h - floor - 9, floor + 1.5)
          .translate(r - 0.1, 0, 0)
          .rotate([0, 0, (i * 360) / count]),
      );
    }
    const barrel = union(
      cyl(r, h - floor + 0.25, floor - 0.25),
      flare,
      ...flutes,
    ).subtract(cyl(bore, h, floor - 0.5));
    return union(
      barrel,
      accent(band(r + 0.82, r - 0.5, 2, h - 3.25)),
      accent(band(r + 0.82, r - 0.5, 1.3, h - 6.2)),
    ).translate(x[index], y, 0);
  }
  return union(foot, lip, trim, cup(0), cup(1), emblem(emblemWidth, floor));
}

function creativeSolid(tools, kind, p, outline = shield, emblem, count) {
  const { loop, ...measurements } = profileMeasurements(
    outline,
    p.width,
    kind === "caddy",
  );
  const shape = tools.C.evenOdd([loop]).simplify(0.01);
  const make = kind === "crest" ? crest : caddy;
  return make(tools, p, { shape, ...measurements }, emblem, count);
}

module.exports = { creativeSolid, profileMeasurements };
