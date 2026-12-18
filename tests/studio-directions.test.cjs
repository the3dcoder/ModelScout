const test = require("node:test");
const assert = require("node:assert/strict");
const { creativeDirections } = require("../app/studio/directions.cjs");
const {
  designs,
  parameters,
  normalizeOutline,
  pairs,
} = require("../app/studio/designs.cjs");
const {
  generateConcepts,
  reviewConcept,
  reviewDesigns,
} = require("../app/studio/providers.cjs");
const { collection } = require("./studio-fixtures.cjs");

const project = {
  title: "Field Notes",
  domain: "trails",
  colors: ["#136657", "#f59959"],
  workflows: ["waypoint navigation", "field logbook"],
  source: "PrivateSource",
  candidates: [{ data: "PrivateArtwork" }],
};
const signal = new AbortController().signal;
const mask = new Uint8Array(192 * 192);
for (let y = 27; y < 166; y++)
  for (let x = 96 - (y - 27) / 2; x <= 96 + (y - 27) / 2; x++)
    mask[y * 192 + Math.round(x)] = 255;

test("creative directions translate local artwork, app cues and color into three coordinated printable pairs", () => {
  const cards = creativeDirections(project, { mask });
  assert.deepEqual(
    cards,
    creativeDirections(structuredClone(project), {
      mask: mask.slice(),
      seed: 0,
    }),
  );
  assert.equal(cards.length, 3);
  assert.equal(new Set(cards.map((c) => c.id)).size, 3);
  assert.equal(new Set(cards.map((c) => c.name)).size, 3);
  assert.equal(
    new Set(cards.map((c) => JSON.stringify(c.concepts[0].outline))).size,
    3,
  );
  assert.deepEqual(cards[0].palette, project.colors);
  assert.doesNotMatch(JSON.stringify(cards), /PrivateSource|PrivateArtwork/);
  for (const [i, card] of cards.entries()) {
    assert.equal(card.seed, 0);
    assert.ok(card.description && card.summary);
    assert.deepEqual(card.sources, []);
    assert.deepEqual(
      card.concepts.map((c) => c.kind),
      ["crest", i === 1 ? "capsule" : "caddy"],
    );
    assert.deepEqual(
      card.concepts.map((c) => c.color),
      card.palette,
    );
    const [crest, object] = card.concepts;
    assert.match(crest.reason, /Field Notes/);
    assert.match(object.reason, /logbook|waypoint/i);
    assert.match(crest.critique, /cord|eyelet/i);
    if (i === 1) {
      assert.equal(object.outline, undefined);
      assert.match(object.critique, /cap|gap/i);
      assert.match(card.description, /capsule/i);
    } else {
      assert.match(object.critique, /pen|bore/i);
      assert.deepEqual(crest.outline, object.outline);
      assert.notEqual(crest.outline, object.outline);
    }
    const checked = reviewDesigns(JSON.stringify(card));
    assert.equal(checked.concepts.length, 2);
    assert.deepEqual(checked.concepts[1].outline, object.outline);
  }
});
test("outline variation comes from the mask, app type, workflows and seed independently", () => {
  const closeColors = creativeDirections({
    ...project,
    colors: ["#136657", "#136557", "#f59959"],
  });
  assert.deepEqual(closeColors[0].palette, project.colors);
  const shapes = (p, opts) =>
    creativeDirections(p, opts).map((c) => c.concepts[0].outline);
  const base = shapes(project, { mask });
  assert.notDeepEqual(
    shapes(project, { mask: mask.slice().reverse() })[0],
    base[0],
  );
  assert.notDeepEqual(
    shapes({ ...project, domain: "fitness" }, { mask })[1],
    base[1],
  );
  assert.notDeepEqual(
    shapes({ ...project, workflows: ["collectible trackables"] }, { mask })[2],
    base[2],
  );
  const next = shapes(project, { mask, seed: 1 });
  base.forEach((outline, i) => assert.notDeepEqual(outline, next[i]));
  assert.throws(
    () => creativeDirections(project, { seed: -1 }),
    /seed|variant/i,
  );
  assert.throws(
    () => creativeDirections(project, { mask: new Uint8Array(1) }),
    /art|mask/i,
  );
  assert.deepEqual(
    shapes(project),
    shapes(project, { mask: new Uint8Array(mask.length) }),
  );
});

test("all app types and a range of variants keep the center clear and dimensions editable", () => {
  const themes = new Set();
  for (const domain of Object.keys(pairs)) {
    for (let seed = 0; seed < 24; seed++) {
      const cards = creativeDirections(
        { title: "Example", domain },
        { seed, mask: seed % 2 ? mask : undefined },
      );
      themes.add(cards[1].name);
      const functional = cards[1].concepts[1];
      assert.equal(functional.kind, pairs[domain][1]);
      assert.equal(functional.outline, undefined);
      assert.ok(functional.critique.length > 20);
      if (domain === "fitness") {
        assert.equal(functional.values.angle, 10);
        assert.match(functional.reason, /camera/i);
      }
      for (const card of cards) {
        assert.equal(card.seed, seed);
        for (const c of card.concepts) {
          const concept = reviewConcept(c);
          if (c.kind === "crest" || c.kind === "caddy")
            assert.deepEqual(normalizeOutline(concept.outline), c.outline);
          assert.deepEqual(parameters(c.kind, c.values), c.values);
          assert.deepEqual(
            Object.keys(c.values),
            Object.keys(designs[c.kind].fields),
          );
        }
      }
    }
  }
  assert.ok(themes.size >= Object.keys(pairs).length);
});

test("one saved concept can be restored without provenance, preview data or provider-only copy", () => {
  const token = collection.concepts[0];
  const safe = reviewConcept({
    ...token,
    reason: null,
    critique: null,
    sculpt: undefined,
    mark: null,
    model: { id: "private" },
    source: "private",
  });
  assert.equal(safe.kind, "token");
  assert.ok(safe.reason && safe.critique && safe.sculpt);
  assert.equal(safe.mark, undefined);
  assert.doesNotMatch(JSON.stringify(safe), /private/);
  const crest = creativeDirections(project, { mask })[0].concepts[0];
  assert.equal(reviewConcept({ ...crest, outline: [] }).outline, undefined);
  for (const [kind, design] of Object.entries(designs)) {
    const piece = reviewConcept({ ...token, values: {}, kind, mark: null });
    assert.deepEqual(Object.keys(piece.values), Object.keys(design.fields));
    assert.equal(piece.outline, undefined);
  }
  assert.deepEqual(
    reviewConcept({ ...crest, outline: crest.outline.slice().reverse() })
      .outline,
    crest.outline,
  );
  for (const bad of [
    { ...token, outline: crest.outline },
    {
      ...crest,
      outline: [
        [1, 2],
        [2, 3],
      ],
    },
    {
      ...crest,
      outline: [
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [6, 7],
      ],
    },
    { ...crest, mark: {} },
    { ...crest, color: ["#126633"] },
    { ...crest, values: { width: 999 } },
    { ...crest, kind: "constructor" },
  ])
    assert.throws(() => reviewConcept(bad));
  assert.throws(() =>
    reviewDesigns(
      JSON.stringify({
        ...collection,
        concepts: [safe, { ...collection.concepts[1], reason: null }],
      }),
    ),
  );
});

test("refinement validates before any service call and sends only approved shape data to the design pass", async () => {
  const card = creativeDirections(project, { mask })[2];
  const revision = {
    ...card.concepts[1],
    title: "PrivateTitle",
    reason: "PrivateReason",
    sculpt: "PrivatePrompt",
    mark: [
      [
        [11.123, 20],
        [40, 11],
        [56, 86],
      ],
    ],
    metadata: "PrivateMetadata",
    model: { path: "PrivatePath" },
    brief: "PrivateBrief",
    key: "PrivateKey",
  };
  const request = {
    provider: "openai",
    brief: "Make the wells wider.",
    search: true,
    revision,
  };
  const calls = [];
  const pass = async (input) => {
    calls.push(input);
    return {
      body: input.search ? "Measured references" : JSON.stringify(card),
    };
  };
  await assert.rejects(
    generateConcepts(
      { ...request, revision: { ...revision, outline: [1, 2] } },
      { signal, pass },
    ),
  );
  assert.equal(calls.length, 0);
  const result = await generateConcepts(request, { signal, pass });
  assert.equal(calls.length, 2);
  assert.doesNotMatch(calls[0].prompt, /caddy|outline|Private/);
  assert.doesNotMatch(calls[1].prompt, /Private|11\.123/);
  assert.ok(calls[1].prompt.includes(JSON.stringify(revision.values)));
  assert.ok(calls[1].prompt.includes(JSON.stringify(revision.outline)));
  assert.match(calls[1].prompt, /refine/i);
  assert.equal(calls[1].image, undefined);
  assert.deepEqual(result.concepts[1].outline, revision.outline);
  await assert.rejects(
    generateConcepts(
      { ...request, search: false },
      { signal, pass: async () => ({ body: JSON.stringify(collection) }) },
    ),
    /refin|family/i,
  );
});

test("both API schemas constrain outlines to the new families and accept the original eight without extra fields", async (t) => {
  const calls = [];
  t.mock.method(global, "fetch", async (_url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const text = JSON.stringify(collection);
    return Response.json(
      body.messages
        ? { content: [{ type: "text", text }] }
        : { output: [{ content: [{ type: "output_text", text }] }] },
    );
  });
  for (const provider of ["openai", "claude"]) {
    const result = await generateConcepts(
      { provider, brief: "Fictional project" },
      { key: "fixture-only", signal },
    );
    assert.deepEqual(
      result.concepts.map((c) => c.kind),
      ["token", "capsule"],
    );
  }
  assert.equal(calls.length, 2);
  for (const body of calls) {
    const schema = (body.text || body.output_config).format.schema;
    const branches = schema.properties.concepts.items.anyOf;
    assert.deepEqual(
      branches.map((b) => b.properties.kind.enum[0]),
      Object.keys(designs),
    );
    for (const branch of branches) {
      const kind = branch.properties.kind.enum[0];
      assert.equal(
        Object.hasOwn(branch.properties, "outline"),
        ["crest", "caddy"].includes(kind),
      );
      assert.deepEqual(branch.required, Object.keys(branch.properties));
    }
  }
});
