// The gallery, standalone projects and the local planner share one source of
// dimensions. Middle sizes come from the CAD family itself.
export const catalog = {
  pal: {
    group: "Game figures",
    domain: "watches",
    color: "#264f70",
    parts: 1,
    caption: "Cache Pal",
    summary:
      "Round spectacles, a Starlight Band and a forked tail above a bank of clouds.",
    small: { height: 60, finReach: 10, band: 25 },
    large: { height: 110, finReach: 18, band: 36 },
  },
  arcanist: {
    group: "Game figures",
    domain: "watches",
    color: "#283952",
    parts: 1,
    caption: "Guidlands",
    summary:
      "A windswept hat, Sunsteel gear and Daydream Prism on a ring of gilded runes.",
    small: { height: 68, brim: 6, sweep: 8 },
    large: { height: 128, brim: 11, sweep: 16 },
  },
  counter: {
    group: "Training",
    domain: "fitness",
    color: "#185568",
    parts: 3,
    caption: "Sets & rounds",
    summary:
      "Lift and turn the twin dials to track two exercises or count from 00 to 99.",
    small: { diameter: 54, thickness: 5 },
    large: { diameter: 74, thickness: 8 },
  },
  wraps: {
    group: "Training",
    domain: "fitness",
    color: "#a23f2a",
    parts: 2,
    caption: "Hand wraps",
    summary:
      "Wind a dry cloth wrap on the rotating fork, then slide the roll off the top.",
    small: { wrapWidth: 38, rollDiameter: 52 },
    large: { wrapWidth: 75, rollDiameter: 90 },
  },
  screwcache: {
    group: "Field caches",
    domain: "trails",
    color: "#285b51",
    parts: 2,
    caption: "Trail essentials",
    summary:
      "A fluted screw cap, smooth label band and a hidden emblem inside the lid.",
    small: { bore: 18, depth: 32 },
    large: { bore: 65, depth: 94 },
  },
  rockcache: {
    group: "Field caches",
    domain: "trails",
    color: "#68695f",
    parts: 2,
    caption: "Disguised cache",
    summary:
      "A fieldstone with an inset plug underneath. Turn it over and open the slot with a coin.",
    small: { bore: 22, depth: 14 },
    large: { bore: 58, depth: 35 },
  },
  stumpcache: {
    group: "Field caches",
    domain: "trails",
    color: "#84502d",
    parts: 2,
    caption: "Disguised cache",
    summary:
      "A hollow trunk with a broken branch. The growth rings hide a threaded lid.",
    small: { bore: 24, depth: 32 },
    large: { bore: 60, depth: 80 },
  },
};
export const sizes = ["small", "standard", "large"];
export function catalogModel(designs, kind, size = "standard") {
  if (
    typeof kind !== "string" ||
    !Object.hasOwn(catalog, kind) ||
    !sizes.includes(size)
  )
    throw new Error("Choose a catalog design and size.");
  const entry = catalog[kind],
    spec = designs[kind];
  return {
    kind,
    title: spec.title,
    color: entry.color,
    motif: "classic",
    values: {
      ...Object.fromEntries(
        Object.entries(spec.fields).map(([k, f]) => [k, f.value]),
      ),
      ...entry[size],
    },
    reason: entry.summary,
    critique: spec.note,
    sculpt:
      entry.summary +
      " Create a freestanding object with a clear silhouette. No lettering.",
  };
}
