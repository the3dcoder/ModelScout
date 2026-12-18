const test = require("node:test");
const assert = require("node:assert/strict");
const { designs, parameters } = require("../app/studio/designs.cjs");
const { createParts } = require("../app/studio/solids.cjs");
const { phoneFit } = require("../app/studio/phone-fit.mjs");

const phone = Object.freeze({
  mode: "portrait",
  Width: "76",
  Height: "155",
  Thickness: "11",
});
const values = Object.freeze(
  parameters("stand", { angle: 20, gap: 0.34, relief: 1.8 }),
);
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 0.0001, actual + " vs " + expected);

test("phone fit changes only the three editable measurements for the active orientation", () => {
  assert.equal(phoneFit({ ...phone, mode: "off" }, values), null);
  const portrait = phoneFit(phone, values);
  assert.deepEqual(portrait.values, {
    ...values,
    width: 92,
    slot: 12,
    back: 52,
  });
  assert.equal(portrait.shelf, 76);
  assert.equal(portrait.notch, 21);
  assert.equal(portrait.contact, 27.5);
  assert.equal(portrait.overhang, 0);
  assert.equal(portrait.projection.edge, "rear");
  close(portrait.projection.margin, 39.5883);

  const landscape = phoneFit({ ...phone, mode: "landscape" }, values);
  assert.deepEqual(landscape.values, {
    ...values,
    width: 135,
    slot: 12,
    back: 34,
  });
  assert.equal(landscape.shelf, 119);
  assert.equal(landscape.contact, 49);
  assert.equal(landscape.overhang, 18);
  close(landscape.projection.margin, 53.0981);
});

test("requested spare space rounds upward to a half millimetre without substituting an impossible slot", () => {
  for (const [thickness, spare, slot] of [
    [7, 1, 8],
    [3, 5, 8],
    ["10.9", "0.6", 11.5],
    [11.01, 0.5, 12],
    [22, 1, 23],
    [22.9, 0.1, 23],
  ]) {
    const fit = phoneFit({ ...phone, Thickness: thickness }, values, spare);
    assert.equal(fit.values.slot, slot);
    assert.deepEqual(parameters("stand", fit.values), fit.values);
  }
  for (const thickness of [3, 6.999, 22.001, 30]) {
    const fit = phoneFit({ ...phone, Thickness: thickness }, values);
    assert.match(fit.error, thickness < 7 ? /8 mm minimum/ : /23 mm maximum/);
    assert.equal(fit.values, undefined);
  }
});

test("invalid guide and spare-space edits never produce an applicable recommendation", () => {
  for (const patch of [
    { mode: "tilted" },
    { Width: "44.99" },
    { Width: 121 },
    { Width: "" },
    { Height: "89.99" },
    { Height: 226 },
    { Height: [155] },
    { Thickness: null },
    { Thickness: 2.99 },
    { Thickness: 31 },
    { Thickness: Infinity },
  ])
    assert.match(phoneFit({ ...phone, ...patch }, values).error, /45–120 mm/);
  for (const spare of ["", null, {}, -1, 0, NaN, Infinity])
    assert.match(phoneFit(phone, values, spare).error, /spare space/);
  assert.match(phoneFit(phone, { ...values, angle: 25 }).error, /tilt row/);
});

test("the fit guide reports actual support, overhang and the nearest depth edge even beyond the base", () => {
  const low = phoneFit(
    { mode: "portrait", Width: 45, Height: 90, Thickness: 22 },
    { ...values, angle: 0 },
  );
  assert.equal(low.values.width, 86);
  assert.equal(low.values.back, 34);
  assert.equal(low.shelf, 70);
  assert.equal(low.contact, 12);
  assert.equal(low.overhang, 0);
  assert.deepEqual(low.projection, {
    baseDepth: 140,
    rowFromFront: 37,
    edge: "front",
    margin: 23,
  });
  const large = { mode: "portrait", Width: 120, Height: 225, Thickness: 7 };
  const high = phoneFit(large, { ...values, angle: 30 });
  assert.equal(high.values.width, 135);
  assert.equal(high.values.back, 68);
  assert.equal(high.overhang, 0.5);
  assert.equal(high.projection.rowFromFront, 91);
  assert.equal(high.projection.edge, "rear");
  close(high.projection.margin, -14.6208);
  const rotated = phoneFit({ ...large, mode: "landscape" }, values);
  assert.equal(rotated.values.back, 40);
  assert.equal(rotated.overhang, 53);
});

test("both phone orientations agree with the built shelf and cradle transform at every indexed tilt", async () => {
  const kernel = await (await import("manifold-3d/manifold.js")).default();
  kernel.setup();
  const art = new Uint8Array(192 * 192);
  for (let y = 31; y < 165; y++) art.fill(255, y * 192 + 65, y * 192 + 131);
  for (const angle of designs.stand.fields.angle.options) {
    for (const mode of ["portrait", "landscape"]) {
      const fit = phoneFit({ ...phone, mode }, { ...values, angle });
      const {
        parts: [base, cradle],
      } = createParts(kernel, "stand", fit.values, art);
      const [left, right] = cradle.shape
        .slice(6 + fit.values.slot / 2)
        .decompose()
        .map((section) => section.bounds())
        .sort((a, b) => a.min[0] - b.min[0]);
      close(right.max[0] - left.min[0], fit.shelf);
      close(right.min[0] - left.max[0], fit.notch);
      close(cradle.shape.boundingBox().max[1] - left.max[1], fit.values.back);

      const bounds = base.shape.boundingBox();
      close(bounds.max[1] - bounds.min[1], fit.projection.baseDepth);
      const radians = (cradle.rotation * Math.PI) / 180;
      const height =
        mode === "portrait" ? Number(phone.Height) : Number(phone.Width);
      const y =
        cradle.offset[1] +
        (left.max[1] + height / 2) * Math.cos(radians) -
        (6 + phone.Thickness / 2) * Math.sin(radians);
      close(
        Math.min(y - bounds.min[1], bounds.max[1] - y),
        fit.projection.margin,
      );
    }
  }
});
