// Landmarks are relative to the whole square crop, before traceMark adds
// its six-pixel History border. Keep only the sampled display colors.
const landmarks = {
  pal: {
    body: [0.47, 0.42],
    belly: [0.45, 0.73],
    fins: [0.85, 0.56],
    glasses: [0.32, 0.45],
    hat: [0.41, 0.33],
  },
  arcanist: {
    robe: [0.5, 0.41],
    hat: [0.48, 0.19],
    skin: [0.45, 0.55],
    hair: [0.5, 0.84],
    eyes: [0.404, 0.596],
    gold: [0.49, 0.93],
  },
};
export function validateTones(kind, tones) {
  if (tones == null) return;
  if (
    !Object.hasOwn(landmarks, kind) ||
    typeof tones !== "object" ||
    Array.isArray(tones) ||
    Object.keys(tones).length !== Object.keys(landmarks[kind]).length ||
    Object.entries(tones).some(
      ([key, value]) =>
        !Object.hasOwn(landmarks[kind], key) ||
        typeof value !== "string" ||
        !/^#[a-f0-9]{6}$/i.test(value),
    )
  )
    throw new Error("Review the figure colors and artwork.");
  return { ...tones };
}

export function figureFromCrop(pixels) {
  const at = ([x, y]) =>
    4 * (192 * (6 + Math.floor(y * 180)) + 6 + Math.floor(x * 180));
  const solid = (p) => pixels[at(p) + 3] > 220;
  const tone = (p) => {
    const i = at(p);
    return (
      "#" +
      [...pixels.slice(i, i + 3)]
        .map((c) => c.toString(16).padStart(2, "0"))
        .join("")
    );
  };
  const similar = (a, b) =>
    [0, 1, 2].every(
      (k) => Math.abs(pixels[at(a) + k] - pixels[at(b) + k]) < 28,
    );
  // A match requires the silhouette, paired eyes and recognisable trim.
  // An arbitrary upload or a tightly zoomed crop should stay a standee.
  const matches = {
    pal: {
      clear: [
        [0.12, 0.22],
        [0.72, 0.21],
        [0.51, 0.93],
        [0.08, 0.82],
        [0.9, 0.82],
      ],
      pairs: [
        [
          [0.34, 0.537],
          [0.59, 0.537],
        ],
        [
          [0.32, 0.45],
          [0.57, 0.45],
        ],
        [
          [0.47, 0.42],
          [0.68, 0.42],
        ],
      ],
    },
    arcanist: {
      clear: [
        [0.18, 0.21],
        [0.8, 0.21],
        [0.06, 0.51],
        [0.88, 0.65],
        [0.27, 0.08],
      ],
      pairs: [
        [
          [0.404, 0.596],
          [0.54, 0.596],
        ],
        [
          [0.45, 0.55],
          [0.55, 0.55],
        ],
        [
          [0.29, 0.35],
          [0.67, 0.35],
        ],
      ],
    },
  };
  for (const [kind, { clear, pairs }] of Object.entries(matches)) {
    const points = landmarks[kind];
    if (
      !Object.values(points).every(solid) ||
      clear.some(solid) ||
      !pairs.every(([a, b]) => solid(a) && solid(b) && similar(a, b))
    )
      continue;
    const tones = Object.fromEntries(
      Object.entries(points).map(([k, p]) => [k, tone(p)]),
    );
    if (new Set(Object.values(tones)).size >= 5) return { kind, tones };
  }
  return null;
}

export function figureColors(kind, art) {
  return art.figure?.kind === kind ? art.figure.tones : undefined;
}
