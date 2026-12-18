// Screen coordinates, positive Y down. Every directed edge must leave a
// central disk free for the mark. This also keeps scaled terraces nested.
export function normalizeOutline(outline) {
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

export const shield = [
  [15, 5],
  [37, 9],
  [50, 2],
  [63, 9],
  [85, 5],
  [100, 24],
  [94, 60],
  [77, 83],
  [50, 99],
  [23, 83],
  [6, 60],
  [0, 24],
];
