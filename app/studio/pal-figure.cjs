const nominalHeight = 80;
const palDesigns = {
  pal: {
    title: "Glitchfin in flight",
    goal: "Promotional",
    note: "One-piece airborne fish with round specs, a Starlight Band and a cloud base. Print upright and check supports under the fins, tail, glasses and band in your slicer.",
    fields: {
      height: {
        label: "Total height",
        min: 55,
        max: 120,
        value: nominalHeight,
        step: 1,
      },
      finReach: {
        label: "Fin beyond each cheek",
        min: 9,
        max: 20,
        value: 13,
        step: 0.5,
      },
      band: { label: "Band width", min: 25, max: 37, value: 31, step: 0.5 },
    },
  },
};

const palette = {
  body: "#4fbff7",
  belly: "#a7dffb",
  fins: "#e7e2cf",
  glasses: "#c8902e",
  hat: "#ffd45c",
};
const ink = "#202028";
const bronze = "#805635";
const sun = "#fff3b0";
const sky = "#0ba6f3";
const pearl = "#f5fcff";
const sides = [-1, 1];

// Work around the body centre at the 80 mm scale. The front of the fish
// faces -Y. Fin reach and band diameter are independent measurements.
const radiusX = 35,
  radiusY = 29.5,
  radiusZ = 29.5,
  centerZ = 42.5;
function front(x, z) {
  return -radiusY * Math.sqrt(1 - (x / radiusX) ** 2 - (z / radiusZ) ** 2);
}

function face({ M, C, paint, union }, colors) {
  // Bending each feature over the same curved face leaves the backs of the
  // rims, eye domes and mouth embedded all the way around their outlines.
  const fit = (shape, lift = 0) =>
    shape.warp((v) => {
      v[1] += front(v[0], v[2]) - lift;
    });
  const dome = (x, z, rx, rz, ry, lift, color, steps = 44) =>
    paint(
      fit(M.sphere(1, steps).scale([rx, ry, rz]).translate(x, 0, z), lift),
      color,
    );
  const belly = dome(0, -12.2, 19.4, 9.2, 1.55, 0.18, colors.belly, 80);
  const smile = C.circle(1.36, 24)
    .translate(6.2, 0)
    .revolve(96, 108)
    .rotate([0, 0, -144])
    .rotate([90, 0, 0])
    .translate(0, 0, -3.1);
  const lips = union(
    smile,
    ...sides.map((s) => M.sphere(1.36, 24).translate(s * 4.97, 0, -6.76)),
  );
  const mouth = paint(fit(lips, 1.67), "#3a2a2a");
  const bridge = paint(
    fit(
      M.sphere(1, 36)
        .scale([5.4, 1.65, 1.36])
        .warp((v) => {
          v[2] += 7.1 - 0.055 * v[0] ** 2;
        }),
      0.93,
    ),
    colors.glasses,
  );
  const eyes = sides.flatMap((s) => {
    const x = s * 12.7,
      z = 6.2;
    const rim = C.circle(1.56, 24)
      .translate(8.12, 0)
      .revolve(80)
      .rotate([90, 0, 0])
      .translate(x, 0, z);
    const arm = C.circle(1.26, 20)
      .translate(34.65, 0)
      .revolve(128, 64)
      .rotate([0, 0, -53])
      .scale([s, radiusY / radiusX, 1])
      .translate(0, 0, z)
      .warp((v) => {
        const t = Math.max(0, (v[1] + 10) / 16);
        v[0] -= s * 1.72 * t ** 3;
        v[2] -= 2.5 * t ** 2;
      });
    return [
      paint(fit(rim, 0.76), colors.glasses),
      paint(arm, colors.glasses),
      dome(s * 22.3, z, 1.62, 1.82, 1.84, 0.63, colors.glasses, 28),
      dome(s * 22.4, z, 0.79, 0.88, 0.96, 2.1, sun, 24),
      dome(x, z, 5.62, 6.42, 2.75, 0.08, ink, 60),
      dome(x - 1.75, z + 2.05, 1.74, 1.89, 1.04, 2.38, "#ffffff", 32),
      dome(x + 2.16, z - 1.55, 0.91, 0.95, 0.85, 2.36, "#b4e7ff", 24),
    ];
  });
  return union(belly, mouth, bridge, ...eyes);
}

function scales({ C, paint, union }, colors) {
  // A pair of staggered pixel trails nods to the species' afterimages. Wrap
  // each low, bevelled scale over the flanks behind the pectoral fins.
  const diamond = C.square(2.9, true)
    .offset(0.85, "Round", 2, 24)
    .rotate(45)
    .extrude(1.95, 0, 0, 0.73)
    .rotate([-90, 0, 0]);
  return union(
    ...sides.flatMap((s) =>
      [
        [12.7, 14, 0.81, colors.belly],
        [19.6, 14, 1.06, colors.belly],
        [19.6, 7.4, 1.06, sky],
        [26.5, 7.4, 0.81, sky],
      ].map(([x, z, k, tint]) =>
        paint(
          diamond
            .scale([k, 1, k])
            .translate(s * x, 0, z)
            .warp((v) => {
              v[1] -= front(v[0], v[2]) + 0.84;
            }),
          tint,
        ),
      ),
    ),
  );
}

function starlight({ C, M, paint, union }, colors, r) {
  // The band follows the slope of the head. Raise its front into a seat
  // for the star so even the broadest band holds the jewel at full height.
  const seat = radiusZ * Math.sqrt(1 - (r / radiusX) ** 2);
  const lip = (points) =>
    C.evenOdd([points])
      .revolve(112)
      .warp((v) => {
        const frontness = Math.max(0, -v[1] / Math.hypot(v[0], v[1]));
        const top = seat + 4.45 + (31.65 - seat - 4.45) * frontness ** 6;
        v[1] *= radiusY / radiusX;
        v[2] = seat - 2 + v[2] * (top - seat + 2);
      });
  const frame = lip([
    [r - 3.5, 0],
    [r - 0.88, 0],
    [r - 0.35, 0.08],
    [r - 0.35, 0.92],
    [r - 0.87, 1],
    [r - 3.1, 1],
    [r - 3.5, 0.92],
  ]);
  const gold = lip([
    [r - 1.1, 0.28],
    [r - 0.37, 0.28],
    [r, 0.36],
    [r, 0.76],
    [r - 0.37, 0.84],
    [r - 1.1, 0.84],
  ]);
  const star = C.evenOdd([
    [
      [0, 5.2],
      [1.96, 1.96],
      [5.2, 0],
      [1.96, -1.96],
      [0, -5.2],
      [-1.96, -1.96],
      [-5.2, 0],
      [-1.96, 1.96],
    ],
  ]).offset(0.8, "Round", 2, 32);
  const y = (-r * radiusY) / radiusX;
  const starZ = nominalHeight - centerZ - star.bounds().max[1];
  const mount = (profile, h, top, back) =>
    profile
      .extrude(h, 0, 0, top)
      .rotate([90, 0, 0])
      .translate(0, y + back, starZ);
  const rim = mount(star, 3.85, 0.88, 2.75);
  const gem = mount(star.scale(0.76), 1.42, 0.67, -0.84);
  const stone = M.sphere(1, 28)
    .scale([1.53, 0.86, 1.63])
    .translate(0, y - 2.1, starZ);
  return union(
    paint(frame, bronze),
    paint(gold, colors.hat),
    paint(rim, colors.glasses),
    paint(gem, colors.hat),
    paint(stone, sun),
  );
}

function fins({ M, paint, union }, colors, reach) {
  // Fan out from broad submerged roots. Curving the three overlapping rays
  // gives each fin a scalloped trailing edge and a convex reverse surface.
  const pectoral = (s, level, span, thickness) =>
    M.sphere(1, 48)
      .warp((v) => {
        const [u, d, h] = v,
          t = (u + 1) / 2;
        v[0] = 26 + t * (radiusX + span - 26);
        v[1] = 2.2 + t * t * 9 + thickness * d;
        v[2] = -1.1 + t * (level + 0.85 * s) + 5.15 * h * (0.52 + 0.93 * t);
      })
      .scale([s, 1, 1]);
  const fans = sides.flatMap((s) => [
    paint(pectoral(s, 10.9, reach - 0.66, 4.3), colors.fins),
    paint(pectoral(s, 0, reach, 4.84), colors.fins),
    paint(pectoral(s, -10.8, reach - 1.87, 4.15), "#d0c59b"),
  ]);
  // Turn the caudal fin slightly across the body so the fork reads in
  // profile and from behind. Keep its two lobes joined at the peduncle.
  const fluke = (s) =>
    M.sphere(1, 56).warp((v) => {
      const [x, u, z] = v,
        t = (u + 1) / 2;
      v[0] = 16.7 * t * t + 5.05 * x;
      v[1] = 20.5 + t * (23.8 + s * 1.7) - 2 * x;
      v[2] = -0.7 + s * (14 * t * t - t) + z * (4.15 + 4.25 * t);
    });
  const collar = M.sphere(1, 52)
    .scale([10.2, 10.5, 11.6])
    .translate(2.7, 23, 0);
  return union(
    ...fans,
    paint(collar, sky),
    ...sides.map((s) => paint(fluke(s), colors.fins)),
  );
}

function clouds({ M, C, paint, union }, colors, motif) {
  const base = C.evenOdd([
    [
      [0, 0],
      [31.4, 0],
      [32.55, 0.95],
      [32.55, 1.7],
      [31.95, 2.25],
      [31.95, 4.6],
      [32.72, 5.16],
      [32.72, 5.78],
      [31.86, 6.5],
      [0, 6.5],
    ],
  ]).revolve(128);
  const trim = C.circle(0.55, 16).translate(32.3, 1.55).revolve(128);
  const puff = (x, y, z, rx, ry, rz) =>
    M.sphere(1, 44).scale([rx, ry, rz]).translate(x, y, z);
  const bank = [puff(0, 1, 7.3, 23, 23, 11.4)];
  const count = motif === "minimal" ? 7 : motif === "radial" ? 13 : 10;
  for (let i = 0; i < count; i++) {
    const theta = (2 * Math.PI * i) / count;
    const x = Math.sin(theta),
      y = -Math.cos(theta);
    const r = 9 + Math.sin(theta * 3 - 1.1) * 1.27;
    bank.push(
      puff(20 * x, 20 * y, 7, r, r, 7.4 + 2.4 * Math.cos(theta * 3) + y),
    );
  }
  const wisps = sides.flatMap((s) => [
    puff(11.5 * s, -23.4, 6.7, 5.1, 4.55, 3.75),
    puff(25.3 * s, 5.6, 6.9, 4.85, 5.14, 4.67),
    puff(10.5 * s, 23.3, 6.8, 5.6, 5.14, 5.33),
  ]);
  return union(
    base,
    paint(trim, colors.hat),
    paint(union(...bank).trimByPlane([0, 0, 1], 5.7), pearl),
    paint(union(...wisps).trimByPlane([0, 0, 1], 5.7), "#cdeeff"),
  );
}

function palParts(tools, kind, p, emblem, motif) {
  const { M, union, put, paint } = tools;
  const colors = { ...palette, ...tools.tones };
  const scale = p.height / nominalHeight;
  const body = M.sphere(1, 144).scale([radiusX, radiusY, radiusZ]);
  const figure = union(
    paint(body, colors.body),
    face(tools, colors),
    scales(tools, colors),
    fins(tools, colors, p.finReach / scale),
    starlight(tools, colors, p.band / (2 * scale)),
  ).translate(0, 0, centerZ);
  put("glitchfin", union(figure, clouds(tools, colors, motif)).scale(scale));
}

module.exports = { palDesigns, palParts };
