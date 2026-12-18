const {
  radialSolid,
  dimensions,
  throat,
  chamber,
  cap,
  cacheSamples,
} = require("./cache-thread.cjs");
const { stone, stump, incision } = require("./cache-natural.cjs");

const field = (label, min, max, value, step = 1) => ({
  label,
  min,
  max,
  value,
  step,
});
const common = {
  wall: field("Minimum wall", 2, 4, 2.4, 0.1),
  gap: field("Radial thread clearance", 0.2, 0.6, 0.35, 0.05),
  relief: field("Inside lid detail", 0.6, 2, 1, 0.1),
};
function design(title, note, bore, depth) {
  return {
    title,
    goal: "Functional",
    note:
      note +
      " Print both pieces open side up. Test the threads before use. No waterproof seal. Allow room for a watertight log sleeve and label the cache.",
    fields: {
      bore: field("Clear diameter", ...bore),
      depth: field("Clear depth below lid", ...depth),
      ...common,
    },
  };
}
const cacheDesigns = {
  screwcache: design(
    "Trail screw canister",
    "Turn the fluted lid clockwise to close. Use the smooth band for a finder label.",
    [16, 80, 34],
    [20, 120, 58],
  ),
  rockcache: design(
    "Weathered stone cache",
    "Turn the stone over to reach the recessed lid. Use the finger wells or a coin in the slot. Unscrew counterclockwise.",
    [20, 70, 36],
    [12, 45, 22],
  ),
  stumpcache: design(
    "Hollow stump cache",
    "The cut face with growth rings is a lid. Grip its bark edge and unscrew counterclockwise.",
    [20, 70, 38],
    [24, 96, 52],
  ),
};

function canister({ M, C, accent, from }, p, detail) {
  const { outside, bore } = dimensions(p);
  const floor = p.wall;
  const shoulder = floor + p.depth + throat;
  const grip = floor + 0.38 * p.depth;
  const plain = bore + p.wall + 0.25;
  const count = Math.round(outside * (1 + 0.3 * detail));
  const ridge = (a) => 0.55 * (1 + Math.cos(count * a));
  const shell = radialSolid(M, count * 10, (a) => [
    [plain - 0.5, 0],
    [plain + 0.5, 1.3],
    [plain + 0.5, 2.5],
    [plain + ridge(a), 3.6],
    [plain + ridge(a), grip - 1.4],
    [plain, grip],
    [plain, shoulder - 17],
    [outside + 0.45, shoulder - 13.5],
    [outside + 0.45, shoulder - 12],
    [outside, shoulder - 11.3],
    [outside, shoulder - 1.5],
    [outside + 0.45, shoulder - 0.8],
    [outside + 0.45, shoulder],
  ]);
  const height = 7.4;
  const plate = radialSolid(M, count * 10, (a) => [
    [outside - 0.4, 0],
    [outside + 0.4, 1.1],
    [outside + 0.4 + ridge(a), 2.6],
    [outside + 0.4 + ridge(a), height - 1.5],
    [outside + 0.45, height - 0.4],
    [outside + 0.45, height],
  ]);
  // Keep the bed face flat between narrow engraved compass strokes.
  const marks = [];
  for (let i = 0; i < 8; i++) {
    const length = outside * (i % 2 ? 0.52 : 0.76);
    marks.push(
      C.evenOdd([
        [
          [-0.95, 2.1],
          [0, 3.2],
          [0.95, 2.1],
          [0, length],
        ],
      ]).rotate(45 * i),
    );
  }
  return {
    floor,
    shoulder,
    shell,
    height,
    plate: plate.subtract(accent(incision(M, C.union(marks)))),
    names: ["fluted-canister", "compass-lid"],
  };
}

function assembledPose(kind, isLid, shoulder, height, top) {
  // Stones stand on their rim with the plug underneath. The other two
  // caches stay upright with the screw plug turning into the open neck.
  const stone = kind === "rockcache";
  const z = isLid ? shoulder + height : 0;
  return {
    offset: [0, 0, stone ? top - z : z],
    rotation: stone === isLid ? 0 : 180,
  };
}

function cacheParts(tools, kind, p, emblem, motif) {
  const detail = motif === "minimal" ? -1 : motif === "radial" ? 1 : 0;
  const build = { screwcache: canister, rockcache: stone, stumpcache: stump }[
    kind
  ];
  const { shell, floor, shoulder, plate, height, names } = build(
    tools,
    p,
    detail,
  );
  const body = shell.subtract(chamber(tools, p, floor, shoulder));
  const lid = cap(tools, p, plate, height, emblem);
  // Separate only the GLB parts. The exported STLs already sit on Z = 0.
  const right = body.boundingBox().max[0];
  const left = lid.boundingBox().min[0];
  const shift = (right - left + 9) / 2;
  const top = body.boundingBox().max[2];
  for (const [i, shape] of [body, lid].entries()) {
    tools.put(names[i], shape, [i ? shift : -shift, 0, 0]);
    tools.parts.at(-1).assembled = assembledPose(
      kind,
      i === 1,
      shoulder,
      height,
      top,
    );
  }
}

module.exports = { cacheDesigns, cacheParts, cacheSamples };
