// The same reviewed trace drives the outline and the raised foreground.
// A single print joins islands (e.g. a floating item) with a solid backing.
function gameSolid(tools, p, mark, details) {
  const { C, round, from, union, accent } = tools;
  const { min, max } = mark.bounds();
  const aspect = (max[0] - min[0]) / (max[1] - min[1]);
  const height = p.height;
  if (145 / aspect < 35 - 1e-5)
    throw new Error("Crop to one upright subject before building a standee.");
  if (height * aspect > 145 + 1e-5)
    throw new Error(
      "This silhouette would exceed 145 mm across. Choose a standee height up to " +
        Math.floor(145000 / aspect) / 1000 +
        " mm or crop to a narrower subject.",
    );
  const width = height * aspect;
  const scale = (shape) =>
    shape
      .translate(-(min[0] + max[0]) / 2, -min[1])
      .scale(height / (max[1] - min[1]))
      .simplify(0.12);
  const foreground = scale(mark);
  if (foreground.area() < 2)
    throw new Error("Choose a clearer character silhouette.");
  let rim = foreground.offset(1.55, "Round", 2, 32).simplify(0.12);
  if (rim.decompose().length !== 1) rim = rim.hull();
  // The lower edge intersects the full-width spine even on a single pointed
  // foot. Both the spine and the raised face overlap the supporting solid.
  const breadth = Math.max(32, width + 14);
  const bottom = round(breadth, p.depth, 7);
  const upper = bottom.offset(-1.6);
  const plinth = union(
    from(bottom, 3.2),
    accent(from(bottom.offset(-0.55), 1.15, 2.95)),
    from(upper, 2.2, 3.8),
    from(round(breadth - 7, p.thickness + 5, 2.5), 2.5, 5.75),
  );
  // Preserve the requested total relief. Keep the second level entirely on
  // the face and overlap it with the lower tier to avoid loose islands.
  const ink = details && scale(details).intersect(foreground.offset(-0.25));
  const layered = ink && ink.area() > 1;
  const face = layered ? p.relief / 2 : p.relief;
  const cutout = union(
    from(rim, p.thickness),
    accent(from(foreground, face + 0.35, p.thickness - 0.35)),
    ...(layered ? [from(ink, face + 0.2, p.thickness + face - 0.2)] : []),
  )
    .rotate([90, 0, 0])
    .translate(0, p.thickness / 2, 8.6);
  return union(plinth, cutout);
}

module.exports = { gameSolid };
