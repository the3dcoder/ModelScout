const { normalizeOutline } = require("./outline.mjs");
const { gymDesigns } = require("./gym-designs.cjs");
const { cacheDesigns } = require("./cache-designs.cjs");
const { palDesigns } = require("./pal-figure.cjs");
const { arcanistDesigns } = require("./arcanist.cjs");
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
  ...palDesigns,
  ...arcanistDesigns,
  ...gymDesigns,
  ...cacheDesigns,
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
  fieldkit: {
    title: "Field log and pencil kit",
    goal: "Functional",
    note: "Measure the rolled log and pencil including their ends. The allowance adds room on each side of both items. The separate slip lid overlaps the tray by 7 mm. Test the lid clearance before printing. Keep contents dry separately and secure the lid for transport.",
    fields: {
      logLength: field("Rolled log length", 35, 165, 90),
      logDiameter: field("Rolled log diameter", 12, 40, 22),
      pencilLength: field("Pencil length", 50, 190, 95),
      pencilDiameter: field("Pencil diameter", 6, 14, 8, 0.5),
      allowance: field("Contents allowance per side", 0.3, 2, 0.8, 0.1),
      wall,
      gap: field("Lid clearance per side", 0.15, 0.8, 0.35, 0.05),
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
  figurine: {
    title: "Character standee",
    goal: "Promotional",
    note: "An upright silhouette on a plinth. Choose a clear character outline and check thin features, support needs and balance in your slicer.",
    fields: {
      height: field("Silhouette height", 35, 110, 65),
      thickness: field("Silhouette thickness", 2, 6, 3, 0.5),
      depth: field("Plinth depth", 24, 55, 34),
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

const fits = {
  stand: "per side",
  fieldkit: "per side",
  capsule: "radial",
  ...Object.fromEntries(
    Object.keys(cacheDesigns).map((key) => [key, "radial"]),
  ),
};
function fitOptions(kind, input) {
  if (!Object.hasOwn(fits, kind))
    throw new Error(
      "Fit samples are available for the threaded caches, field kit, stand and capsule.",
    );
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

module.exports = {
  designs,
  pairs,
  parameters,
  fits,
  fitOptions,
  normalizeOutline,
};
