const test = require("node:test");
const assert = require("node:assert/strict");
const { pixelDetail } = require("../app/studio/pixel-detail.mjs");

const at = (x, y) => 192 * y + x;
const dark = [20, 30, 40, 255];
const light = [248, 230, 184, 255];
function sprite(color = dark) {
  const rgba = new Uint8ClampedArray(192 * 192 * 4);
  const mask = new Uint8Array(192 * 192);
  function paint(x, y, w, h, pixel) {
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++) rgba.set(pixel, at(col, row) * 4);
  }
  paint(16, 16, 160, 160, color);
  for (let y = 16; y < 176; y++) mask.fill(255, at(16, y), at(176, y));
  return { rgba, mask, paint };
}

test("Detail stays aligned to the reviewed silhouette, including transparent and masked cutouts", () => {
  const { rgba, mask, paint } = sprite();
  paint(0, 22, 125, 66, light);
  paint(55, 43, 10, 14, dark);
  paint(88, 43, 10, 14, dark);
  paint(40, 32, 5, 5, [245, 225, 191, 0]);
  mask[at(73, 60)] = 0;
  const before = [rgba.slice(), mask.slice()];
  const result = pixelDetail(rgba, mask);
  assert.ok(result instanceof Uint8Array);
  assert.equal(result.length, 192 * 192);
  assert.ok(result.every((v, i) => v === 0 || (v === 255 && mask[i] === 255)));
  assert.equal(result[at(17, 30)], 0);
  assert.equal(result[at(18, 30)], 255);
  assert.equal(result[at(41, 35)], 0);
  assert.equal(result[at(73, 60)], 0);
  assert.equal(result[at(58, 50)], 0);
  assert.equal(result[at(90, 50)], 0);
  assert.equal(result[at(101, 58)], 255);
  assert.equal(result[at(125, 58)], 0);
  assert.deepEqual(pixelDetail(rgba, mask), result);
  assert.deepEqual([rgba, mask], before);
});

test("Small dark eyes on a light face survive while isolated flecks and hairlines disappear", () => {
  const { rgba, mask, paint } = sprite(light);
  paint(46, 60, 5, 6, dark);
  paint(105, 60, 5, 6, dark);
  paint(80, 123, 3, 3, dark);
  paint(80, 105, 42, 1, dark);
  paint(32, 50, 1, 1, dark);
  const result = pixelDetail(rgba, mask);
  assert.equal(result[at(48, 61)], 255);
  assert.equal(result[at(108, 61)], 255);
  assert.equal(result.filter(Boolean).length, 60);
});

test("Costume patches can differ in hue at the same luminance", () => {
  const { rgba, mask, paint } = sprite([255, 0, 0, 255]);
  paint(64, 108, 64, 32, [0, 75, 0, 255]);
  paint(74, 120, 1, 1, [255, 0, 0, 255]);
  const result = pixelDetail(rgba, mask);
  assert.equal(result[at(74, 120)], 255);
  assert.equal(result.filter(Boolean).length, 64 * 32);
});

test("Empty, monochrome, low-contrast and undersized artwork leave the standee single-level", () => {
  const { rgba, mask, paint } = sprite();
  assert.equal(pixelDetail(rgba, mask), null);
  assert.equal(pixelDetail(rgba, new Uint8Array(mask.length)), null);
  assert.equal(pixelDetail(null, mask), null);
  assert.equal(pixelDetail(rgba.subarray(1), mask), null);
  assert.equal(pixelDetail(rgba, mask.subarray(1)), null);
  paint(65, 65, 42, 55, [30, 40, 52, 255]);
  assert.equal(pixelDetail(rgba, mask), null);
  paint(70, 70, 2, 2, light);
  assert.equal(pixelDetail(rgba, mask), null);
});

test("High-frequency noise, excessive perimeter and too many islands fall back safely", () => {
  const { rgba, mask, paint } = sprite();
  for (let y = 22; y < 160; y += 16) paint(20, y, 152, 5, light);
  assert.equal(pixelDetail(rgba, mask), null);
  paint(16, 16, 160, 160, dark);
  for (let x = 22; x < 160; x += 16)
    for (let y = 22; y < 160; y += 20) paint(x, y, 5, 5, light);
  assert.equal(pixelDetail(rgba, mask), null);
  let seed = 3129;
  for (let i = 0; i < mask.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    rgba.set(seed < 2 ** 31 ? dark : light, i * 4);
  }
  assert.equal(pixelDetail(rgba, mask), null);
});
