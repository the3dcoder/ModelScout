const { createHash } = require("node:crypto");
const {
  designs,
  pairs,
  parameters,
  normalizeOutline,
} = require("./designs.cjs");

// Each cut profile has a companion stamp. The selected project artwork stays
// on both objects unless the owner explicitly switches to the designed mark.
const themes = {
  trails: {
    name: "Summit patch",
    form: "a ridgeline with a tall central peak",
    cue: "planning a route",
    keepsake: "Give it to the first team to finish a trail.",
    supplies:
      "Keep a map pencil and a waterproof pen upright. Set a trackable in the tray while logging a find.",
    use: "Carry a rolled field logbook in the slip-cap capsule. The mark is inside the cap, so finding the container reveals the same motif as the crest.",
    palette: ["#146358", "#e39f4c"],
    profile: [
      [4, 42],
      [28, 18],
      [50, 2],
      [72, 18],
      [96, 42],
      [96, 72],
      [72, 94],
      [28, 94],
      [4, 72],
    ],
    mark: [
      [
        [5, 81],
        [33, 29],
        [43, 45],
        [61, 11],
        [95, 81],
      ],
      [
        [49, 55],
        [61, 34],
        [74, 57],
        [63, 51],
        [58, 59],
      ],
    ],
  },
  fitness: {
    name: "Sprint plate",
    form: "a wide plate with swept corners",
    cue: "tracking a workout",
    keepsake: "Mark a training milestone or the end of a group challenge.",
    supplies:
      "Separate whiteboard markers from training log pens and keep the marker caps in the tray between sets.",
    use: "Frame portrait or landscape footage at the same camera angle each set. Start at 10° and compare the indexed positions before recording a full workout.",
    palette: ["#263c68", "#f16c4b"],
    profile: [
      [3, 41],
      [24, 14],
      [87, 14],
      [98, 27],
      [98, 59],
      [76, 86],
      [13, 86],
      [2, 73],
    ],
    mark: [
      [
        [4, 44],
        [25, 44],
        [39, 16],
        [56, 66],
        [67, 38],
        [77, 49],
        [96, 49],
        [96, 60],
        [72, 60],
        [70, 57],
        [54, 90],
        [37, 42],
        [31, 55],
        [4, 55],
      ],
    ],
  },
  games: {
    name: "Quest shield",
    form: "a broad shield tapering to a single point",
    cue: "completing a quest",
    keepsake: "Award the crest to a tournament winner or playtester.",
    supplies:
      "Sort pencils and score markers by height, then use the tray for tokens at a playtest.",
    use: "Separate player tokens during a playtest. A shallow wall leaves room to pinch a token and the crest’s mark identifies the tray.",
    palette: ["#573ca5", "#f3b54a"],
    profile: [
      [6, 21],
      [29, 11],
      [50, 4],
      [71, 11],
      [94, 21],
      [91, 57],
      [78, 79],
      [50, 98],
      [22, 79],
      [9, 57],
    ],
    mark: [
      [
        [9, 14],
        [45, 29],
        [50, 21],
        [55, 29],
        [91, 14],
        [83, 56],
        [50, 88],
        [17, 56],
      ],
      [
        [28, 39],
        [50, 48],
        [72, 39],
        [68, 52],
        [50, 69],
        [32, 52],
      ],
    ],
  },
  watches: {
    name: "Watch case",
    form: "a square watch face with tapered lugs",
    cue: "checking a watch face",
    keepsake:
      "Hang one beside a watch demo to identify the featured companion app.",
    supplies:
      "Keep a spring bar tool and pen separate. The tray gives spare links a place during a strap change.",
    use: "Seat a charging puck in the rest and route its cable through the channel. Set it beside the crest at a watch demo.",
    palette: ["#163d57", "#50c9ba"],
    profile: [
      [27, 2],
      [73, 2],
      [81, 17],
      [92, 25],
      [92, 75],
      [81, 83],
      [73, 98],
      [27, 98],
      [19, 83],
      [8, 75],
      [8, 25],
      [19, 17],
    ],
    mark: [
      [
        [41, 9],
        [53, 9],
        [53, 46],
        [80, 58],
        [75, 70],
        [41, 55],
      ],
      [
        [42, 76],
        [54, 76],
        [54, 92],
        [42, 92],
      ],
      [
        [9, 44],
        [24, 44],
        [24, 56],
        [9, 56],
      ],
      [
        [76, 31],
        [91, 31],
        [91, 43],
        [76, 43],
      ],
    ],
  },
  printing: {
    name: "Nozzle cut",
    form: "a hexagonal collar narrowing to a flat nozzle tip",
    cue: "preparing a print",
    keepsake:
      "Hang a sample at the printer to show the project mark in relief.",
    supplies:
      "Separate a deburring tool and a pen for spool notes. Rest spare nozzles on the tray once cool.",
    use: "Clip the same mark to a filament spool to reserve material for the project. Check the flange thickness before choosing the slot size.",
    palette: ["#194b57", "#e98c32"],
    profile: [
      [24, 6],
      [76, 6],
      [96, 28],
      [96, 56],
      [66, 91],
      [59, 98],
      [41, 98],
      [34, 91],
      [4, 56],
      [4, 28],
    ],
    mark: [
      [
        [7, 27],
        [50, 7],
        [93, 27],
        [50, 47],
      ],
      [
        [9, 40],
        [50, 59],
        [91, 40],
        [91, 53],
        [50, 72],
        [9, 53],
      ],
      [
        [9, 65],
        [50, 84],
        [91, 65],
        [91, 75],
        [50, 94],
        [9, 75],
      ],
    ],
  },
  mobile: {
    name: "Pocket frame",
    form: "a slim upright frame with softened shoulders",
    cue: "a mobile demo",
    keepsake: "Hang it beside the demo phone to mark the app station.",
    supplies:
      "Separate a stylus and pencil for testing screens. Park a spare adapter in the tray.",
    use: "Keep a demo phone upright while testing the app. Compare the four angles and check the charging cutout with the phone in its case.",
    palette: ["#236ab4", "#3fbda3"],
    profile: [
      [30, 2],
      [70, 2],
      [81, 7],
      [87, 18],
      [87, 82],
      [81, 93],
      [70, 98],
      [30, 98],
      [19, 93],
      [13, 82],
      [13, 18],
      [19, 7],
    ],
    mark: [
      [
        [22, 6],
        [78, 6],
        [78, 94],
        [22, 94],
      ],
      [
        [33, 17],
        [67, 17],
        [67, 72],
        [33, 72],
      ],
      [
        [42, 78],
        [58, 78],
        [58, 86],
        [42, 86],
      ],
    ],
  },
  web: {
    name: "Tab stack",
    form: "a wide page with an offset top tab",
    cue: "reviewing a web layout",
    keepsake: "Give one to each contributor at the next launch.",
    supplies:
      "Keep sketch pens and review markers separate. Set small binding clips in the tray while checking wireframes.",
    use: "Check responsive pages on a phone beside the desktop browser. Repeat the same viewing angle for each layout review.",
    palette: ["#29528c", "#f78362"],
    profile: [
      [4, 23],
      [18, 9],
      [45, 9],
      [60, 19],
      [87, 19],
      [97, 29],
      [97, 78],
      [86, 89],
      [14, 89],
      [3, 78],
    ],
    mark: [
      [
        [6, 15],
        [94, 15],
        [94, 85],
        [6, 85],
      ],
      [
        [16, 35],
        [84, 35],
        [84, 75],
        [16, 75],
      ],
      [
        [16, 22],
        [24, 22],
        [24, 29],
        [16, 29],
      ],
      [
        [31, 22],
        [39, 22],
        [39, 29],
        [31, 29],
      ],
    ],
  },
  general: {
    name: "Folded corner",
    form: "a clipped square inspired by a folded page",
    cue: "presenting a project",
    keepsake: "Hang it at a demo table or present it to an early contributor.",
    supplies:
      "Separate writing pens from sketch pencils and use the tray for small clips during design reviews.",
    use: "Set a demo phone beside the crest with the app open. The indexed positions let different visitors return the phone to the same angle.",
    palette: ["#31546d", "#db8052"],
    profile: [
      [5, 17],
      [17, 5],
      [62, 5],
      [95, 38],
      [95, 83],
      [83, 95],
      [17, 95],
      [5, 83],
    ],
    mark: [
      [
        [9, 44],
        [44, 9],
        [91, 56],
        [56, 91],
      ],
      [
        [31, 44],
        [44, 31],
        [69, 56],
        [56, 69],
      ],
    ],
  },
};
const tau = 2 * Math.PI;
const round = (n) => Math.round(n * 100) / 100;
const center = (x, y) => [round(50 + x), round(50 + y)];
const radial = (n, phase, fn) =>
  Array.from({ length: n }, (_, i) => {
    const angle = phase + (tau * i) / n;
    const radius = fn(i, angle);
    return center(radius * Math.sin(angle), -radius * Math.cos(angle));
  });

// Sample the convex envelope of the mark. Only the first and last raised pixel
// of each row can be extreme in a given direction. Add a generous margin so
// even sparse initials leave a printable center and room around the artwork.
function envelope(mask) {
  if (mask == null) return;
  if (!(mask instanceof Uint8Array) || mask.length !== 192 * 192)
    throw new Error("Choose a 192 × 192 artwork mask.");
  const extremes = [];
  let span = 0;
  for (let y = 0; y < 192; y++) {
    const row = mask.subarray(y * 192, y * 192 + 192);
    const left = row.findIndex((x) => x >= 128);
    if (left < 0) continue;
    for (const x of [left, row.findLastIndex((x) => x >= 128)]) {
      const u = x - 95.5,
        v = y - 95.5;
      span = Math.max(span, Math.hypot(u, v));
      extremes.push([u, v]);
    }
  }
  if (!span) return;
  return (angle) => {
    const x = Math.sin(angle),
      y = -Math.cos(angle);
    let distance = 0;
    for (const [u, v] of extremes) distance = Math.max(distance, u * x + v * y);
    return distance / span;
  };
}
function profiles(theme, mask, identity, seed, companion) {
  const support = envelope(mask);
  const n = 5 + ((identity[1] + (seed % 4)) % 4);
  const phase = ((seed % 6) * tau) / 6 + ((identity[0] % 32) * tau) / 32;
  const rhythm = (identity[2] % 5) + 2;
  const xScale = 0.86 + ((identity[3] + 7 * (seed % 15)) % 15) / 100;
  const yScale = 0.88 + ((identity[4] + 5 * (seed % 13)) % 13) / 100;
  const color = theme.palette;
  return [
    {
      name: support ? "Emblem contour" : "Soft orbit",
      form: support
        ? "a soft outline shaped by the outer edges of the selected mark"
        : "a rounded frame with a gently offset edge",
      motif: "minimal",
      palette: color,
      crest: 78,
      caddy: 124,
      outline: radial(24, 0, (_, a) =>
        support
          ? 31 + 16 * support(a) + 1.75 * Math.cos(2 * a + phase)
          : 42 +
            4 * Math.cos(2 * a + phase) +
            2.5 * Math.cos(3 * a + phase + identity[5]),
      ),
    },
    {
      name: theme.name,
      form: theme.form,
      motif: "classic",
      palette: color.slice().reverse(),
      crest: 92,
      companion,
      outline: theme.profile.map(([x, y]) =>
        center((x - 50) * xScale, (y - 50) * yScale),
      ),
      mark: theme.mark,
    },
    {
      name: "Signal star",
      form:
        "a star with " + n + " points and alternating long and short facets",
      motif: "radial",
      palette: color,
      crest: 108,
      caddy: 154,
      outline: radial(n * 2, phase / n, (i, a) =>
        i % 2 ? 27 + n + 1.5 * Math.cos(rhythm * a) : 49,
      ),
      mark: [
        radial(n * 2, phase / n, (i) => (i % 2 ? 27 : 47)),
        radial(n, phase / n, () => 14),
      ],
    },
  ];
}
function paletteFor(colors, fallback) {
  const choices = colors.filter(
    (c) => typeof c === "string" && /^#[\da-f]{6}$/i.test(c),
  );
  const primary = choices[0] || fallback[0];
  const channels = (c) =>
    c
      .slice(1)
      .match(/../g)
      .map((byte) => parseInt(byte, 16));
  const rgb = channels(primary);
  // CSS often repeats slightly different tints of the same brand color.
  const accent = [...choices.slice(1), fallback[1], fallback[0]].find(
    (c) => Math.hypot(...channels(c).map((v, i) => v - rgb[i])) >= 70,
  );
  return [primary, accent || fallback[1]];
}
function creativeDirections(project, { seed = 0, mask } = {}) {
  if (!Number.isSafeInteger(seed) || seed < 0)
    throw new Error("Use a nonnegative integer seed.");
  const domain = Object.hasOwn(themes, project.domain)
    ? project.domain
    : "general";
  const theme = themes[domain];
  const title = String(project.title || "Project")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64);
  const cues = (project.workflows || [])
    .filter((c) => typeof c === "string" && /^[\w ]{1,36}$/.test(c))
    .slice(0, 4);
  const cue = cues[0] || theme.cue;
  const identity = createHash("sha256")
    .update(JSON.stringify([title, domain, cues]))
    .digest();
  const active = {
    ...theme,
    palette: paletteFor(project.colors || [], theme.palette),
  };
  return profiles(active, mask, identity, seed, pairs[domain][1]).map(
    (p, i) => {
      const profile = normalizeOutline(p.outline);
      const variation = (identity[6 + i] + (seed % 5)) % 5;
      const width = p.crest + variation * 2;
      const bore = 20 + 4 * i + 2 * (variation % 2);
      const companion = p.companion || "caddy";
      const object = designs[companion];
      const description =
        p.form[0].toUpperCase() +
        p.form.slice(1) +
        " paired with a " +
        object.title.toLowerCase() +
        ".";
      const build = (kind, index, values, reason, critique) => ({
        kind,
        title:
          kind === "crest"
            ? p.name + " crest"
            : kind === "caddy"
              ? p.name + " caddy"
              : object.title,
        values: parameters(kind, values),
        color: p.palette[index],
        motif: p.motif,
        ...(kind === "crest" || kind === "caddy"
          ? { outline: profile.map((pt) => pt.slice()) }
          : {}),
        mark: p.mark && structuredClone(p.mark),
        reason,
        critique,
        sculpt:
          "A freestanding keepsake inspired by " +
          title +
          " and " +
          cue +
          ". Build the silhouette around " +
          p.form +
          ". Layer a carved central emblem above a stepped plinth. Matte " +
          p.palette[0] +
          " with satin " +
          p.palette[1] +
          " accents. No lettering or background.",
      });
      return {
        id:
          domain +
          "-" +
          identity.readUInt32BE(0).toString(36) +
          "-" +
          seed +
          "-" +
          i,
        name: p.name,
        description,
        seed,
        palette: p.palette.slice(),
        sources: [],
        summary:
          "The " +
          title +
          " crest uses " +
          p.form +
          ". Its companion is the " +
          object.title.toLowerCase() +
          ".",
        concepts: [
          build(
            "crest",
            0,
            { width, thickness: 4 + i / 2, hole: 5 + i / 2, relief: 1 + i / 5 },
            "Frame the " + title + " mark in " + p.form + ". " + theme.keepsake,
            "Measure the hanging cord against the eyelet. Check the narrowest raised strokes in the slicer and test how the crest hangs.",
          ),
          p.companion
            ? build(companion, 1, {}, theme.use, object.note)
            : build(
                "caddy",
                1,
                {
                  width: p.caddy + variation * 2,
                  height: 52 + i * 10 + variation,
                  bore,
                  wall: 2.2 + i * 0.2,
                  relief: 0.8 + i / 5,
                },
                "Desk setup for " + cue + ". " + theme.supplies,
                "Compare your widest pen and its clip with the " +
                  bore +
                  " mm bore. Test balance with both wells loaded and check clearance above the raised mark.",
              ),
        ],
      };
    },
  );
}
module.exports = { creativeDirections };
