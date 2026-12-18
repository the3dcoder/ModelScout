const test = require("node:test");
const assert = require("node:assert/strict");
const { localPlan } = require("../app/studio/local-plan.cjs");
const { fitNote } = require("../app/studio/fit-notes.mjs");
const { creativeDirections } = require("../app/studio/directions.cjs");
const { profileMeasurements } = require("../app/studio/creative-solids.cjs");
const {
  pairs,
  normalizeOutline,
  parameters,
} = require("../app/studio/designs.cjs");
const { inventory } = require("../app/studio/project.cjs");
const { reviewDesigns } = require("../app/studio/providers.cjs");
const { buildModel } = require("../app/studio/models.cjs");

const mask = new Uint8Array(192 * 192);
for (let y = 42; y < 150; y++) mask.fill(255, 192 * y + 60, 192 * y + 132);
const roles = (plan) =>
  plan.directions.map(({ concepts }) => concepts.map((c) => c.kind));
const sample = {
  title: "Pace Pilot",
  domain: "fitness",
  workflows: ["camera capture"],
};

test("offline research cites selected app matches and mark measurements without forwarding private material", (t) => {
  const fetch = t.mock.method(global, "fetch", () =>
    assert.fail("Unexpected network request"),
  );
  const scan = inventory();
  const content = Buffer.from(
    "# Cache Club\nGeocaching waypoints. PrivateBody",
  );
  scan.plan("app/README.md", content.length)(content);
  const project = scan.result({ name: "Trail", folder: "PrivateFolder" });
  const request = {
    mask,
    goal: "Compact and rugged. Pencil length 82 mm, log diameter 18 mm. Eyelet 6 mm.",
    brief:
      "PrivateBrief. Pencil length 100 mm. Log length 65 mm. Pencil diameter 7.5 mm.",
  };
  const plan = localPlan(project, request);
  assert.deepEqual(
    plan,
    localPlan(structuredClone(project), structuredClone(request)),
  );
  assert.equal(plan.provider, "local");
  assert.equal(plan.model, "");
  assert.equal(plan.goal, request.goal);
  assert.deepEqual(plan.sources, []);
  assert.deepEqual(plan.researchSegments, []);
  assert.equal(plan.researchWarning, "");
  assert.match(plan.research, /geocaching.+README\.md/i);
  assert.match(plan.research, /waypoint navigation/);
  assert.match(plan.research, /72 × 108 pixels/);
  assert.match(plan.research, /pencil length 82 mm/);
  assert.doesNotMatch(
    JSON.stringify(plan),
    /PrivateBody|PrivateFolder|PrivateBrief/,
  );
  assert.doesNotMatch(JSON.stringify(plan.directions), /README\.md/);
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(roles(plan), [
    ["crest", "tray"],
    ["crest", "fieldkit"],
    ["crest", "caddy"],
  ]);
  assert.equal(plan.draft[1].concepts[1].values.pencilLength, 95);
  const [crest, kit] = plan.directions[1].concepts;
  assert.equal(crest.values.hole, 6);
  assert.equal(kit.values.logLength, 65);
  assert.equal(kit.values.logDiameter, 18);
  assert.equal(kit.values.pencilLength, 82);
  assert.equal(kit.values.pencilDiameter, 7.5);
  assert.equal(kit.values.wall, 3.2);
  assert.match(kit.critique, /67 and 84 mm/);
  assert.match(kit.critique, /dry separately/);
  assert.equal(
    localPlan(project, { mask, companion: "capsule" }).directions[1].concepts[1]
      .kind,
    "capsule",
  );
});

test("the owner’s goal can change the useful family, sizing, profile, style and measured phone settings independently of Explore shapes", () => {
  const original = creativeDirections(sample, { mask });
  const compact = localPlan(sample, {
    mask,
    goal: "Compact, simple tray for coins. Portrait filming.",
  });
  const display = localPlan(sample, {
    mask,
    goal: "Rounded display with watch charger. Landscape camera. Case slot 18.5 mm, tilt 30°. Thick markers.",
  });
  assert.deepEqual(creativeDirections(sample, { mask }), original);
  assert.deepEqual(compact.draft, original);
  assert.equal(roles(compact)[0][1], "tray");
  assert.equal(roles(display)[0][1], "dock");
  const [crest, stand] = display.directions[1].concepts;
  const [small, portrait] = compact.directions[1].concepts;
  assert.notDeepEqual(crest.outline, small.outline);
  assert.equal(small.motif, "minimal");
  assert.ok(crest.values.width > small.values.width);
  assert.ok(stand.values.width > portrait.values.width);
  assert.equal(stand.values.slot, 18.5);
  assert.equal(stand.values.angle, 30);
  assert.match(stand.critique, /18\.5 mm slot.*30°/);
  assert.equal(display.directions[2].concepts[1].values.bore, 30);
  const sameGoal = localPlan(sample, {
    mask,
    brief: "Compact, simple tray for coins. Portrait filming.",
  });
  assert.deepEqual(sameGoal.directions, compact.directions);
});

test("thin strokes trigger a measured field correction and leave an honest warning when limited by the requested width", () => {
  const stripes = new Uint8Array(mask.length);
  for (let y = 16; y < 176; y += 15)
    stripes.fill(255, 192 * y + 14, 192 * y + 178);
  const { draft, directions, research } = localPlan(sample, { mask: stripes });
  assert.match(research, /11 contours.*1 px/);
  const span = (c) =>
    profileMeasurements(c.outline, c.values.width).emblemWidth;
  const initial = draft[2].concepts[0];
  const [changed, caddy] = directions[2].concepts;
  assert.ok(span(changed) > span(initial));
  assert.ok(changed.critique.includes(span(changed).toFixed(1) + " mm"));
  assert.deepEqual(caddy.outline, changed.outline);
  assert.notEqual(caddy.outline, changed.outline);
  assert.equal(changed.motif, "minimal");
  const narrow = localPlan(sample, {
    mask: stripes,
    goal: "Crest width 64 mm.",
  }).directions[2].concepts[0];
  assert.equal(narrow.values.width, 64);
  assert.match(narrow.critique, /0\.8 mm.*simpler art/);
});

test("all domains produce distinct, editable pairs with actual revised geometry and independent drafts", () => {
  for (const domain of Object.keys(pairs)) {
    for (const seed of [0, 1, 13, 29, 1000000]) {
      const plan = localPlan(
        { title: "Example", domain },
        { seed, mask, goal: seed % 2 ? "Rounded and rugged" : "Compact" },
      );
      const { directions, draft } = plan;
      assert.equal(directions.length, 3);
      assert.equal(draft.length, 3);
      assert.equal(new Set(directions.map((d) => d.name)).size, 3);
      assert.equal(
        new Set(directions.map((d) => JSON.stringify(d.concepts[0].outline)))
          .size,
        3,
      );
      assert.equal(new Set(roles(plan).map(([, kind]) => kind)).size, 3);
      assert.equal(
        roles(plan)[1][1],
        domain === "trails" ? "fieldkit" : pairs[domain][1],
      );
      for (const [i, pair] of directions.entries()) {
        assert.ok(pair.name.length <= 60 && pair.critique && pair.summary);
        assert.equal(pair.seed, seed);
        const { concepts } = reviewDesigns(JSON.stringify(pair));
        assert.equal(concepts.length, 2);
        assert.ok(
          concepts.some((c, j) => {
            const old = draft[i].concepts[j];
            return (
              c.kind !== old.kind ||
              JSON.stringify(c.values) !== JSON.stringify(old.values) ||
              JSON.stringify(c.outline) !== JSON.stringify(old.outline)
            );
          }),
        );
        for (const [j, c] of pair.concepts.entries()) {
          assert.deepEqual(parameters(c.kind, c.values), c.values);
          assert.notEqual(c.values, draft[i].concepts[j].values);
          if (c.outline)
            assert.deepEqual(normalizeOutline(c.outline), c.outline);
        }
      }
    }
  }
});

test("an opt-in game subject yields a standee, app companion and medallion sized for the tray", () => {
  const project = { title: "Harbor Time", domain: "watches" };
  const request = {
    mask,
    gameArt: true,
    subject: "Clockwork Crab",
    goal: "Compact, tray depth 56 mm. Puck diameter 32 mm.",
  };
  const plan = localPlan(project, request);
  assert.deepEqual(roles(plan), [
    ["figurine", "tray"],
    ["crest", "dock"],
    ["token", "caddy"],
  ]);
  const [standee, tray] = plan.directions[0].concepts;
  const token = plan.directions[2].concepts[0];
  assert.match(
    standee.reason,
    /Clockwork Crab.*upright cutout.*flat base.*raised artwork/,
  );
  assert.match(standee.sculpt, /three-dimensional.*Clockwork Crab/);
  assert.equal(standee.outline, undefined);
  assert.equal(token.outline, undefined);
  assert.ok(
    token.values.diameter + tray.values.wall * 2 + 6 <= tray.values.depth,
  );
  assert.match(token.critique, /mm per side/);
  const trayFirst = localPlan(project, { ...request, companion: "tray" });
  assert.deepEqual(roles(trayFirst), [
    ["figurine", "dock"],
    ["crest", "tray"],
    ["token", "caddy"],
  ]);
  const denied = localPlan(project, { ...request, gameArt: false });
  assert.doesNotMatch(JSON.stringify(denied), /Clockwork Crab/);
  assert.match(
    localPlan(project, { mask, gameArt: true }).directions[0].concepts[0]
      .sculpt,
    /Harbor Time/,
  );
  const conflict = localPlan(project, {
    ...request,
    goal: "Tray depth 48 mm. Token diameter 78 mm.",
  });
  assert.match(conflict.directions[2].critique, /enlarging the tray/);
});

test("fit checks reflect tray changes in a different pair and never reuse an old clearance", () => {
  const { directions } = localPlan(
    { title: "River crossing", domain: "watches" },
    { mask, gameArt: true, goal: "Compact" },
  );
  const all = directions.flatMap((d) => d.concepts);
  const [standee, tray, , , token] = all;
  const note = (c) => fitNote(c.kind, c.values, all);
  assert.equal(note(token), token.critique);
  assert.match(note(token), /53\.2 mm.*47 mm.*3\.1 mm per side/);
  tray.values.depth = 48;
  assert.match(note(token), /43\.2 mm.*exceeds.*3\.8 mm/);
  token.values.diameter = 42;
  assert.match(note(token), /0\.6 mm per side.*finger room/);
  all.push({ kind: "tray", values: parameters("tray") });
  assert.match(note(token), /narrowest tray.*43\.2 mm/);
  tray.values.depth = "";
  assert.equal(note(token), "");
  assert.doesNotMatch(fitNote("token", token.values, []), /mm per side/);
  assert.equal(note(standee), standee.critique);
  standee.values.height = 100;
  standee.values.depth = 36;
  standee.values.thickness = 4;
  assert.match(note(standee), /36%.*balance.*4 mm backing.*overhangs/);
});

test("each companion uses its current printed measurements in the shared fit note", () => {
  const cases = [
    ["stand", { width: 94, angle: 0, slot: 17 }, /82 mm wide.*17 mm slot.*0°/],
    [
      "fieldkit",
      { logLength: 65, allowance: 0.7, gap: 0.45 },
      /66\.4 and 96\.4 mm long.*23\.4 and 9\.4 mm across.*0\.45 mm lid/,
    ],
    [
      "capsule",
      { depth: 48, relief: 1.2 },
      /46\.8 mm of depth.*0\.35 mm radial/,
    ],
    ["tray", { wall: 2.3 }, /107\.4 × 73\.4 mm inside/],
    ["dock", { puck: 26, gap: 0.45 }, /26\.9 mm/],
    ["spool", { slot: 4.2, depth: 23 }, /4\.2 mm slot.*23 mm grip/],
    ["caddy", { bore: 29 }, /29 mm/],
  ];
  for (const [kind, edits, expected] of cases) {
    const { directions } = localPlan(sample, { mask, companion: kind });
    const piece = directions[1].concepts[1];
    assert.equal(piece.critique, fitNote(kind, piece.values));
    assert.match(fitNote(kind, parameters(kind, edits)), expected);
    if (kind === "stand") assert.doesNotMatch(piece.reason, /°/);
  }
});

test("unavailable fit checks omit misleading values during edits", () => {
  for (const kind of [
    "stand",
    "figurine",
    "token",
    "tray",
    "dock",
    "fieldkit",
    "spool",
    "caddy",
    "capsule",
  ]) {
    for (const bad of [null, {}, undefined, "", 0, NaN, Infinity]) {
      const values = Object.fromEntries(
        Object.keys(parameters(kind)).map((k) => [k, bad]),
      );
      assert.equal(fitNote(kind, values, [null, {}]), "");
      assert.equal(fitNote(kind, bad, null), "");
    }
  }
  assert.equal(fitNote("crest", parameters("crest")), "");
  assert.equal(fitNote("__proto__", {}), "");
  assert.equal(fitNote("stand", { ...parameters("stand"), angle: 13 }), "");
  assert.equal(fitNote("token", parameters("token"), [{ kind: "tray" }]), "");
  assert.equal(
    fitNote("figurine", { ...parameters("figurine"), height: 0 }),
    "",
  );
});

test("wide artwork stays within the width limit without silently shrinking a requested standee", async () => {
  const wide = new Uint8Array(mask.length);
  for (let y = 76; y < 116; y++) wide.fill(255, 192 * y + 16, 192 * y + 176);
  const plan = (goal) =>
    localPlan(sample, { mask: wide, gameArt: true, goal }).directions[0];
  const pair = plan("Display");
  const standee = pair.concepts[0];
  assert.equal(standee.values.height, 36);
  assert.equal(standee.values.depth, 24);
  assert.match(pair.critique, /36 mm.*145 mm/);
  const exact = plan("Standee height 36.25 mm").concepts[0];
  assert.equal(exact.values.height, 36.25);
  const result = await buildModel({ ...exact, art: wide });
  assert.equal(result.values.height, 36.25);
  assert.equal(result.parts[0].dimensions[0], 159); // 145 mm cutout + 14 mm plinth margin.
  assert.throws(
    () => plan("Standee height 36.251 mm"),
    /145 mm.*36\.25 mm.*crop/,
  );
  wide.fill(0, 192 * 114);
  assert.throws(() => plan("Compact"), /35 mm.*Crop.*145 mm/);
});

test("invalid inputs and out-of-range named measurements stop planning before construction", () => {
  for (const change of [
    { mask: new Uint8Array(30) },
    { mask: new Uint8Array(mask.length) },
    {
      mask: Uint8Array.from(mask, (_, i) =>
        i % 4 === 0 && Math.floor(i / 192) % 4 === 0 ? 255 : 0,
      ),
    },
    { goal: "x".repeat(1001) },
    { brief: "x".repeat(8001) },
    { goal: null },
    { goal: "https://example.invalid/" },
    { seed: 1000001 },
    { seed: -1 },
    { companion: "tag" },
    { companion: "__proto__" },
    { gameArt: true, subject: "x".repeat(81) },
    { goal: "Case slot 47 mm" },
    { goal: "Tilt 12°" },
    { companion: "fieldkit", goal: "Pencil length 350 mm" },
  ])
    assert.throws(() => localPlan(sample, { mask, ...change }));
});

test("both practical plans build with the offline worker from generated artwork", async () => {
  const projects = [
    [
      { title: "Chest Quest", domain: "games" },
      { gameArt: true, subject: "Sunward Key" },
    ],
    [
      { title: "Cloud Trail", domain: "trails" },
      { goal: "Rugged and rounded" },
    ],
  ];
  for (const [project, settings] of projects) {
    const { directions } = localPlan(project, { mask, ...settings });
    for (const pair of directions) {
      const { concepts } = reviewDesigns(JSON.stringify(pair));
      for (const c of concepts) {
        const model = await buildModel({ ...c, art: mask });
        assert.deepEqual(model.values, c.values);
        assert.deepEqual(model.outline, c.outline);
        assert.ok(
          model.parts.length && model.parts.every((part) => part.volume > 0),
        );
        assert.ok(model.glb.length > 0);
      }
    }
  }
});
