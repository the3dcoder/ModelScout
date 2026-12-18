const engagement = 7;

// Use the same corner centers on the tray, lid and test coupons. Growing the
// radii along with the sides maintains the specified clearance around each bend.
function envelopes({ from, round }, width, depth, wall) {
  function blank(margin, height, z = 0) {
    const profile = round(
      width + 2 * margin,
      depth + 2 * margin,
      wall + margin,
    );
    return from(profile, height, z);
  }
  const lid = (gap) =>
    blank(gap + wall, engagement + wall).subtract(
      blank(gap, engagement + 1, wall),
    );
  return { blank, lid };
}

function fieldKit(tools, p, emblem, count) {
  const { M, accent, box, cyl, put, union } = tools;
  const { allowance: a, gap, wall: w, relief } = p;
  const log = p.logDiameter + 2 * a;
  const pencil = p.pencilDiameter + 2 * a;
  const length = Math.max(p.logLength, p.pencilLength) + 2 * a;
  const width = length + 2 * w;
  const depth = log + pencil + 3 * w;
  const roof = w + Math.max(log, pencil);
  const height = roof + relief;
  const { blank, lid } = envelopes(tools, width, depth, w);

  // Each item has its own end stops and floor. The rim seats against the lid,
  // while the lower divider and stops leave the raised artwork clear.
  const well = (y, span, diameter) =>
    box(0, y, roof - diameter, span + 2 * a, diameter, diameter + relief + 1);
  const divider = (pencil - log) / 2;
  const scoop = cyl(12, w + 1)
    .rotate([90, 0, 0])
    .translate(
      0,
      divider + (w + 1) / 2,
      roof + 12 - Math.min(8, 0.65 * Math.min(log, pencil)),
    );
  const tray = M.difference([
    blank(0, height),
    box(0, 0, roof - 0.5, length, depth - 2 * w, relief + 1.5),
    well((pencil + w) / 2, p.logLength, log),
    well(-(log + w) / 2, p.pencilLength, pencil),
    scoop,
  ]);
  put("field-tray", tray, [0, depth / 2 + 4, 0]);

  // Cut shallow grip grooves only into the exterior. Print both parts open
  // side up so neither the lid roof nor its inside mark needs bridging.
  const edge = depth / 2 + gap + w;
  const grooves = [];
  for (let i = 0; i < count / 2; i++) {
    const x = (i - (count / 2 - 1) / 2) * 2.8;
    for (const side of [-1, 1])
      grooves.push(
        M.cylinder(engagement + w + 2, 0.85, 0.85, 24).translate(
          x,
          side * (edge + 0.3),
          -1,
        ),
      );
  }
  const markWidth = Math.min(length, depth - 2 * w) - 2 * gap - 3;
  const cover = union(
    lid(gap).subtract(accent(M.union(grooves))),
    emblem(markWidth, w),
  );
  put("slip-lid", cover, [0, -edge - 4, 0]);
}

function fieldKitSamples(tools, { wall: w }, gaps, gapText) {
  const { M, accent, box, from, numerals, put, round, union } = tools;
  const width = 28,
    depth = 16;
  const { blank, lid } = envelopes(tools, width, depth, w);
  const offset = (i) => [i % 2 ? 23 : -23, i < 2 ? 25 : -19, 0];
  const gauge = union(blank(0, engagement + 2), accent(blank(2, 2))).subtract(
    box(0, 0, -1, width - 2 * w, depth - 2 * w, engagement + 4),
  );
  put("tray-gauge", gauge, offset(0));
  gaps.forEach((gap, i) => {
    const label = gapText(gap);
    const y = -depth / 2 - gap - w - 4.5;
    const plaque = from(round(27, 11, 2), 1.2).translate(0, y, 0);
    const mark = accent(M.union(numerals(label, 0, y, 1.2)));
    put("lid-" + label + "mm", union(lid(gap), plaque, mark), offset(i + 1));
  });
}

module.exports = { fieldKit, fieldKitSamples };
