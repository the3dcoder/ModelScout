const field = (label, min, max, value, step = 1) => ({
  label,
  min,
  max,
  value,
  step,
});
const relief = field("Raised detail", 0.6, 2, 1.2, 0.1);
const gymDesigns = {
  counter: {
    title: "Twin workout counter",
    goal: "Functional",
    note: "Print all three pieces flat, numbers up. On a level surface, seat the dials on the tall posts with zero at each arrow. Lift a dial 3 mm, turn and lower it onto the short pin. Count sets and rounds separately or read both arrows as 00–99. Test the fit first. Pack the loose pieces separately.",
    fields: {
      diameter: field("Dial diameter", 54, 76, 60),
      thickness: field("Dial thickness", 5, 9, 6, 0.5),
      gap: field("Post and pin radial clearance", 0.2, 0.6, 0.35, 0.05),
      relief,
    },
  },
  wraps: {
    title: "Hand wrap rolling station",
    goal: "Functional",
    note: "Measure the dry cloth wrap, finished roll and thickest end. Leave clearance in the feed slot. Print both pieces flat with forks up. Test the turntable in the circular seat. Hold the grip on a table, feed the end between the forks, turn the rim by hand and lift the roll off. Wind loosely for storage.",
    fields: {
      wrapWidth: field("Cloth width", 25, 85, 51),
      rollDiameter: field("Finished roll diameter", 36, 96, 70),
      slot: field("Clear feed slot", 1.5, 8, 4, 0.25),
      gap: field("Turntable radial clearance", 0.2, 0.8, 0.4, 0.05),
      relief,
    },
  },
};

// Smooth finger scallops. Every crest stays on the specified outside circle.
function scallops(C, radius, count, depth) {
  const samples = 16 * count;
  const points = Array.from({ length: samples }, (_, i) => {
    const a = (2 * Math.PI * i) / samples;
    const r = radius - (depth * (1 - Math.cos(count * a))) / 2;
    return [r * Math.sin(a), r * Math.cos(a)];
  });
  return C.evenOdd([points]);
}

function place(tools, name, shape, offset, assembled = [0, 0, 0]) {
  tools.put(name, shape, offset);
  tools.parts.at(-1).assembled = { offset: assembled, rotation: 0 };
}

function counter(tools, p, emblem, motif) {
  const { C, M, from, round, cyl, band, numerals, accent, union } = tools;
  const { thickness: t, gap, relief } = p;
  const r = p.diameter / 2;
  const x = r + 14;
  const index = 0.39 * r;
  const deck = 3.6;
  const seat = deck + 1;
  const axle = 4.5;
  const pin = 1.85;
  const stations = [-x, x];
  const land = C.hull([
    C.circle(r - 4, 96),
    round(27, 14, 6).translate(0, r + 4),
  ]);
  const bridge = round(2 * x, 38, 8)
    .add(land.translate(-x, 0))
    .add(land.translate(x, 0));
  const arrow = C.evenOdd([
    [
      [-6, 8],
      [-1, 2],
      [1, 2],
      [6, 8],
      [6, 9.5],
      [-6, 9.5],
    ],
  ]).translate(0, r);
  // A short chamfer helps locate both pins. The taller journal still engages
  // the dial while it is lifted clear of the 2.2 mm indexing pin.
  function post(radius, height, taper) {
    return union(
      cyl(radius, height - taper + 0.3, seat - 0.3),
      M.cylinder(taper, radius, radius - taper, 96).translate(
        0,
        0,
        seat + height - taper,
      ),
    );
  }
  const support = union(
    cyl(0.535 * r, 1.25, deck - 0.25),
    accent(band(r - 5, r - 7.4, 1.25, deck - 0.25)),
    post(axle, t + 1, 1),
    accent(post(pin, 2.2, 0.65).translate(0, index, 0)),
    accent(from(arrow, t + 1.25, deck - 0.25)),
  );
  const bars = motif === "minimal" ? 2 : motif === "radial" ? 6 : 4;
  const treads = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < bars; i++) {
      const stripe = round(2.3, 4.6, 0.8).rotate(-24);
      treads.push(
        from(stripe, 1, deck - 0.2).translate(
          4.3 * (i - (bars - 1) / 2),
          side * 15.5,
          0,
        ),
      );
    }
  }
  const base = union(
    from(bridge, deck),
    ...stations.map((s) => support.translate(s, 0, 0)),
    from(round(24, 24, 5), 2.2, deck - 0.2),
    emblem(18, deck + 2),
    accent(M.union(treads)),
  );
  place(tools, "counter-base", base, [0, r + 4, 0]);

  const profile = scallops(C, r, 10, 0.092 * r);
  const holes = [cyl(axle + gap, t + 2, -1)];
  const digits = [];
  for (let i = 0; i < 10; i++) {
    const rotation = [0, 0, i * 36];
    holes.push(
      cyl(pin + gap, t + 2, -1)
        .translate(0, index, 0)
        .rotate(rotation),
    );
    // The single right-hand stroke of "1" needs centering. Rotate glyphs
    // with their holes so the selected digit always reads upright.
    const digit = M.union(numerals(String(i), i === 1 ? -1.4 : 0, 0, 0));
    digits.push(
      digit
        .scale([r / 24, r / 24, relief / 0.7])
        .translate(0, 0.725 * r, t)
        .rotate(rotation),
    );
  }
  const edge = profile.subtract(profile.scale(0.95));
  const dial = union(
    M.difference([from(profile, t), ...holes]),
    accent(from(edge, 0.95, t - 0.25)),
    accent(M.union(digits)),
  );
  place(tools, "left-dial", dial, [-x, -r - 4, 0], [-x, 0, seat]);
  place(tools, "right-dial", dial, [x, -r - 4, 0], [x, 0, seat]);
}

function wraps(tools, p, emblem, motif) {
  const { C, M, from, round, cyl, band, accent, union } = tools;
  const r = p.rollDiameter / 2 + 10;
  const rim = r + p.gap;
  const grip = -r - 32;
  const floor = 3.6;
  const seat = floor + 0.8;
  const outline = C.hull([
    C.circle(rim + 4.5, 160),
    C.circle(28, 96).translate(grip, 0),
  ]);
  const handle = round(34, 16, 7.5).translate(grip, -10);
  const trim = handle.offset(2.1).subtract(handle.offset(0.8));
  // The center and outer pads support the wheel. Six open windows reduce
  // material and let the owner push out the turntable from underneath.
  // Keep the inner width fixed so the spokes stay joined at every diameter.
  const aperture = C.evenOdd([
    [
      [-3.5, 13.8],
      [3.5, 13.8],
      [0.17 * r, r - 11.8],
      [-0.17 * r, r - 11.8],
    ],
  ]).offset(1.8, "Round", 2, 48);
  const windows = [];
  for (let i = 0; i < 6; i++) {
    windows.push(from(aperture.rotate(i * 60), floor + 2, -1));
  }
  const base = union(
    M.difference([from(outline.subtract(handle), floor), ...windows]),
    accent(from(trim, 1.1, floor - 0.25)),
    from(round(22, 22, 5), 1.8, floor - 0.2).translate(grip, 12, 0),
    emblem(17, floor + 1.6, grip, 12),
    cyl(10, 1, floor - 0.2),
    accent(band(r - 4, r - 6.5, 1, floor - 0.2)),
    from(
      C.circle(rim + 3.6, 160).subtract(C.circle(rim, 160)),
      seat + 4 - floor + 0.2,
      floor - 0.2,
    ),
  );
  place(tools, "grip-base", base, [0, rim + 8, 0]);

  // Keep the cloth path flush with the wheel, including the feed side.
  // Recesses give the thumb purchase without a crank crossing the wrap.
  const count = motif === "minimal" ? 12 : motif === "radial" ? 24 : 16;
  const thickness = 7.2;
  const grooves = [];
  for (let i = 0; i < count; i++) {
    const groove = round(2.4, 5.5, 1)
      .translate(0, r - 5.5)
      .rotate((360 * i) / count);
    grooves.push(from(groove, 1.2, thickness - 0.8));
  }
  const wheel = from(scallops(C, r, count, 1.5), thickness).subtract(
    accent(M.union(grooves)),
  );

  // Two rounded half-rounds taper about their own centers, so the feed gap
  // opens toward the tip and the roll can slide off without disassembly.
  const y = (13 + p.slot / 2) / 2;
  const root = C.circle(11.6, 96)
    .intersect(C.square([28, 14]).translate(-14, p.slot / 2 + 1.4))
    .offset(1.4, "Round", 2, 48)
    .translate(0, -y);
  const rise = p.wrapWidth + 3;
  const fork = union(
    root.extrude(rise, 0, 0, 0.93),
    accent(root.scale(0.93).extrude(1.5, 0, 0, 0.82).translate(0, 0, rise)),
  ).translate(0, y, thickness);
  const table = union(wheel, fork, fork.rotate([0, 0, 180]));
  place(tools, "wrap-turntable", table, [0, -r - 4, 0], [0, 0, seat]);
}

function gymParts(tools, kind, p, emblem, motif) {
  if (kind === "counter") counter(tools, p, emblem, motif);
  if (kind === "wraps") wraps(tools, p, emblem, motif);
}

module.exports = { gymDesigns, gymParts };
