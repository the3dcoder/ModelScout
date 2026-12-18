const arcanistDesigns = {
  arcanist: {
    title: "Sunsteel Arcanist",
    goal: "Promotional",
    note: "One-piece Guidlands Arcanist with a swept hat, Sunsteel plate and axe, and a Daydream Prism clasp. Stand upright on the rune base. Preview supports under the brim, hair, sleeves and axe before printing.",
    fields: {
      height: { label: "Total height", min: 65, max: 145, value: 92, step: 1 },
      brim: { label: "Brim overhang", min: 4, max: 12, value: 8, step: 0.5 },
      sweep: {
        label: "Hat tip swept back",
        min: 2,
        max: 18,
        value: 11,
        step: 1,
      },
    },
  },
};

const palette = {
  robe: "#404973",
  hat: "#686f99",
  skin: "#ffc2a1",
  hair: "#d7d3bd",
  eyes: "#cc2f7b",
  gold: "#e3cb52",
};
const shadow = "#2b2b45",
  leather = "#52333f",
  bronze = "#b56b25",
  silk = "#f4f1d6";
const both = [-1, 1];

// In model space the hero faces -Y. Construct each course as a surface of
// revolution, then bend its centreline and fold the cloth in cylindrical space.
function arcanistParts(tools, p) {
  const { M, C, paint, put } = tools;
  const { robe, hat, skin, hair, eyes, gold } = { ...palette, ...tools.tones };
  const scale = p.height / 92;
  const parts = [];
  const add = (shape, color) => parts.push(color ? paint(shape, color) : shape);
  const ball = (x, y, z, w, d, h, n = 32) =>
    M.sphere(1, n).scale([w, d, h]).translate(x, y, z);
  function turn(rings, form, n = 72) {
    const solid = C.evenOdd([rings]).revolve(n);
    return form
      ? solid.warp((v) => {
          const [x, y, z] = v;
          const r = Math.hypot(x, y);
          const a = Math.atan2(y, x);
          const [dr, dx, dy, dz, aspect = 1] = form(a, z, r);
          v[0] = (r + dr) * Math.cos(a) + dx;
          v[1] = (r + dr) * Math.sin(a) * aspect + dy;
          v[2] = z + dz;
        })
      : solid;
  }
  const hull = (...ellipses) => M.hull(ellipses.map((v) => ball(...v, 20)));
  // Facets meet along a ridge, with a flat back embedded into the mount.
  function stone(x, y, z, w, h, depth) {
    return M.hull([
      [0, -depth, 0],
      [w, 0, 0],
      [-w, 0, 0],
      [0, 0, h],
      [0, 0, -h],
      [w, depth, 0],
      [-w, depth, 0],
      [0, depth, h],
      [0, depth, -h],
    ]).translate(x, y, z);
  }
  // Display base. The foot of the axe rests on the upper step.
  add(
    turn(
      [
        [0, 0],
        [31.2, 0],
        [32, 0.8],
        [32, 2.8],
        [30.8, 4.5],
        [30.8, 5],
        [30, 5.8],
        [0, 5.8],
      ],
      null,
      108,
    ),
  );
  add(
    turn(
      [
        [30.4, 1.1],
        [32, 1.1],
        [32.45, 1.5],
        [32.45, 2.2],
        [32, 2.6],
        [30.4, 2.6],
      ],
      null,
      108,
    ),
    gold,
  );
  add(
    turn(
      [
        [23.8, 5.2],
        [30, 5.2],
        [29, 6.1],
        [24, 6.1],
      ],
      null,
      108,
    ),
    shadow,
  );
  const runes = [];
  for (let i = 0; i < 24; i++) {
    const a = (2 * Math.PI * i) / 24;
    const wide = i % 3 === 0;
    const jewel = M.hull([
      [0, 24, 5.7],
      [0, 29, 5.7],
      [wide ? 2 : 1, 26, 5.7],
      [wide ? -2 : -1, 26, 5.7],
      [0, 26, wide ? 7.2 : 6.7],
    ]);
    runes.push(jewel.rotate([0, 0, (180 * a) / Math.PI]));
  }
  add(M.union(runes), gold);
  // Layered cloak and boots, ribbed with channels that continue across the back.
  const folds = (a, z, r) => [
    (r > 4 ? 1 : 0) *
      (0.65 * Math.cos(10 * a + 0.053 * z) + 0.29 * Math.cos(5 * a)),
    0,
    2.8,
    0,
    0.89,
  ];
  add(
    turn(
      [
        [0, 5],
        [16.9, 5],
        [18.4, 6.6],
        [19.4, 8],
        [19, 11],
        [17, 16],
        [15, 22],
        [14.6, 28],
        [12, 34],
        [0, 34],
      ],
      folds,
      100,
    ),
    robe,
  );
  add(
    turn(
      [
        [16, 7],
        [19, 7],
        [19.8, 7.7],
        [19.9, 8.6],
        [19, 9.2],
        [16, 9.2],
      ],
      folds,
      100,
    ),
    hat,
  );
  for (const s of both) {
    add(
      ball(s * 8, -11.4, 8.4, 6.9, 7, 4.2).trimByPlane([0, 0, 1], 5.45),
      leather,
    );
    add(ball(s * 8, -12.1, 8, 6.55, 6.9, 1.6), bronze);
  }
  // The plate is visible around the tapering beard. The belt runs around the
  // entire figure so it still reads from behind.
  add(ball(0, -4.8, 21, 15.8, 12.8, 12.2, 44), bronze);
  for (let i = 0; i < 3; i++) {
    add(
      ball(0, -6.6, 16.4 + i * 4.1, 15.4 - i * 0.65, 11.6 - i * 0.3, 5, 40),
      gold,
    );
  }
  add(
    turn(
      [
        [0, 10.2],
        [16.3, 10.2],
        [17.4, 10.9],
        [17.4, 14],
        [16.8, 14.7],
        [0, 14.7],
      ],
      (a, z, r) => [0, 0, -1.7, 0, 1],
    ),
    leather,
  );
  add(stone(0, -19.6, 13, 6.1, 5.2, 2.8), gold);
  add(stone(0, -21.1, 13, 4.35, 3.65, 2.4), "#af2b70");
  add(stone(0, -22.4, 13.4, 2.7, 1.9, 1.6), "#ff6085");
  for (const s of both) {
    add(hull([s * 13, -0.5, 26, 7, 9, 7], [s * 18, -7, 19, 6, 7, 6]), robe);
    add(ball(s * 16, -3, 26.2, 8.4, 9.7, 6), bronze);
    add(ball(s * 16, -3, 27.8, 8.7, 9.7, 5.5), gold);
    add(ball(s * 18, -8.7, 19, 6.2, 6.7, 5.3), hat);
    add(ball(s * 18.4, -10.9, 18.4, 5.5, 5.4, 4.4), gold);
    add(ball(s * 18.6, -13.6, 17.6, 4.6, 4.7, 4.4), skin);
    add(ball(s * 16.3, -16.4, 18.4, 2.5, 2.45, 2.7), skin);
  }
  // Forged axe on the viewer's left. The blade has a convex sweep and a
  // separate cutting edge. Both embed in the same solid as the grip.
  function blade(points, thickness, y) {
    return C.evenOdd([points])
      .offset(0.72, "Round", 2, 24)
      .extrude(thickness)
      .rotate([90, 0, 0])
      .translate(0, y + thickness / 2, 0);
  }
  const haft = (a, b, r, color) =>
    add(
      hull(
        [-18 - (a - 14) * 0.1, -16.3, a, r, r, r],
        [-18 - (b - 14) * 0.1, -16.3, b, r, r, r],
      ),
      color,
    );
  haft(8, 39, 2.05, leather);
  haft(8, 10, 2.65, bronze);
  haft(25.5, 37, 2.65, gold);
  haft(37, 39, 2.3, bronze);
  add(
    blade(
      [
        [-18.5, 29],
        [-23.5, 28],
        [-29, 24],
        [-31, 27],
        [-31.6, 31],
        [-30.6, 35],
        [-28.5, 38.5],
        [-25, 35],
        [-18.5, 34],
      ],
      4.4,
      -16.4,
    ),
    bronze,
  );
  add(
    blade(
      [
        [-19, 30],
        [-24.6, 29.6],
        [-28, 27.5],
        [-29.4, 31.4],
        [-28.2, 35.6],
        [-24, 33.4],
        [-19, 33],
      ],
      5.4,
      -16.55,
    ),
    gold,
  );
  add(
    blade(
      [
        [-29, 24.2],
        [-31, 27.4],
        [-31.6, 31],
        [-30.6, 35],
        [-28.5, 38.6],
        [-27.8, 37.1],
        [-29.6, 31],
        [-28.1, 25.6],
      ],
      4.8,
      -16.55,
    ),
    silk,
  );
  add(stone(-19.8, -19.1, 31.6, 3, 3.8, 1.6), gold);
  // Face, silver hair and beard. The swept locks are solids, including on
  // the back, with a rounded undercut so no narrow pointed ends float free.
  add(ball(0, 1.5, 41.4, 21.3, 19.6, 20.2, 64), "#a69a8c");
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.36;
    const flow = (offset, r, z, w, h) => [
      Math.sin(a + offset) * r,
      Math.cos(a + offset) * r + 1.3,
      z,
      w,
      w,
      h,
    ];
    add(
      hull(
        flow(0, 16, 48, 5.8, 7),
        flow(0.02, 17, 36, 5.2, 9),
        flow(0.16, 16, 27 + 2 * Math.cos(i * 3), 3.6, 5),
      ),
      hair,
    );
  }
  add(ball(0, -4.7, 43.9, 18.55, 16.9, 17.9, 64), skin);
  for (const s of both) {
    add(
      hull(
        [s * 15.4, -12, 47, 4.7, 5.1, 9],
        [s * 17.1, -9, 35, 4.6, 5, 7],
        [s * 16.6, -11, 30, 3.5, 3, 4],
      ),
      hair,
    );
    add(
      hull(
        [s * 10.1, -15, 53.4, 6, 5.2, 5],
        [s * 14, -14.6, 47.5, 3.1, 3.6, 4.6],
      ),
      silk,
    );
    add(
      hull([s * 6, -20, 42, 2.1, 1.9, 2], [s * 6, -20.3, 46, 2.1, 1.9, 2]),
      "#9c2a70",
    );
    add(ball(s * 6, -21.2, 45.9, 1.87, 1.47, 2.3), eyes);
    add(ball(s * 6 - 0.48, -22.22, 46.9, 0.83, 0.82, 0.94, 20), silk);
    add(
      hull(
        [s * 7.5, -14.8, 33, 6.1, 4.8, 5],
        [s * 7.1, -14.7, 27.3, 4.8, 5.3, 6],
        [s * 4.8, -16.7, 23.8, 3.4, 4, 4],
      ),
      hair,
    );
    add(
      hull(
        [s * 2, -18.1, 35, 3.3, 4.2, 3.5],
        [s * 7.6, -17.5, 34, 4.7, 4.4, 3.4],
        [s * 11.8, -16.8, 35.2, 2.5, 3, 2.3],
      ),
      silk,
    );
  }
  add(
    hull(
      [0, -17, 30.7, 7.4, 5.75, 6],
      [0, -17.8, 24.6, 5.2, 5.6, 6.2],
      [1.2, -18.6, 20.8, 2.8, 3.6, 3],
    ),
    hair,
  );
  add(ball(0, -20.75, 37.2, 2.3, 2.2, 1.7), skin);
  // Wide, undulating brim swept upward at the front. The crown gradually
  // bends backwards following the profile sprite's side view.
  const R = 23 + p.brim / scale;
  const wave = (a, z, r) => [
    0,
    0,
    0,
    (r / R) ** 2 *
      (1.45 * Math.cos(3 * a + 1) +
        1.75 * Math.sin(2 * a - 0.2) -
        2.5 * Math.sin(a)),
    0.91,
  ];
  add(
    turn(
      [
        [0, 54],
        [22, 54],
        [R - 1.6, 53.65],
        [R, 54.8],
        [R, 56.6],
        [R - 1.4, 57.85],
        [R - 6, 59],
        [18, 60],
        [0, 60],
      ],
      wave,
      112,
    ),
    robe,
  );
  add(
    turn(
      [
        [R - 1.7, 54.5],
        [R - 0.1, 54.5],
        [R + 0.4, 55.1],
        [R + 0.42, 55.85],
        [R - 0.2, 56.4],
        [R - 1.7, 56.4],
      ],
      wave,
      112,
    ),
    shadow,
  );
  const sweep = (a, z, r) => {
    const t = (z - 56) / 36;
    return [0, -2.2 * t * t, (p.sweep / scale) * t * t, 0, 0.93];
  };
  add(
    turn(
      [
        [0, 56],
        [23.4, 56],
        [23, 60],
        [19.3, 66],
        [18.6, 68],
        [18.9, 69.5],
        [17.3, 71],
        [14, 74.5],
        [10, 81],
        [8.6, 85],
        [6, 89.2],
        [4, 91.5],
        [2, 92],
        [0, 92],
      ],
      sweep,
      96,
    ),
    hat,
  );
  add(
    turn(
      [
        [16, 58],
        [23.8, 58],
        [23.3, 61],
        [20, 66.2],
        [18.5, 66.7],
        [16, 66.7],
      ],
      sweep,
      96,
    ),
    shadow,
  );
  add(
    turn(
      [
        [18, 64],
        [21.5, 64],
        [20.5, 65.6],
        [18, 65.6],
      ],
      sweep,
      96,
    ),
    gold,
  );
  add(stone(-1, -21.2, 62.7, 4.95, 5.4, 2.6), bronze);
  add(stone(-1, -22.25, 62.7, 3.7, 4.2, 2.5), gold);
  add(stone(-1, -23.5, 62.7, 2.25, 2.8, 2.2), eyes);
  put("sunsteel-arcanist", M.union(parts).scale(scale));
}
module.exports = { arcanistDesigns, arcanistParts };
