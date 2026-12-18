import { pixelDetail } from "../../app/studio/pixel-detail.mjs";
import { figureFromCrop } from "../../app/studio/figure-colors.mjs";
const size = 192;
function canvas() {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
}
export async function traceMark({
  candidate,
  title,
  threshold,
  inverted,
  mark,
}) {
  const original = canvas(),
    ctx = original.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#132c44";
  if (mark) {
    ctx.beginPath();
    for (const poly of mark) {
      poly.forEach(([x, y], i) =>
        ctx[i ? "lineTo" : "moveTo"](6 + 1.8 * x, 6 + 1.8 * y),
      );
      ctx.closePath();
    }
    ctx.fill("evenodd");
  } else if (candidate) {
    const img = new Image();
    img.src = candidate.url;
    try {
      await img.decode();
    } catch {
      throw new Error(
        "This image cannot be decoded. Select another mark or initials.",
      );
    }
    // Saved sources already include the original six-pixel margin.
    const factor =
      (candidate.snapshot ? size : 180) /
      Math.max(img.naturalWidth, img.naturalHeight);
    const w = img.naturalWidth * factor,
      h = img.naturalHeight * factor;
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  } else {
    const words = title.match(/[\p{L}\p{N}]+/gu) || ["MS"];
    const initials = (
      words.length === 1
        ? words[0].slice(0, 2)
        : words
            .slice(0, 2)
            .map((s) => s[0])
            .join("")
    ).toUpperCase();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 120px Segoe UI, sans-serif";
    ctx.fillText(initials, 96, 91, 173);
  }
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const mask = new Uint8Array(size * size),
    tile = canvas(),
    dst = tile.getContext("2d");
  const out = dst.createImageData(size, size);
  const rgb = (i) => [pixels[i], pixels[i + 1], pixels[i + 2]];
  const samples = [];
  let alpha = 0,
    opaque = 0;
  for (let y = 6; y < 186; y++)
    for (let x = 6; x < 186; x++) {
      const i = 4 * (y * size + x);
      if (pixels[i + 3] < 64) alpha++;
      else {
        opaque++;
        if (x < 10 || y < 10 || x >= 182 || y >= 182) samples.push(rgb(i));
      }
    }
  // Some logos have the editor's checkerboard baked into the image. The
  // transparent letterbox around a wide logo is not its silhouette.
  const checker =
    candidate &&
    !candidate.gameArt &&
    !candidate.alphaOnly &&
    checkerBackground(pixels);
  const useAlpha =
    !candidate || candidate.alphaOnly || (!checker && alpha > opaque * 0.5);
  const median = (arr) =>
    arr.sort((a, b) => a - b)[Math.floor(arr.length / 2)] || 0;
  const bg = checker || [0, 1, 2].map((k) => median(samples.map((p) => p[k])));
  let filled = 0;
  let left = size,
    right = 0,
    top = size,
    bottom = 0;
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4;
    const distance = Math.max(...rgb(j).map((c, k) => Math.abs(c - bg[k])));
    const solid = useAlpha
      ? pixels[j + 3] >= threshold
      : pixels[j + 3] >= 64 && distance >= threshold;
    const x = i % size,
      y = Math.floor(i / size);
    if ((inverted ? !solid : solid) && x >= 6 && x < 186 && y >= 6 && y < 186) {
      mask[i] = 255;
      filled++;
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      out.data.set([24, 48, 62, 255], j);
    }
  }
  dst.putImageData(out, 0, 0);
  return {
    mask,
    maxHeight: filled
      ? Math.floor((145000 * (bottom - top + 1)) / (right - left + 1)) / 1000
      : 0,
    detail: candidate?.gameArt && !inverted ? pixelDetail(pixels, mask) : null,
    figure: candidate?.gameArt && !inverted ? figureFromCrop(pixels) : null,
    source: original.toDataURL("image/png"),
    outline: tile.toDataURL("image/png"),
    error:
      filled < 35 || filled >= 31800
        ? "Little detail found. Adjust the threshold or choose initials."
        : "",
  };
}

export function checkerBackground(pixels) {
  let left = size,
    top = size,
    right = -1,
    bottom = -1,
    count = 0;
  for (let i = 0; i < size * size; i++) {
    if (pixels[4 * i + 3] < 240) continue;
    const x = i % size,
      y = Math.floor(i / size);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    count++;
  }
  if (
    right - left < 40 ||
    bottom - top < 20 ||
    count < 0.97 * (right - left + 1) * (bottom - top + 1)
  )
    return null;
  // Require repeated alternating light and grey runs on opposite edges.
  const edges = [top + 1, bottom - 1].map((y) => {
    let grey = 0,
      white = 0,
      runs = 0,
      last;
    for (let x = left; x <= right; x++) {
      const i = 4 * (y * size + x),
        r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      if (
        Math.max(r, g, b) - Math.min(r, g, b) > 9 ||
        r < 154 ||
        (r > 201 && r < 236)
      )
        continue;
      const light = r >= 236;
      if (light) white++;
      else grey++;
      if (light !== last) runs++;
      last = light;
    }
    return Math.min(white, grey) > 0.16 * (right - left + 1) && runs >= 7;
  });
  return edges.every(Boolean) ? [210, 210, 210] : null;
}
