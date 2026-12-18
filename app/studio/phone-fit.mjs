export const phoneMeasurements = [
  ["Width", 45, 120],
  ["Height", 90, 225],
  ["Thickness", 3, 30],
];

function millimetres(value) {
  if (typeof value === "number") return value;
  return typeof value === "string" &&
    value.length <= 16 &&
    /^(?:\d+|\d*\.\d+)$/.test(value)
    ? Number(value)
    : NaN;
}

// Match the assembled phone-cradle transform in solids.cjs and the rectangle
// in Stage.addPhone. In the upright cradle the seat is 26 mm above the row
// and the face supporting the phone is 3 mm in front of the row center.
function projection(angle, height, thickness) {
  const rad = (angle * Math.PI) / 180;
  const row = -33 + 1.8 * angle;
  const y =
    row +
    (26 + height / 2) * Math.sin(rad) -
    (3 + thickness / 2) * Math.cos(rad);
  return {
    baseDepth: 140,
    rowFromFront: 70 + row,
    edge: y < 0 ? "front" : "rear",
    margin: 70 - Math.abs(y),
  };
}

// Proposal only. The caller can apply these three measurements to its draft.
export function phoneFit(guide, values, spare = 1) {
  if (guide.mode === "off") return null;
  const [w, h, thickness] = phoneMeasurements.map(([key]) =>
    millimetres(guide[key]),
  );
  if (
    !["portrait", "landscape"].includes(guide.mode) ||
    ![w, h, thickness].every(
      (n, i) => n >= phoneMeasurements[i][1] && n <= phoneMeasurements[i][2],
    )
  )
    return { error: "Use 45–120 mm wide, 90–225 mm tall and 3–30 mm thick." };
  if (![0, 10, 20, 30].includes(values.angle))
    return { error: "Choose a marked tilt row." };
  const extra = millimetres(spare);
  if (!Number.isFinite(extra) || extra < 0.1)
    return { error: "Enter at least 0.1 mm of spare space." };
  const target = thickness + extra;
  if (target < 8 || target > 23)
    return {
      error:
        target < 8
          ? "The case and spare space total less than the 8 mm minimum slot. Check both measurements."
          : "The case and spare space exceed the 23 mm maximum slot. Check both measurements.",
    };

  const [across, upright] = guide.mode === "landscape" ? [h, w] : [w, h];
  // Aim for full-width shelf contact and a back about one-third as tall as
  // the oriented phone. The case slot rounds upward in half-millimetre steps.
  const width = Math.min(135, Math.max(86, Math.ceil(across + 16)));
  const back = Math.min(68, Math.max(34, Math.ceil(upright / 3)));
  const slot = Math.ceil(target * 2) / 2;
  const shelf = width - 16;
  const notch = 21;
  return {
    values: { ...values, width, back, slot },
    shelf,
    notch,
    contact: (Math.min(across, shelf) - notch) / 2,
    overhang: Math.max(0, (across - shelf) / 2),
    projection: projection(values.angle, upright, thickness),
  };
}
