// Keep the renderer and the local planner on the same millimetre precision as
// parameters(). A field can be temporarily empty while the owner is typing.
const mm = (n) => Math.round(n * 1000) / 1000;
const measured = (...values) =>
  values.every(
    (n) =>
      Number.isFinite(n) &&
      mm(n) > 0 &&
      Number.isSafeInteger(Math.round(n * 1000)),
  );

export function traySpan(v) {
  if (!measured(v?.width, v?.depth, v?.wall)) return 0;
  return Math.max(0, mm(Math.min(v.width, v.depth) - 2 * v.wall));
}

function tokenNote(diameter, all) {
  if (!measured(diameter)) return "";
  const trays = Array.isArray(all)
    ? all.filter((item) => item?.kind === "tray")
    : [];
  if (!trays.length)
    return `The medallion is ${mm(diameter)} mm across. Check the inside span of your tray and leave finger room.`;
  const inside = trays.reduce(
    (span, tray) => Math.min(span, traySpan(tray.values)),
    Infinity,
  );
  if (!inside) return "";
  const gap = mm(inside - diameter);
  const tray = trays.length > 1 ? "The narrowest tray" : "The tray";
  return (
    `${tray} has ${inside} mm of clear span. The medallion is ${mm(diameter)} mm across. ` +
    (gap < 0
      ? `It exceeds that span by ${-gap} mm. Try enlarging the tray or shrinking the coin.`
      : `That leaves ${gap / 2} mm per side when centered. ` +
        (gap < 6 ? "Allow more finger room. " : "") +
        "Check the raised floor mark for rocking.")
  );
}

export function fitNote(kind, v, all = []) {
  if (!v || typeof v !== "object") return "";
  switch (kind) {
    case "arcanist":
      if (!measured(v.height, v.brim, v.sweep)) return "";
      return `At ${v.height} mm tall, check supports under the ${v.brim} mm brim overhang and axe. Preview fine edges at the chosen layer height.`;
    case "pal":
      if (!measured(v.height, v.finReach, v.band)) return "";
      return `The fins extend ${v.finReach} mm on each side. Inspect supports beneath the fins, tail and ${v.band} mm band. Check that both spectacle rims slice clearly.`;
    case "counter":
      if (!measured(v.diameter, v.gap)) return "";
      return `Test the ${v.gap} mm radial clearance at both posts and stops. The ${v.diameter} mm dials must lift 3 mm and seat at each number.`;
    case "wraps":
      if (!measured(v.wrapWidth, v.rollDiameter, v.slot, v.gap)) return "";
      return `Allow room for a ${v.wrapWidth} mm cloth and a ${v.rollDiameter} mm roll. Check the ${v.slot} mm slot against the folded end and test the ${v.gap} mm radial gap.`;
    case "screwcache":
    case "rockcache":
    case "stumpcache":
      if (!measured(v.bore, v.depth, v.gap)) return "";
      return `Clear chamber Ø${v.bore} × ${v.depth} mm (about ${Math.round((Math.PI * v.bore ** 2 * v.depth) / 4000)} mL). Test the ${v.gap} mm radial gap before printing. Leave room for a separate watertight sleeve.`;
    case "token":
      return tokenNote(v.diameter, all);
    case "figurine":
      if (!measured(v.height, v.depth, v.thickness)) return "";
      return `The base depth is ${Math.round((100 * v.depth) / v.height)}% of the silhouette height. Check balance with the actual cutout. Inspect the ${mm(v.thickness)} mm backing, narrow joins and overhangs in the slicer.`;
    case "stand":
      if (
        !measured(v.width, v.slot) ||
        v.width <= 12 ||
        ![0, 10, 20, 30].includes(v.angle)
      )
        return "";
      return `The back is ${mm(v.width - 12)} mm wide. Test the ${mm(v.slot)} mm slot and ${v.angle}° position with the case, lens and charging lead. Check stability before filming.`;
    case "fieldkit":
      if (
        !measured(
          v.allowance,
          v.logLength,
          v.pencilLength,
          v.logDiameter,
          v.pencilDiameter,
          v.gap,
        )
      )
        return "";
      return `With ${mm(v.allowance)} mm per side, the wells are ${mm(v.logLength + 2 * v.allowance)} and ${mm(v.pencilLength + 2 * v.allowance)} mm long, ${mm(v.logDiameter + 2 * v.allowance)} and ${mm(v.pencilDiameter + 2 * v.allowance)} mm across. Test the ${mm(v.gap)} mm lid gap per side. Secure the lid and keep contents dry separately.`;
    case "capsule":
      if (!measured(v.bore, v.gap, v.depth, v.relief) || v.depth <= v.relief)
        return "";
      return `The opening is ${mm(v.bore)} mm across. Allow ${mm(v.depth - v.relief)} mm of depth under the raised lid mark. Test the ${mm(v.gap)} mm radial clearance. The slip cap has no seal or latch.`;
    case "tray":
      if (!traySpan(v)) return "";
      return `The straight sides leave ${mm(v.width - 2 * v.wall)} × ${mm(v.depth - 2 * v.wall)} mm inside. Check the rounded corners and raised floor mark.`;
    case "dock":
      if (!measured(v.puck, v.gap)) return "";
      return `The recess spans ${mm(v.puck + 2 * v.gap)} mm. Measure the charger and check the cable bend first.`;
    case "spool":
      if (!measured(v.slot, v.depth)) return "";
      return `Check the ${mm(v.slot)} mm slot over the flange and inspect bridging across the ${mm(v.depth)} mm grip.`;
    case "caddy":
      if (!measured(v.bore)) return "";
      return `Each bore is ${mm(v.bore)} mm. Check pen clips and test balance with both wells loaded.`;
    default:
      return "";
  }
}
