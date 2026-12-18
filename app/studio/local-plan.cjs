const { designs, parameters, normalizeOutline } = require("./designs.cjs");
const { markContours } = require("./solids.cjs");
const { profileMeasurements } = require("./creative-solids.cjs");
const { creativeDirections } = require("./directions.cjs");
const { planSettings } = require("./providers.cjs");
const { fitNote, traySpan } = require("./fit-notes.mjs");

// Measure the same thresholded mark the CAD worker will contour. Run lengths
// sample detail along both axes. They cannot establish a minimum stroke width.
function measureMark(mask) {
  const { loops, x0, x1, y0, y1, span } = markContours(mask);
  const runs = [];
  for (let y = 0; y < 192; y++) {
    let across = 0,
      down = 0;
    for (let x = 0; x <= 192; x++) {
      if (x < 192 && mask[y * 192 + x] >= 128) across++;
      else if (across) {
        runs.push(across);
        across = 0;
      }
      if (x < 192 && mask[x * 192 + y] >= 128) down++;
      else if (down) {
        runs.push(down);
        down = 0;
      }
    }
  }
  runs.sort((a, b) => a - b);
  const narrow = runs[Math.floor(runs.length / 10)];
  return {
    width: x1 - x0,
    height: y1 - y0,
    loops: loops.length,
    narrow,
    fraction: narrow / span,
  };
}

// Read only named model fields with units. Never infer a case slot from a
// phone's overall width, for example. The goal can override a brief value.
const aliases = {
  crest: { hole: "eyelet" },
  token: { diameter: "medallion diameter" },
  figurine: { height: "standee height", depth: "base depth" },
  fieldkit: { logLength: "log length", logDiameter: "log diameter" },
  caddy: { bore: "pen bore", height: "well height" },
  stand: { angle: "tilt" },
  capsule: { bore: "capsule bore", depth: "capsule depth" },
};
function measurements(kind, text, applied) {
  const values = {};
  for (const [key, { label, options }] of Object.entries(
    designs[kind].fields,
  )) {
    const name = label === "Diameter" ? "Token diameter" : label;
    const words = [name, aliases[kind]?.[key]]
      .filter(Boolean)
      .map(RegExp.escape)
      .join("|");
    const unit = options
      ? "(?:°|degrees?\\b)"
      : "(?:mm|millimet(?:ers?|res?))\\b";
    const rule = new RegExp(
      "\\b(?:" +
        words +
        ")\\s*(?:of|is|=|:)?\\s*([-+]?(?:\\d+\\.?\\d*|\\.\\d+))\\s*" +
        unit,
      "gi",
    );
    const entry = [...text.matchAll(rule)].at(-1);
    if (entry) {
      values[key] = Number(entry[1]);
      applied.add(
        name.toLowerCase() + " " + values[key] + (options ? "°" : " mm"),
      );
    }
  }
  return values;
}

const { catalog } = require("./catalog.mjs");
const practical = {
  rockcache: /\b(?:stone|rock|fieldstone|boulder)\b/i,
  stumpcache: /\b(?:stump|tree trunk|bark)\b/i,
  screwcache: /\b(?:screw[ -]?(?:top|cap)|threaded canister)\b/i,
  counter: /\b(?:counter|tally|track sets|count reps)\b/i,
  wraps: /\b(?:wraps?|roller|winder)\b/i,
  fieldkit:
    /\b(?:field kit|pencil length|log length|log diameter|pencil diameter)\b/i,
  stand:
    /\b(?:stand|phone|case slot|tilt|camera|recording|film(?:ing)?|video)\b/i,
  dock: /\b(?:puck|watch charger|dock|wearable companion)\b/i,
  spool: /\b(?:spool|flange|filament|3d printing)\b/i,
  capsule: /\b(?:capsule|tube|vial|canister)\b/i,
  tray: /\b(?:tray|tokens?|coins?|dice|sorting|inventory|trackables?|organize)\b/i,
};
function goals(project, goal, brief, companion, figurine) {
  const workflows = (project.workflows || []).join(", ");
  // The suggested family line describes the original Project pair, which
  // can differ from the owner's selected functional model in Guided design.
  const priorities = [
    goal,
    brief.replace(/^Preferred families:.*$/gim, ""),
    workflows,
  ];
  const choose = (options, exclude) => {
    for (const text of priorities)
      for (const [choice, pattern] of Object.entries(options))
        if (choice !== exclude && pattern.test(text)) return choice;
  };
  const fit =
    choose({
      compact: /\b(?:small|compact|pocket\w*|portable|travel|lightweight)\b/i,
      display: /\b(?:display|showcase|large|oversized|booth|exhibit|trophy)\b/i,
    }) || "standard";
  const size = (compact, standard, display) =>
    ({ compact, standard, display })[fit];
  const detail = choose({
    minimal: /\b(?:minimal\w*|simple|clean)\b/i,
    radial: /\b(?:radial|ornate|sunburst)\b/i,
    classic: /\bclassic\b/i,
  });
  const fallback =
    companion !== "tray"
      ? "tray"
      : project.domain === "watches"
        ? "dock"
        : "capsule";
  const alternate = figurine
    ? fallback
    : choose(practical, companion) || fallback;
  const text = priorities.join(" ");
  const applied = new Set();
  return {
    fit,
    size,
    detail,
    alternate,
    applied,
    rugged:
      /\b(?:rugged|sturdy|outdoors?|durable|reinforced|heavy[- ]duty)\b/i.test(
        text,
      ),
    soft: /\b(?:soft|rounded|smooth|organic)\b/i.test(text),
    markers: /\b(?:markers?|thick pens?)\b/i.test(text),
    landscape:
      choose({ portrait: /\bportrait\b/i, landscape: /\blandscape\b/i }) ===
      "landscape",
    camera: /\b(?:camera|filming|record(?:ing)?|video)\b/i.test(text),
    requested: (kind) => measurements(kind, brief + "\n" + goal, applied),
  };
}

function localEvidence(project, mark, options) {
  const files =
    project.signals?.find((s) => s.key === project.domain)?.files || [];
  const refs = files
    .slice(0, 2)
    .map(
      ({ signal, path }) =>
        "“" + signal + "” in " + path.split(/[\\/]/).at(-1).slice(0, 90),
    );
  const scan = refs.length
    ? "Local matches include " + refs.join(" and ") + "."
    : project.origin?.artKey
      ? "This project starts from your selected image and game category."
      : "No matching file signal for this category. Using the selected project type.";
  const workflows = project.workflows?.length
    ? "Possible workflows include " +
      project.workflows.slice(0, 3).join(", ") +
      "."
    : "";
  const style = [
    options.fit,
    options.detail,
    options.rugged && "rugged",
    options.soft && "rounded",
  ]
    .filter(Boolean)
    .join(", ");
  return [
    scan,
    workflows,
    "The traced mark spans " +
      Math.round(mark.width) +
      " × " +
      Math.round(mark.height) +
      " pixels with " +
      mark.loops +
      (mark.loops === 1 ? " contour." : " contours.") +
      " The shortest 10% of horizontal and vertical ink runs measure " +
      mark.narrow +
      " px or less.",
    "Local rules selected " + style + " styling.",
    options.applied.size
      ? "Applied " + [...options.applied].join(", ") + "."
      : "All dimensions start as estimates.",
    "Check other measurements in Dimensions and test fit before printing.",
  ]
    .filter(Boolean)
    .join(" ");
}

const uses = {
  fieldkit:
    "Separate a rolled field log and a short pencil in two wells. Lift the slip lid to reveal the mark.",
  capsule:
    "Keep a small rolled note or a set of loose pieces together under a removable cap.",
  tray: "Sort small pieces on a shallow floor with room to reach over the rim.",
  stand:
    "Repeat the phone angle between sessions using the numbered socket rows.",
  dock: "Rest the charging puck in the recess and route the cable out the back.",
  spool:
    "Identify a reserved spool at the rim without covering its original label.",
  caddy:
    "Keep writing tools in separate wells and set small parts on the matching tray.",
};
function replaceCompanion(pair, kind) {
  const [promo, old] = pair.concepts;
  if (old.kind === kind) return;
  const { title, note } = designs[kind];
  pair.concepts[1] = {
    kind,
    title,
    values: parameters(kind),
    motif: old.motif,
    color: old.color,
    mark: old.mark,
    ...(kind === "caddy" ? { outline: structuredClone(promo.outline) } : {}),
    reason: uses[kind] || catalog[kind].summary,
    critique: note,
    sculpt: promo.sculpt,
  };
  pair.description =
    pair.name +
    " pairs a " +
    designs[promo.kind].title.toLowerCase() +
    " with a " +
    title.toLowerCase() +
    ".";
  pair.summary = promo.reason + " " + pair.concepts[1].reason;
}

function collectibles([pair, , third], subject) {
  const { color, motif } = pair.concepts[0];
  const reason =
    "Show " +
    subject +
    " as a single upright cutout on a flat base with raised artwork from the selected mark.";
  pair.name = "Character silhouette";
  pair.description = reason + " Pair it with a caddy for playtest pens.";
  pair.summary = reason;
  pair.concepts[0] = {
    kind: "figurine",
    title: designs.figurine.title,
    color,
    motif,
    values: parameters("figurine"),
    reason,
    critique: designs.figurine.note,
    sculpt:
      "Sculpt a fully three-dimensional collectible of " +
      subject +
      " in a lively game pose. Preserve the proportions and distinctive shapes of the selected subject. Integrate the feet or lowest edge into a low, wide base. Use " +
      color +
      " with contrasting raised details. No lettering or background.",
  };
  const crest = third.concepts[0];
  third.name = "Player reward";
  third.description =
    "A collectible medallion and a star-shaped caddy for the scoring table.";
  third.concepts[0] = {
    kind: "token",
    title: "Player medallion",
    color: crest.color,
    motif: "radial",
    values: parameters("token"),
    mark: crest.mark,
    reason:
      "Award the raised image of " +
      subject +
      " as a collectible at the end of a game.",
    critique: designs.token.note,
    sculpt: pair.concepts[0].sculpt,
  };
  third.summary = third.description;
  third.concepts[1].reason =
    "Separate score pencils from markers and set small game pieces on the star-shaped tray.";
}

// A rounded variant moves each vertex partway toward the same radius. Keep
// it for a detail correction only when the actual raised field gains space.
function reviewCrest(crest, mark, options) {
  const { size, soft, rugged, detail } = options;
  const start = crest.values;
  const span = (outline, width) =>
    profileMeasurements(outline, width).emblemWidth;
  const before = span(crest.outline, start.width);
  const fine = before * mark.fraction < 0.8;
  const target = Math.max(
    size(16, 22, 29),
    fine ? Math.min(32, 0.8 / mark.fraction) : 0,
  );
  const requested = options.requested("crest");
  const reach = requested.width ?? size(82, 120, 130);
  if (soft || span(crest.outline, reach) < target) {
    const rounded = normalizeOutline(
      crest.outline.map(([x, y]) => {
        const weight = 0.65 + (0.35 * 44) / Math.hypot(x - 50, y - 50);
        return [x, y].map(
          (n) => Math.round((50 + (n - 50) * weight) * 100) / 100,
        );
      }),
    );
    if (soft || span(rounded, reach) > span(crest.outline, reach) + 0.2)
      crest.outline = rounded;
  }
  const preferred = size(66, start.width, Math.min(126, start.width + 20));
  const width = Math.min(
    reach,
    Math.max(preferred, Math.ceil(target / span(crest.outline, 1))),
  );
  crest.values = parameters("crest", {
    ...start,
    width,
    thickness: rugged ? 5.5 : size(3.5, start.thickness, 5),
    hole: rugged ? 6.5 : start.hole,
    ...requested,
  });
  crest.motif = detail || (fine ? "minimal" : crest.motif);
  const after = span(crest.outline, crest.values.width);
  const sample = after * mark.fraction;
  const prior = before.toFixed(1),
    revised = after.toFixed(1);
  const review =
    (prior === revised
      ? `The crest keeps its ${revised} mm mark. `
      : `The crest mark changed from ${prior} to ${revised} mm. `) +
    (sample < 0.8
      ? `The ${sample.toFixed(2)} mm sample falls below the 0.8 mm design target. Try simpler art.`
      : `Sampled detail spans about ${sample.toFixed(2)} mm. Check finer strokes in the slicer.`);
  crest.critique =
    review + " Check the cord against the " + crest.values.hole + " mm eyelet.";
  return review;
}

function reviewCharacter(piece, mark, options) {
  const fields = designs.figurine.fields;
  const limit = Math.floor((145000 * mark.height) / mark.width) / 1000;
  if (limit < fields.height.min)
    throw new Error(
      `This artwork is too wide for a ${fields.height.min} mm standee. Crop to one upright subject so the silhouette fits within 145 mm across.`,
    );
  const requested = options.requested("figurine");
  if (requested.height > limit)
    throw new Error(
      `The silhouette would exceed 145 mm across. Choose a standee height up to ${Math.min(limit, fields.height.max)} mm or crop to a narrower subject.`,
    );
  const preferred = options.size(48, 70, 94);
  const height = requested.height ?? Math.min(preferred, Math.floor(limit));
  const depth = Math.min(
    fields.depth.max,
    Math.max(fields.depth.min, Math.ceil(0.58 * height)),
  );
  const original = Math.round((100 * piece.values.depth) / piece.values.height);
  piece.values = parameters("figurine", {
    height,
    depth,
    thickness: options.rugged ? 4.5 : 3.5,
    ...requested,
  });
  piece.critique = fitNote("figurine", piece.values);
  return (
    (requested.height == null && height < preferred
      ? `Reduced the silhouette height to ${height} mm to fit within 145 mm across. `
      : `The draft base depth was ${original}% of the silhouette height. `) +
    piece.critique
  );
}

function reviewMedallion(token, tray, options) {
  // Leave finger room around a centered medallion at the narrowest side.
  const inside = traySpan(tray.values);
  const minimum = designs.token.fields.diameter.min;
  const preferred = options.size(48, 66, 84);
  const before = token.values.diameter;
  token.values = parameters("token", {
    diameter: Math.max(minimum, Math.min(preferred, Math.floor(inside - 6))),
    thickness: options.rugged ? 5 : 4,
    ...options.requested("token"),
  });
  token.critique = fitNote("token", token.values, [tray]);
  return (
    (token.values.diameter === before
      ? ""
      : `The draft medallion was ${before} mm across. `) + token.critique
  );
}

function reviewCompanion(object, options) {
  const { kind, values: start } = object;
  const { size, landscape, camera, markers, rugged } = options;
  const targets = {
    stand: {
      width: landscape ? size(109, 124, 134) : size(92, 112, 122),
      back: landscape ? 44 : size(48, 56, 64),
      angle: camera ? 10 : 20,
    },
    fieldkit: {
      logLength: size(60, 90, 120),
      pencilLength: size(75, 95, 150),
      allowance: 1,
    },
    capsule: { bore: size(24, 34, 46), depth: size(38, 60, 82) },
    tray: {
      width: size(84, 126, 158),
      depth: size(58, 86, 110),
      height: size(14, 16, 20),
    },
    dock: { relief: size(0.8, 1, 1.5) },
    spool: { width: size(42, 60, 72), depth: size(14, 20, 24) },
    caddy: {
      width: size(118, 148, 170),
      height: size(50, 68, 84),
      bore: markers ? 30 : size(18, 24, 28),
    },
  };
  const v = parameters(kind, {
    ...start,
    ...catalog[kind]?.[size("small", "standard", "large")],
    ...targets[kind],
    ...(rugged && "wall" in start ? { wall: 3.2 } : {}),
    ...options.requested(kind),
  });
  object.values = v;
  if (options.detail) object.motif = options.detail;
  // Keep the selected angle in the live fit note so edits cannot leave an old
  // tilt value in the intended use.
  if (kind === "stand") object.reason = uses.stand;
  object.critique = fitNote(kind, v);
  return object.critique;
}

function localPlan(project, input = {}) {
  const { seed = 0, mask, brief = "", gameArt } = input;
  if (typeof brief !== "string" || brief.length > 8000)
    throw new Error("Use a brief up to 8,000 characters.");
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 1000000)
    throw new Error("Review the variation number.");
  const { domain } = project;
  const { goal, companion, figurine, subject } = planSettings(input, {
    domain,
    gameArt,
    companion:
      input.companion ?? (domain === "trails" ? "fieldkit" : undefined),
  });
  const mark = measureMark(mask);
  const options = goals(project, goal, brief, companion, figurine);
  const draft = creativeDirections(project, { seed, mask });
  replaceCompanion(draft[1], companion);
  if (figurine)
    collectibles(
      draft,
      subject || project.title || "the selected game subject",
    );

  const directions = structuredClone(draft);
  // Starting with two caddies, keep the radial one and give the first pair
  // a distinct task. Game sets place the tray before its matching token.
  replaceCompanion(directions[0], options.alternate);
  let tray;
  for (const [i, pair] of directions.entries()) {
    const [promo, object] = pair.concepts;
    const review =
      promo.kind === "figurine"
        ? reviewCharacter(promo, mark, options)
        : promo.kind === "token"
          ? reviewMedallion(promo, tray, options)
          : reviewCrest(promo, mark, options);
    if (object.kind === "caddy" && promo.outline)
      object.outline = structuredClone(promo.outline);
    const fit = reviewCompanion(object, options);
    if (object.kind === "tray") tray = object;
    pair.critique =
      review +
      " " +
      (i === 0
        ? "Both experiments used a caddy. This one now uses a " +
          object.title.toLowerCase() +
          "."
        : fit);
    pair.summary = promo.reason + " " + object.reason;
  }
  return {
    provider: "local",
    model: "",
    goal,
    research: localEvidence(project, mark, options),
    researchSegments: [],
    researchWarning: "",
    sources: [],
    summary:
      (figurine
        ? "The standee and collectible medallion use the same game artwork. "
        : "The experimental crests explore the mark’s contour and a radial silhouette. ") +
      "The set includes a " +
      designs[options.alternate].title.toLowerCase() +
      ", a " +
      designs[companion].title.toLowerCase() +
      " and a twin pen caddy.",
    draft,
    directions,
  };
}

module.exports = { localPlan };
