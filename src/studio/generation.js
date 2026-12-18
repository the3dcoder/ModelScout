import { traceMark } from "./artwork";
import { thumbnailRenderer } from "./Stage";
import { designFields } from "./revision-tools";
import { figureColors } from "../../app/studio/figure-colors.mjs";

export function artworkKey(selection, threshold, inverted, mark, candidate) {
  return JSON.stringify([
    selection,
    threshold,
    inverted,
    selection === "custom" ? mark : null,
    candidate?.id,
  ]);
}
export async function saveDesign(
  item,
  {
    p,
    domain,
    brief,
    phone,
    threshold,
    inverted,
    selection,
    candidate,
    traced,
  },
  preview,
  label,
  note,
  collection,
) {
  // Only the normalized artwork and editable fields belong in history. A model
  // contains a GLB, and its source candidate could have an absolute path.
  // A restored vector mark is now a shared raster. Several pieces can have
  // different underlying vectors while using the very same displayed image.
  const mode = candidate?.gameArt
    ? "game"
    : candidate?.mode === "custom"
      ? "raster"
      : candidate?.mode || (candidate ? "image" : selection);
  const saved = await window.scout.studioRevisionSave(p.id, item.model.id, {
    label,
    note,
    ...(collection ? { collection } : {}),
    parent: item.revisionId || null,
    preview,
    domain,
    brief,
    art: { mode, png: traced.source, threshold, inverted },
    concept: designFields(item),
    phone:
      item.kind === "stand" && phone
        ? {
            mode: phone.mode,
            Width: phone.Width,
            Height: phone.Height,
            Thickness: phone.Thickness,
          }
        : null,
  });
  return {
    ...item,
    preview,
    revisionId: saved.id,
    revisionLabel: saved.label,
    saved: true,
    savedBrief: brief,
    savedPhone: item.kind === "stand" ? JSON.stringify(phone) : null,
  };
}
export async function generate(
  list,
  { context, index, partner, all, signal, visiblePlans, progress },
) {
  const { p, selection, threshold, inverted, candidate, traced } = context;
  const next = list.slice(),
    issues = [];
  const thumbnails = thumbnailRenderer();
  let built = 0,
    saved = 0;
  try {
    for (let i = 0; i < list.length; i++) {
      if (!all && index !== i && partner !== i) continue;
      if (signal.aborted) break;
      const item = list[i];
      try {
        const selectedMark = selection === "custom" ? item.mark || null : null;
        const current =
          selection === "custom" && !selectedMark ? "initials" : selection;
        const art =
          selection === "custom"
            ? await traceMark({
                title: p.title,
                mark: selectedMark,
                threshold,
                inverted,
              })
            : traced;
        if (art.error) throw new Error(art.error);
        if (signal.aborted) break;
        const result = await window.scout.studioBuild({
          id: p.id,
          keep: [
            ...new Set([
              ...visiblePlans,
              ...next
                .slice(0, i)
                .map((c) => c.model?.id)
                .filter(Boolean),
            ]),
          ],
          kind: item.kind,
          title: item.title,
          values: item.values,
          motif: item.motif,
          outline: item.outline,
          color: item.color,
          art: art.mask,
          tones: figureColors(item.kind, art),
          detail: item.kind === "figurine" ? art.detail : null,
          label:
            candidate?.path ||
            (selectedMark ? "Designed mark" : "Project initials"),
        });
        if (signal.aborted) break;
        next[i] = {
          ...item,
          model: result,
          values: result.values,
          failed: false,
          saved: false,
          preview: null,
          signature: artworkKey(
            current,
            threshold,
            inverted,
            selectedMark,
            candidate,
          ),
        };
        built++;
        try {
          const preview = await thumbnails.capture(result);
          if (signal.aborted) break;
          next[i].preview = preview;
          // A completed set links its five earlier saves. A stopped run still
          // leaves each successful individual model available in History.
          const collection =
            progress && i === 5 && saved === 5
              ? {
                  previous: next.slice(0, 5).map((c) => c.revisionId),
                  families: next.map((c) => c.kind),
                  directions: [
                    next[0].direction,
                    next[2].direction,
                    next[4].direction,
                  ],
                }
              : undefined;
          next[i] = await saveDesign(
            next[i],
            { ...context, selection: current, traced: art },
            preview,
            item.title,
            "",
            collection,
          );
          saved++;
        } catch (e) {
          issues.push(
            item.title + " was built. History save failed. " + e.message,
          );
        }
      } catch (e) {
        if (signal.aborted || /cancelled/i.test(e.message)) break;
        next[i] = { ...item, failed: true, model: null };
        issues.push(item.title + " — " + e.message);
      }
      progress?.(next.slice());
    }
  } finally {
    thumbnails.close();
  }
  return { next, issues, built, saved };
}
