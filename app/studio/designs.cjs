const field = (label, min, max, value, step = 1) => ({
  label,
  min,
  max,
  value,
  step,
});
const relief = field("Raised detail", 0.6, 2, 1.2, 0.1);
const thickness = field("Base thickness", 3, 8, 4, 0.5);
const wall = field("Wall thickness", 1.8, 4, 2.4, 0.1);
const designs = {
  token: {
    title: "Trail medallion",
    goal: "Promotional",
    note: "A raised emblem inside a compass bezel. Check fine lines at the intended print size.",
    fields: { diameter: field("Diameter", 42, 100, 62), thickness, relief },
  },
  plate: {
    title: "Weight plate badge",
    goal: "Promotional",
    note: "A pocket plate with three grip openings. The central boss carries the project mark.",
    fields: { diameter: field("Diameter", 54, 120, 78), thickness, relief },
  },
  tag: {
    title: "Emblem key tag",
    goal: "Promotional",
    note: "A rounded tag with a raised border and a hole for a split ring.",
    fields: {
      width: field("Tag width", 50, 105, 68),
      hole: field("Ring hole", 4, 8, 5, 0.5),
      thickness,
      relief,
    },
  },
  capsule: {
    title: "Hidden log capsule",
    goal: "Functional",
    note: "Body and slip cap print separately. Test the gap on your printer. No seal or locking mechanism.",
    fields: {
      bore: field("Inside diameter", 20, 65, 32),
      depth: field("Inside depth", 25, 100, 48),
      wall,
      gap: field("Radial clearance", 0.15, 0.8, 0.35, 0.05),
      relief,
    },
  },
  stand: {
    title: "Workout phone stand",
    goal: "Functional",
    note: "One print set covers 0°, 10°, 20° and 30° from vertical. Seat both tabs in the same numbered row. Center the phone in portrait or landscape. Check the case, lens, charging lead, clearance and stability before filming. Print the cradle on its back with support under the front lip as needed.",
    fields: {
      angle: {
        label: "Preview tilt from vertical",
        options: [0, 10, 20, 30],
        value: 10,
      },
      width: field("Stand width", 86, 135, 108),
      slot: field("Case slot", 8, 23, 14, 0.5),
      back: field("Support above seat", 34, 68, 52),
      gap: field("Tab clearance per side", 0.12, 0.5, 0.22, 0.01),
      relief,
    },
  },
  tray: {
    title: "Player token tray",
    goal: "Functional",
    note: "A rounded sorting tray with an embossed floor. Check clearance for your pieces.",
    fields: {
      width: field("Tray width", 65, 170, 112),
      depth: field("Tray depth", 48, 120, 78),
      height: field("Rim height", 12, 36, 19),
      wall,
      relief,
    },
  },
  dock: {
    title: "Watch puck rest",
    goal: "Functional",
    note: "A desktop recess with an open cable channel. Check the puck diameter and cable bend before printing.",
    fields: {
      puck: field("Puck diameter", 22, 45, 29, 0.5),
      seat: field("Recess depth", 3, 10, 5, 0.5),
      gap: field("Radial clearance", 0.15, 0.8, 0.4, 0.05),
      relief,
    },
  },
  spool: {
    title: "Spool label clip",
    goal: "Functional",
    note: "A slotted marker that slips onto a spool rim. Allow clearance over the measured flange.",
    fields: {
      width: field("Marker width", 38, 77, 52),
      slot: field("Flange slot", 2, 9, 4, 0.2),
      depth: field("Grip depth", 12, 28, 19),
      relief,
    },
  },
  crest: {
    title: "Hanging relief crest",
    goal: "Promotional",
    note: "A stepped silhouette with a raised emblem and a reinforced eyelet at the top. Check the cord diameter and the thinnest strokes before printing.",
    fields: {
      width: field("Crest width", 64, 130, 90),
      thickness,
      hole: field("Eyelet bore", 4, 8, 5, 0.5),
      relief,
    },
  },
  caddy: {
    title: "Twin pen caddy",
    goal: "Functional",
    note: "Two pen wells of different heights share a base with a shallow tray. Measure your pens and check balance with the wells loaded.",
    fields: {
      width: field("Caddy width", 110, 175, 140),
      height: field("Tall well height", 42, 90, 64),
      bore: field("Inside diameter of each well", 16, 32, 24),
      wall,
      relief,
    },
  },
};
const pairs = {
  trails: ["token", "capsule"],
  fitness: ["plate", "stand"],
  printing: ["tag", "spool"],
  watches: ["token", "dock"],
  games: ["token", "tray"],
  general: ["tag", "stand"],
  mobile: ["tag", "stand"],
  web: ["tag", "stand"],
};
function parameters(kind, input = {}) {
  if (!Object.hasOwn(designs, kind)) throw new Error("Unknown design family.");
  const fields = designs[kind].fields;
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).some((k) => !Object.hasOwn(fields, k))
  )
    throw new Error("Unsupported measurement.");
  const values = {};
  for (const [key, { value, label, min, max, options }] of Object.entries(
    fields,
  )) {
    const n = Object.hasOwn(input, key) ? input[key] : value;
    if (options) {
      if (!options.includes(n))
        throw new Error(
          label + " must be one of " + options.join(", ") + " degrees.",
        );
      values[key] = n;
      continue;
    }
    if (!Number.isFinite(n) || n < min || n > max)
      throw new Error(
        label + " must be between " + min + " and " + max + " mm.",
      );
    values[key] = Math.round(n * 1000) / 1000;
  }
  return values;
}

function fitOptions(kind, input) {
  if (kind !== "stand" && kind !== "capsule")
    throw new Error("Fit samples are available for the stand and capsule.");
  const { min, max } = designs[kind].fields.gap;
  // Use integer micrometres so even a custom three-decimal gap stays exact.
  const current = Math.round(parameters(kind, input).gap * 1000);
  const step = kind === "stand" ? 50 : 100;
  const start =
    current - step < min * 1000
      ? current
      : current + step > max * 1000
        ? current - 2 * step
        : current - step;
  return [0, 1, 2].map((i) => (start + i * step) / 1000);
}

// Screen coordinates, positive Y down. Every directed edge must leave a
// central disk free for the mark. This also keeps scaled terraces nested.
function normalizeOutline(outline) {
  if (!Array.isArray(outline) || outline.length < 6 || outline.length > 32)
    throw new Error("An outline needs 6 to 32 points.");
  const points = [];
  for (const point of outline) {
    if (
      !Array.isArray(point) ||
      point.length !== 2 ||
      ![point[0], point[1]].every(
        (n) => Number.isFinite(n) && n >= 0 && n <= 100,
      )
    )
      throw new Error("Outline points need two coordinates between 0 and 100.");
    points.push([point[0], point[1]]);
  }
  let turn = 0,
    winding;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i],
      [u, v] = points[(i + 1) % points.length];
    const length = Math.hypot(u - x, v - y);
    if (length < 4 - 1e-9)
      throw new Error("Keep outline points at least 4 units apart.");
    const cross = (x - 50) * (v - 50) - (y - 50) * (u - 50);
    winding ??= Math.sign(cross);
    if ((winding * cross) / length < 24 - 1e-9)
      throw new Error(
        "Keep outline points in order around (50, 50) with 24 units of central clearance.",
      );
    const dot = (x - 50) * (u - 50) + (y - 50) * (v - 50);
    turn += Math.atan2(Math.abs(cross), dot);
  }
  // Monotonic polar order alone admits loops that wind more than once.
  if (Math.abs(turn - 2 * Math.PI) > 1e-7)
    throw new Error("The outline must go around the center exactly once.");
  return winding > 0 ? points : points.reverse();
}

module.exports = { designs, pairs, parameters, fitOptions, normalizeOutline };
