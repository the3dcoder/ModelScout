const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const childProcess = require("node:child_process");
const { fixture } = require("./helpers.cjs");
const { image } = require("./studio-fixtures.cjs");
const {
  generatePlan,
  planSettings,
  reviewConcept,
} = require("../app/studio/providers.cjs");
const { pairs, parameters } = require("../app/studio/designs.cjs");
const { buildModel } = require("../app/studio/models.cjs");

const signal = new AbortController().signal;
const key = "fixture-service-key";
const request = {
  provider: "openai",
  brief: "Fictional app Clear Tempo tracks timed exercise intervals.",
  goal: "Give workshop coaches a useful filming and desk set.",
};
const context = { domain: "fitness", key, signal };
const reference = "https://example.org/accessories";
const signed = "https://assets.meshy.ai/SecretScene.glb?X-Amz-Signature=hidden";
const privateMarker =
  /Private|fixture-service-key|SecretScene|[=/]hidden|sk-test1234567890/i;

const { collection } = require("./studio-plan-fixture.cjs");
function planPass(companion, figurine) {
  return async ({ format }) => ({
    body: JSON.stringify(
      collection(format.name === "collection_refinement", companion, figurine),
    ),
  });
}
function response(provider, text, cited = false) {
  const urls = [
    reference,
    signed,
    "https://127.0.0.1/hidden",
    "https://example.org/?token=hidden",
  ];
  return provider === "claude"
    ? {
        stop_reason: "end_turn",
        content: [
          {
            type: "text",
            text,
            citations: cited
              ? urls.map((url) => ({ type: "web_search_result_location", url }))
              : [],
          },
        ],
      }
    : {
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text,
                annotations: cited
                  ? urls.map((url) => ({
                      type: "url_citation",
                      url,
                      end_index: 11,
                    }))
                  : [],
              },
            ],
          },
        ],
      };
}

test("guided prompts send only the reviewed fields to their approved stage on either API", async (t) => {
  const png = image(192);
  const calls = [];
  t.mock.method(global, "fetch", async (url, init) => {
    const body = JSON.parse(init.body);
    const provider = body.messages ? "claude" : "openai";
    const step = calls.length % 3;
    calls.push({ url, body, redirect: init.redirect });
    const text =
      step === 0
        ? "Check fit. " + signed + " " + key
        : JSON.stringify(collection(step === 2, "tray", true));
    return Response.json(response(provider, text, step === 0));
  });
  for (const provider of ["openai", "claude"]) {
    const stages = [];
    const result = await generatePlan(
      {
        ...request,
        provider,
        model: "test-1",
        search: true,
        image: png,
        subject: "Orchid scout",
        revision: { title: "PrivateRevision" },
        path: "PrivateFolder",
        source: "PrivateArtifact",
        prompt: "PrivatePrompt",
        profile: "PrivateProfile",
      },
      {
        ...context,
        domain: "games",
        gameArt: true,
        onStage: (s) => stages.push(s),
      },
    );
    assert.deepEqual(stages, ["research", "draft", "refine"]);
    assert.equal(result.provider, provider);
    assert.equal(result.model, "test-1");
    assert.equal(result.goal, request.goal);
    assert.deepEqual(result.sources, [reference]);
    assert.deepEqual(
      result.researchSegments.filter((s) => s.url).map((s) => s.url),
      [reference],
    );
    assert.equal(result.researchWarning, "");
    assert.equal(result.draftSummary, collection(false).summary);
    assert.equal(result.summary, collection(true).summary);
    assert.doesNotMatch(JSON.stringify(result), privateMarker);
    for (const [step, { url, body, redirect }] of calls.slice(-3).entries()) {
      assert.equal(redirect, "error");
      assert.equal(
        url,
        provider === "claude"
          ? "https://api.anthropic.com/v1/messages"
          : "https://api.openai.com/v1/responses",
      );
      assert.equal(body.model, "test-1");
      const content = (body.input || body.messages)[0].content;
      const prompt = content[0].text;
      assert.ok(
        prompt.includes(request.brief) && prompt.includes(request.goal),
      );
      assert.doesNotMatch(JSON.stringify(body), privateMarker);
      assert.equal(content.length, step === 1 ? 2 : 1);
      if (step === 1)
        assert.equal(
          content[1].image_url ||
            "data:image/png;base64," + content[1].source.data,
          png,
        );
      const format = (body.output_config || body.text)?.format;
      if (step === 0) {
        assert.equal(format, undefined);
        assert.equal(body.tools.length, 1);
        assert.doesNotMatch(prompt, /Orchid scout|figurine|tray|crest|games/);
        continue;
      }
      assert.equal(body.tools, undefined);
      assert.match(prompt, /Orchid scout/);
      assert.match(prompt, /Check fit/);
      assert.equal(prompt.includes("Tempo arc"), step === 2);
      if (step === 2) assert.match(prompt, /independently critique/i);
      assert.equal(format.type, "json_schema");
      const root = format.schema;
      assert.equal(root.additionalProperties, false);
      assert.deepEqual(root.required, [
        "summary",
        "contour",
        "project",
        "radial",
      ]);
      assert.equal(
        root.properties.contour.required.includes("critique"),
        step === 2,
      );
      const fields = root.properties.contour.properties.promo.properties.values;
      assert.deepEqual(fields.required, Object.keys(parameters("figurine")));
      assert.ok(
        root.properties.project.properties.companion.properties.values.required.includes(
          "wall",
        ),
      );
      if (provider === "openai") {
        assert.equal(format.strict, true);
        assert.equal(body.store, false);
      }
    }
    const standee = result.directions[0].concepts[0];
    assert.equal(standee.kind, "figurine");
    assert.equal(standee.outline, undefined);
    assert.deepEqual(
      result.directions.map((d) => d.concepts.map((c) => c.kind)),
      [
        ["figurine", "caddy"],
        ["crest", "tray"],
        ["token", "caddy"],
      ],
    );
    assert.equal(result.directions[2].concepts[0].outline, undefined);
    assert.match(
      standee.sculpt,
      /three-dimensional.*Orchid scout.*game display/,
    );
  }
  assert.equal(calls.length, 6);
});

test("a standee and tray require a dimensional improvement without an unused outline", async () => {
  const input = { ...request, subject: "Clockwork star" };
  const options = { ...context, gameArt: true };
  const result = await generatePlan(input, {
    ...options,
    pass: planPass("stand", true),
  });
  assert.deepEqual(
    result.directions.map((d) => d.concepts.map((c) => c.kind)),
    [
      ["figurine", "tray"],
      ["crest", "stand"],
      ["token", "caddy"],
    ],
  );
  for (const c of result.directions[0].concepts)
    assert.equal(c.outline, undefined);
  const draft = collection(false, "stand", true);
  const refined = collection(true, "stand", true);
  const pass = async ({ format }) => {
    assert.equal(format.schema.properties.contour.properties.radii, undefined);
    return {
      body: JSON.stringify(
        format.name === "collection_draft" ? draft : refined,
      ),
    };
  };
  refined.contour = { ...draft.contour, critique: "Different color." };
  await assert.rejects(
    generatePlan(input, { ...options, pass }),
    /revise the geometry/,
  );
  draft.contour.radii = draft.project.radii;
  await assert.rejects(
    generatePlan(input, { ...options, pass }),
    /unexpected collection fields/,
  );
});

test("a validated refinement builds six local solids, preserving the draft for owner review", async () => {
  const result = await generatePlan(request, { ...context, pass: planPass() });
  const art = new Uint8Array(192 * 192);
  for (let y = 37; y < 152; y++) art.fill(255, y * 192 + 60, y * 192 + 126);
  assert.equal(result.directions.length, 3);
  assert.equal(new Set(result.directions.map((d) => d.name)).size, 3);
  assert.equal(
    new Set(result.directions.map((d) => JSON.stringify(d.concepts[0].outline)))
      .size,
    3,
  );
  for (const [i, direction] of result.directions.entries()) {
    const draft = result.draft[i];
    assert.equal(draft.critique, undefined);
    assert.match(direction.critique, /1\.2 to 1\.4/);
    assert.deepEqual(
      direction.concepts.map((c) => c.kind),
      ["crest", i === 1 ? "stand" : "caddy"],
    );
    assert.deepEqual(
      direction.concepts.map((c) => c.color),
      direction.palette,
    );
    if (i !== 1) {
      const [crest, caddy] = direction.concepts;
      assert.deepEqual(crest.outline, caddy.outline);
      assert.notEqual(crest.outline, caddy.outline);
    }
    for (const [j, concept] of direction.concepts.entries()) {
      assert.equal(draft.concepts[j].values.relief, 1.2);
      assert.equal(concept.values.relief, 1.4);
      assert.deepEqual(reviewConcept(concept), concept);
      const model = await buildModel({ ...concept, art }, signal);
      assert.deepEqual(model.values, concept.values);
      assert.ok(
        model.glb.length &&
          model.parts.length &&
          model.parts.every((p) => p.volume > 0 && p.triangles > 0),
      );
    }
  }
});

test("trusted categories choose the project pair, stale subjects and non-boolean search settings stay local", async () => {
  for (const domain of Object.keys(pairs)) {
    const companion = pairs[domain][1];
    const calls = [];
    const result = await generatePlan(
      {
        ...request,
        search: "true",
        subject: "PrivateSubject",
        companion: "PrivateOverride",
      },
      {
        ...context,
        domain,
        pass: async (input) => {
          calls.push(input);
          assert.equal(input.search, false);
          assert.equal(input.image, undefined);
          assert.doesNotMatch(input.prompt, privateMarker);
          return planPass(companion)(input);
        },
      },
    );
    assert.equal(calls.length, 2);
    assert.equal(result.directions[1].concepts[1].kind, companion);
    assert.deepEqual(result.sources, []);
    assert.deepEqual(result.researchSegments, []);
    assert.equal(result.researchWarning, "");
  }
  const kit = await generatePlan(request, {
    ...context,
    domain: "trails",
    companion: "fieldkit",
    pass: planPass("fieldkit"),
  });
  assert.equal(kit.directions[1].concepts[1].kind, "fieldkit");
  assert.equal(kit.directions[1].concepts[1].values.pencilLength, 95);
  assert.deepEqual(planSettings({}, context), {
    goal: "",
    companion: "stand",
    subject: "",
    figurine: false,
  });
});

test("preflight rejects unsafe goals, subjects, artwork, models and families before optional research", async () => {
  let calls = 0;
  for (const [input, extra] of [
    [{ goal: "x".repeat(1001) }],
    [{ goal: "file:///PrivateFolder" }],
    [{ goal: "Bearer sk-test1234567890" }],
    [{ goal: "\u0000" }],
    [{ goal: { text: "Private" } }],
    [{ subject: "x".repeat(81) }, { gameArt: true }],
    [{ subject: "<script>Private</script>" }, { gameArt: true }],
    [{ brief: "" }],
    [{ model: "../Private" }],
    [{ image: "data:image/png;base64,bad" }],
    [{ provider: "constructor" }],
    [{}, { companion: "plate" }],
    [{}, { companion: "constructor" }],
    [{}, { domain: "toString" }],
  ]) {
    await assert.rejects(
      generatePlan(
        { ...request, search: true, ...input },
        {
          ...context,
          ...extra,
          pass: async () => {
            calls++;
          },
        },
      ),
      (e) => {
        assert.doesNotMatch(e.message, privateMarker);
        return true;
      },
    );
  }
  assert.equal(calls, 0);
});

test("invalid drafts cannot become review prompts, authorize source links or run code", async () => {
  let calls = 0;
  const invalid = [
    () => "{Invalid Private",
    () => "x".repeat(42001),
    () => JSON.stringify(collection(false)) + " Private",
    (d) => ({ ...d, sources: [reference] }),
    (d) => ({ ...d, radial: null }),
    (d) => {
      d.project.promo.values.width = 999;
    },
    (d) => {
      d.project.companion.values.angle = 17;
    },
    (d) => {
      d.project.companion.values = {};
    },
    (d) => {
      d.contour.promo.kind = "plate";
    },
    (d) => {
      d.contour.promo.color = "#fff";
    },
    (d) => {
      d.contour.promo.title = key;
    },
    (d) => {
      d.contour.name = "Direction A";
    },
    (d) => {
      d.contour.name = "x".repeat(61);
    },
    (d) => {
      d.radial.name = "  tempo-ARC ";
    },
    (d) => {
      d.radial.radii = [30, 45];
    },
    (d) => {
      d.contour.radii[1] = "33";
    },
    (d) => {
      d.contour.radii[3] = 29;
    },
    (d) => {
      d.project.radii = d.radial.radii.map((n) => n * 0.98);
    },
    (d) => {
      d.contour.sculpt = "javascript:Private";
    },
    (d) => {
      d.project.description = signed;
    },
    (d) => {
      d.project.promo.reason = "<iframe src='Private'></iframe>";
    },
    (d) => {
      d.summary = "x".repeat(421);
    },
    (d) => {
      d.radial.companion.critique = "";
    },
  ];
  for (const modify of invalid) {
    const draft = collection(false);
    const changed = modify(draft) ?? draft;
    const body =
      typeof changed === "string" ? changed : JSON.stringify(changed);
    await assert.rejects(
      generatePlan(request, {
        ...context,
        pass: async () => {
          calls++;
          return { body };
        },
      }),
      (e) => {
        assert.doesNotMatch(e.message, privateMarker);
        return true;
      },
    );
  }
  assert.equal(calls, invalid.length);
});

test("the reviewer must critique and revise all three pairs, with no automatic retries", async () => {
  for (const modify of [
    (d) => {
      d.project.critique = " ";
    },
    (d) => {
      d.project.critique = "x".repeat(361);
    },
    (d) => {
      d.project.promo.values = {};
    },
    (d) => {
      d.radial.critique = reference;
    },
    (d) => {
      d.project.promo.values.relief = 1.2;
      d.project.companion.values.relief = 1.2;
      d.project.promo.color = "#c6a732";
    },
  ]) {
    const refined = collection(true);
    modify(refined);
    let calls = 0;
    await assert.rejects(
      generatePlan(request, {
        ...context,
        pass: async () => ({
          body: JSON.stringify(calls++ ? refined : collection(false)),
        }),
      }),
    );
    assert.equal(calls, 2);
  }
});

test("cancellation at every stage blocks subsequent calls and discards late completion", async () => {
  for (let stop = 0; stop <= 3; stop++) {
    const controller = new AbortController();
    if (!stop) controller.abort(new Error("Private"));
    let calls = 0;
    await assert.rejects(
      generatePlan(
        { ...request, search: true },
        {
          ...context,
          signal: controller.signal,
          pass: async (input) => {
            if (++calls === stop) controller.abort(new Error("Private"));
            return input.search
              ? { body: "Start with a physical trial." }
              : planPass()(input);
          },
        },
      ),
      /cancelled/i,
    );
    assert.equal(calls, stop);
  }
});

test("a refusal in any phase stops before another charge and keeps the raw message private", async (t) => {
  const queue = [];
  const fetch = t.mock.method(global, "fetch", async () =>
    Response.json(queue.shift()),
  );
  for (const stop of [0, 1, 2]) {
    if (stop > 0) queue.push(response("openai", "Inspect clearances."));
    if (stop > 1)
      queue.push(response("openai", JSON.stringify(collection(false))));
    queue.push({
      output: [{ content: [{ type: "refusal", refusal: "Private" }] }],
    });
    await assert.rejects(
      generatePlan({ ...request, search: true }, context),
      (e) => {
        assert.doesNotMatch(e.message, privateMarker);
        return /declined/.test(e.message);
      },
    );
  }
  assert.equal(fetch.mock.callCount(), 6);
});

test("Codex uses independent read-only turns and never stages artwork in the reviewer's workspace", async (t) => {
  const userData = path.join(await fixture("studio-passes-cli"), "profile");
  const calls = [];
  t.mock.method(childProcess, "execFile", (_command, args, options, done) => ({
    stdin: {
      on() {},
      end(prompt) {
        const step = calls.length;
        calls.push({
          args,
          options,
          prompt,
          files: fs.readdirSync(options.cwd),
        });
        const text = step
          ? JSON.stringify(collection(step === 2))
          : "Measure first. " + reference;
        const events = [
          { type: "item.completed", item: { type: "agent_message", text } },
          { type: "turn.completed" },
        ];
        queueMicrotask(() =>
          done(
            null,
            events.map((e) => JSON.stringify(e)).join("\n"),
            "Private",
          ),
        );
      },
    },
  }));
  const result = await generatePlan(
    { ...request, provider: "codex", search: true, image: image(192) },
    { signal, userData, domain: "fitness" },
  );
  assert.equal(calls.length, 3);
  const [research, draft, review] = calls;
  for (const { args, options } of calls) {
    assert.equal(options.shell, undefined);
    assert.ok(args.includes("read-only") && args.includes("--ephemeral"));
    assert.equal(path.dirname(options.cwd), userData);
  }
  assert.ok(research.args.includes('web_search="live"'));
  assert.deepEqual(research.files, []);
  assert.ok(!research.args.includes("--image"));
  assert.ok(draft.args.includes("--image"));
  assert.ok(!review.args.includes("--image"));
  assert.notEqual(draft.options.cwd, review.options.cwd);
  assert.deepEqual(review.files, ["design-schema.json"]);
  for (const call of [draft, review]) {
    assert.ok(call.args.includes('web_search="disabled"'));
    const schema = call.args[call.args.indexOf("--output-schema") + 1];
    assert.equal(
      JSON.parse(
        fs.readFileSync(schema, "utf8"),
      ).properties.radial.required.includes("critique"),
      call === review,
    );
  }
  assert.match(result.researchWarning, /citation/i);
  assert.deepEqual(result.sources, [reference]);
  assert.doesNotMatch(JSON.stringify(result), privateMarker);
});
