const size = 192;
const area = size * size;
const neighbors = [-1, 1, -size, size];

// A 3 × 3 square preserves the flat edges of enlarged pixel art.
function morph(input, grow) {
  const out = new Uint8Array(area);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      let value = grow ? 0 : 255;
      for (let j = i - size; j <= i + size; j += size) {
        if (grow) value |= input[j - 1] | input[j] | input[j + 1];
        else value &= input[j - 1] & input[j] & input[j + 1];
      }
      out[i] = value;
    }
  }
  return out;
}

// Otsu's split maximizes the variance between the two groups. Prefer luminance
// and fall back to the strongest color channel for equally bright costumes.
function split(rgba, interior, count, channel) {
  const histogram = new Uint32Array(256);
  const values = new Uint8Array(area);
  let sum = 0;
  for (let i = 0; i < area; i++) {
    if (!interior[i]) continue;
    const j = 4 * i;
    const v =
      channel < 0
        ? (54 * rgba[j] + 183 * rgba[j + 1] + 19 * rgba[j + 2] + 128) >> 8
        : rgba[j + channel];
    values[i] = v;
    histogram[v]++;
    sum += v;
  }
  let below = 0,
    total = 0,
    best = null;
  for (let threshold = 0; threshold < 255; threshold++) {
    below += histogram[threshold];
    total += threshold * histogram[threshold];
    const above = count - below;
    if (!below || !above) continue;
    const contrast = (sum - total) / above - total / below;
    const score = below * above * contrast ** 2;
    if (contrast >= 36 && score > (best?.score ?? 0))
      best = { values, threshold, light: above <= below, score };
  }
  return best;
}

// Limit the number of separate islands and their combined perimeter before
// passing a second set of edges to the solid modeller.
function removeSpecks(detail) {
  const queue = new Uint16Array(area);
  const seen = new Uint8Array(area);
  let islands = 0,
    perimeter = 0;
  for (let i = 0; i < area; i++) {
    if (!detail[i] || seen[i]) continue;
    let end = 1;
    queue[0] = i;
    seen[i] = 1;
    for (let k = 0; k < end; k++) {
      for (const step of neighbors) {
        const j = queue[k] + step;
        if (!detail[j]) perimeter++;
        else if (!seen[j]) {
          seen[j] = 1;
          queue[end++] = j;
        }
      }
    }
    if (end < 12) {
      for (let k = 0; k < end; k++) detail[queue[k]] = 0;
    } else if (++islands > 40) return null;
    if (perimeter > 2400) return null;
  }
  return islands ? detail : null;
}

export function pixelDetail(rgba, mask) {
  if (
    !(rgba instanceof Uint8ClampedArray) ||
    rgba.length !== area * 4 ||
    !(mask instanceof Uint8Array) ||
    mask.length !== area
  )
    return null;
  const solid = new Uint8Array(area);
  for (let i = 0; i < area; i++)
    if (mask[i] === 255 && rgba[i * 4 + 3] >= 128) solid[i] = 255;
  // Preserve a two-pixel shoulder around the silhouette and all cutouts.
  const interior = morph(morph(solid, false), false);
  const count = interior.reduce((n, v) => n + (v === 255), 0);
  if (count < 64) return null;
  let groups = split(rgba, interior, count, -1);
  if (!groups) {
    for (let channel = 0; channel < 3; channel++) {
      const choice = split(rgba, interior, count, channel);
      if (choice && choice.score > (groups?.score ?? 0)) groups = choice;
    }
  }
  if (!groups) return null;
  const selected = new Uint8Array(area);
  let changes = 0;
  for (let i = 0; i < area; i++) {
    if (!interior[i]) continue;
    const light = groups.values[i] > groups.threshold;
    if (light === groups.light) selected[i] = 255;
    if (interior[i - 1] && selected[i - 1] !== selected[i]) changes++;
    if (interior[i - size] && selected[i - size] !== selected[i]) changes++;
  }
  if (changes > count / 4 || changes > 3200) return null;
  // Open to discard thin flecks, then close tiny gaps and pinholes.
  const opened = morph(morph(selected, false), true);
  const detail = morph(morph(opened, true), false);
  for (let i = 0; i < area; i++) detail[i] &= interior[i];
  return removeSpecks(detail);
}
