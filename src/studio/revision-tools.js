import { traceMark } from "./artwork";
import { figureColors } from "../../app/studio/figure-colors.mjs";

export function designFields({
  kind,
  title,
  color,
  values,
  motif,
  reason,
  critique,
  sculpt,
  outline,
  mark,
}) {
  return {
    kind,
    title,
    color,
    values,
    motif,
    reason,
    critique,
    sculpt,
    outline,
    mark,
  };
}
export function savedArtwork(record) {
  return {
    id: record.id,
    path: "Revision artwork",
    url: record.art.png,
    snapshot: true,
    alphaOnly: !["image", "game"].includes(record.art.mode),
    gameArt: record.art.mode === "game",
    mode: record.art.mode,
  };
}
export async function rebuild(project, record, keep, signal, compare = false) {
  const candidate = savedArtwork(record);
  const { threshold, inverted } = record.art;
  const art = await traceMark({ candidate, threshold, inverted });
  signal.throwIfAborted();
  if (art.error) throw new Error(art.error);
  const { kind, title, color, values, motif, outline } = record.concept;
  const model = await window.scout.studioBuild({
    id: project.id,
    kind,
    title,
    color,
    values,
    motif,
    outline,
    art: art.mask,
    tones: figureColors(kind, art),
    detail: kind === "figurine" ? art.detail : null,
    label: candidate.path,
    keep,
    compare,
    revisionId: record.id,
  });
  signal.throwIfAborted();
  return { model, art, candidate };
}
export function changes([a, b], designs) {
  const left = a.concept,
    right = b.concept;
  const rows = [];
  const add = (label, x, y, unit = "") => {
    if (x === y) return;
    const show = (v) => (v == null ? "—" : String(v) + unit);
    rows.push([label, show(x), show(y)]);
  };
  const spec = designs[left.kind],
    other = designs[right.kind];
  add("Model family", spec.title, other.title);
  const keys = new Set([
    ...Object.keys(left.values),
    ...Object.keys(right.values),
  ]);
  for (const key of keys) {
    const label = spec.fields[key]?.label,
      second = other.fields[key]?.label;
    const unit = key === "angle" ? "°" : " mm";
    if (label && second && label !== second) {
      add(label, left.values[key], undefined, unit);
      add(second, undefined, right.values[key], unit);
    } else add(label || second, left.values[key], right.values[key], unit);
  }
  add("Base color", left.color, right.color);
  add("Edge detail", left.motif, right.motif);
  if (JSON.stringify(left.outline) !== JSON.stringify(right.outline)) {
    const summary = (c, i) =>
      c.outline ? c.outline.length + " points · " + i : "Standard";
    add("Silhouette", summary(left, "A"), summary(right, "B"));
  }
  if (a.art.png !== b.art.png)
    add("Artwork", a.art.mode + " · A", b.art.mode + " · B");
  add("Contrast", a.art.threshold, b.art.threshold);
  add("Inverted", a.art.inverted ? "Yes" : "No", b.art.inverted ? "Yes" : "No");
  add("Phone guide", a.phone?.mode, b.phone?.mode);
  for (const key of ["Width", "Height", "Thickness"])
    add("Phone " + key.toLowerCase(), a.phone?.[key], b.phone?.[key], " mm");
  if (a.brief !== b.brief)
    add("Design brief", a.brief || "Empty", b.brief || "Empty");
  return rows;
}
