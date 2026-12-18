const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const childProcess = require("node:child_process");
const { fixture } = require("./helpers.cjs");
const { collection } = require("./studio-fixtures.cjs");
const {
  generateConcepts,
  reviewRender,
} = require("../app/studio/providers.cjs");
const { meshyTask, downloadGlb } = require("../app/studio/meshy.cjs");

const signal = new AbortController().signal;
const key = "fixture-secret-credential";
const signed = "https://assets.meshy.ai/demo.glb?X-Amz-Signature=hidden";
const detail = key + " " + signed + " README.Local";
const id = "demo-task-123";
const image =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=";
const noLeaks = (value) =>
  assert.doesNotMatch(
    value,
    /fixture-secret-credential|hidden|README\.Local|X-Amz-Signature|api_key=|assets\.meshy/i,
  );
const fail = (pattern, code) => (error) => {
  noLeaks(error.message);
  assert.match(error.message, pattern);
  if (code) assert.equal(error.code, code);
  return true;
};
function intercept(t) {
  const queue = [];
  const calls = t.mock.method(global, "fetch", async (_url, init) => {
    assert.equal(init.redirect, "error");
    const next = queue.shift();
    if (next instanceof Error) throw next;
    if (next === undefined) throw new Error("Unexpected request.");
    return next instanceof Response ? next : Response.json(next);
  });
  return { queue, count: () => calls.mock.callCount() };
}
const request = (provider) => ({
  provider,
  brief: "Fictional project",
  search: false,
});
const generated = (provider) =>
  provider === "claude"
    ? {
        stop_reason: "end_turn",
        content: [{ type: "text", text: JSON.stringify(collection) }],
      }
    : {
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              { type: "output_text", text: JSON.stringify(collection) },
            ],
          },
        ],
      };

test("refusals, partial designs and paused research never start another pass", async (t) => {
  const { queue, count } = intercept(t);
  const cases = [
    [
      "openai",
      { output: [{ content: [{ type: "refusal", refusal: detail }] }] },
      /declined|refus/i,
    ],
    [
      "openai",
      {
        ...generated("openai"),
        status: "incomplete",
        incomplete_details: { reason: "max_output_tokens" },
      },
      /truncat|shorter|length/i,
    ],
    [
      "openai",
      {
        ...generated("openai"),
        status: "incomplete",
        incomplete_details: { reason: "content_filter" },
      },
      /declined|refus|filtered/i,
    ],
    [
      "openai",
      {
        status: "failed",
        error: { code: "rate_limit_exceeded", message: detail },
      },
      /limit/i,
    ],
    [
      "claude",
      { ...generated("claude"), stop_reason: "refusal" },
      /declined|refus/i,
    ],
    [
      "claude",
      { ...generated("claude"), stop_reason: "max_tokens" },
      /truncat|shorter|length/i,
    ],
    [
      "claude",
      { ...generated("claude"), stop_reason: "model_context_window_exceeded" },
      /shorter|length/i,
    ],
    [
      "claude",
      { ...generated("claude"), stop_reason: "pause_turn" },
      /pause|finish/i,
    ],
    [
      "claude",
      {
        content: [
          {
            type: "web_search_tool_result",
            content: {
              type: "web_search_tool_result_error",
              error_code: "max_uses_exceeded",
            },
          },
        ],
      },
      /web search/i,
    ],
  ];
  for (const [provider, reply, reason] of cases) {
    queue.push(reply);
    await assert.rejects(
      generateConcepts({ ...request(provider), search: true }, { key, signal }),
      fail(reason),
    );
  }
  assert.equal(count(), cases.length);
});

test("HTTP failures distinguish billing from throttling without echoing payloads or retrying", async (t) => {
  const { queue, count } = intercept(t);
  const cases = [
    ["openai", 401, {}, /key/i],
    ["openai", 429, { code: "insufficient_quota" }, /billing|credits/i],
    ["openai", 429, { code: "project_spend_limit_exceeded" }, /billing|spend/i],
    ["openai", 429, { code: "credit_balance_exhausted" }, /billing|credits/i],
    ["openai", 429, { code: "rate_limit_exceeded" }, /17 seconds/i],
    [
      "claude",
      429,
      {
        type: "rate_limit_error",
        details: { error_code: "enforced_spend_limit_reached" },
      },
      /billing|spend/i,
    ],
    ["claude", 529, { type: "overloaded_error" }, /busy|overload/i],
  ];
  for (const [provider, status, fields, pattern] of cases) {
    queue.push(
      Response.json(
        { error: { ...fields, message: detail } },
        { status, headers: { "Retry-After": "17" } },
      ),
    );
    await assert.rejects(
      reviewRender({ ...request(provider), image }, { key, signal }),
      fail(pattern),
    );
  }
  queue.push(new Response("[" + detail), new Error(detail));
  await assert.rejects(
    reviewRender({ ...request("openai"), image }, { key, signal }),
    fail(/invalid|unreadable|read/i),
  );
  await assert.rejects(
    reviewRender({ ...request("claude"), image }, { key, signal }),
    fail(/connection|network|reach/i),
  );
  assert.equal(count(), cases.length + 2);
});

test("web research uses native inline citations and flags missing, unsafe or failed search results", async (t) => {
  const { queue, count } = intercept(t);
  const url = "https://example.org/doc";
  const research = async (provider, reply) => {
    queue.push(reply, generated(provider));
    return generateConcepts(
      { ...request(provider), search: true },
      { key, signal },
    );
  };
  const result = await research("openai", {
    output: [
      { type: "web_search_call", status: "completed" },
      {
        content: [
          {
            type: "output_text",
            text: "Measure first. Then print.",
            annotations: [
              { type: "url_citation", url, start_index: 0, end_index: 14 },
              { type: "url_citation", url: signed },
              { type: "url_citation", url: "https://hidden@example.org/page" },
              {
                type: "url_citation",
                url: "https://example.org/file?api_key=hidden",
              },
              { type: "url_citation", url: "https://127.0.0.1/hidden" },
            ],
          },
        ],
      },
    ],
  });
  assert.deepEqual(
    result.researchSegments.filter((s) => s.url).map((s) => s.url),
    [url],
  );
  assert.equal(result.researchSegments[0].text, "Measure first.");
  assert.ok(result.sources.includes(url));
  noLeaks(JSON.stringify(result));
  const claude = await research("claude", {
    content: [
      {
        type: "text",
        text: "Try this.",
        citations: [{ type: "web_search_result_location", url }],
      },
    ],
  });
  assert.equal(claude.researchWarning, "");
  assert.equal(claude.researchSegments.find((s) => s.url).url, url);
  const missing = await research("openai", {
    output: [
      {
        content: [
          { type: "output_text", text: "Research without links. " + signed },
        ],
      },
    ],
  });
  assert.match(missing.researchWarning, /citation/i);
  noLeaks(JSON.stringify(missing));
  const unavailable = await research("claude", {
    content: [
      {
        type: "web_search_tool_result",
        content: {
          type: "web_search_tool_result_error",
          error_code: "max_uses_exceeded",
        },
      },
      { type: "text", text: "No more search." },
    ],
  });
  assert.match(unavailable.researchWarning, /web search/i);
  queue.push(generated("openai"));
  const off = await generateConcepts(request("openai"), { key, signal });
  assert.deepEqual(off.sources, []);
  assert.equal(off.researchWarning, "");
  assert.deepEqual(off.researchSegments, []);
  assert.equal(count(), 9);
});

test("render reviews accept either framing in one image without search or generation", async () => {
  let calls = 0;
  const pass = async (input) => {
    calls++;
    assert.equal(input.review, true);
    assert.equal(input.search, false);
    assert.equal(input.image, image);
    assert.match(
      input.prompt,
      /a single view or a labeled sheet of four views/,
    );
    return { body: "Check the stand foot. " + signed };
  };
  const review = await reviewRender(
    { ...request("openai"), image },
    { signal, key, pass },
  );
  assert.equal(calls, 1);
  assert.match(review.feedback, /stand foot/);
  noLeaks(JSON.stringify(review));
});

test("clean successful output before displaying references or reusing sculpt prompts", async (t) => {
  const { queue, count } = intercept(t);
  const url = "https://example.org/doc";
  const secretText = key + " " + signed + " sk-testhidden12345";
  const draft = structuredClone(collection);
  draft.summary = secretText;
  draft.concepts[0].sculpt = secretText;
  queue.push(
    {
      output: [
        {
          content: [
            {
              type: "output_text",
              text: secretText,
              annotations: [
                { type: "url_citation", url, end_index: 11 },
                {
                  type: "url_citation",
                  url: "https://example.org/?X-Goog-Signature=hidden",
                },
                {
                  type: "url_citation",
                  url: "https://example.org/?access_token=hidden",
                },
                {
                  type: "url_citation",
                  url: "https://example.org/doc?sig%3Dhidden",
                },
                {
                  type: "url_citation",
                  url: "https://example.org/doc?auth=" + key,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      output: [
        { content: [{ type: "output_text", text: JSON.stringify(draft) }] },
      ],
    },
  );
  const result = await generateConcepts(
    { ...request("openai"), search: true },
    { key, signal },
  );
  noLeaks(JSON.stringify(result));
  assert.deepEqual(result.sources, [url]);
  assert.equal(count(), 2);
});

test("Meshy cancellation distinguishes local preflight from an uncertain submitted task", async (t) => {
  const controller = new AbortController();
  const fetch = t.mock.method(global, "fetch", async () => {
    controller.abort(new Error(detail));
    throw new Error(detail);
  });
  const submit = () => meshyTask({ prompt: "Sculpt" }, key, controller.signal);
  await assert.rejects(
    submit(),
    fail(/unconfirmed/i, "MESHY_SUBMISSION_UNCERTAIN"),
  );
  await assert.rejects(submit(), fail(/cancelled/i));
  await assert.rejects(
    downloadGlb(signed, controller.signal),
    fail(/cancelled/i),
  );
  await assert.rejects(
    generateConcepts(request("claude"), { key, signal: controller.signal }),
    fail(/cancelled/i),
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("Meshy distinguishes rejected submissions from uncertain paid jobs and never resubmits", async (t) => {
  const { queue, count } = intercept(t);
  const submit = () =>
    meshyTask({ prompt: "Fictional medallion" }, key, signal);
  for (const response of [
    new Error(detail),
    new Response(detail, { status: 502 }),
    new Response(detail, { status: 202 }),
    { id: "!" },
  ]) {
    queue.push(response);
    await assert.rejects(
      submit(),
      fail(
        /^Meshy submission unconfirmed\..*dashboard/i,
        "MESHY_SUBMISSION_UNCERTAIN",
      ),
    );
  }
  queue.push(
    Response.json(
      { code: "insufficient_credits", message: detail },
      { status: 402 },
    ),
    Response.json(
      { code: "pending_task_limit_reached", message: detail },
      { status: 429 },
    ),
    Response.json(
      { code: "moderation_blocked", message: detail },
      { status: 403 },
    ),
    Response.json({ code: "task_not_found", message: detail }, { status: 404 }),
  );
  await assert.rejects(submit(), fail(/credit/i));
  await assert.rejects(submit(), fail(/queue|finish/i));
  await assert.rejects(submit(), fail(/prompt|moderation/i));
  await assert.rejects(meshyTask({ id }, key, signal), fail(/ID|account/i));
  assert.equal(count(), 8);
});

test("Meshy retains recoverable task IDs and exposes only safe completion notices", async (t) => {
  const { queue, count } = intercept(t);
  queue.push(
    { id, status: detail },
    {
      id,
      status: "FAILED",
      task_error: { code: "moderation_blocked", message: detail },
    },
    { id, status: "SUCCEEDED", output: {} },
    {
      id,
      status: "SUCCEEDED",
      expires_at: Date.now() - 1000,
      output: { model_urls: { glb: signed } },
    },
    { id, status: "CANCELED" },
  );
  const unknown = await meshyTask({ prompt: "Sculpt" }, key, signal);
  assert.equal(unknown.id, id);
  assert.equal(unknown.status, "UNKNOWN");
  assert.match(unknown.notice, /check task/i);
  const failed = await meshyTask({ id }, key, signal);
  assert.match(failed.notice, /prompt|moderation/i);
  const missing = await meshyTask({ id }, key, signal);
  assert.match(missing.notice, /GLB/i);
  const expired = await meshyTask({ id }, key, signal);
  assert.match(expired.notice, /expired/i);
  assert.ok(!expired.download);
  const cancelled = await meshyTask({ id }, key, signal);
  assert.equal(cancelled.status, "CANCELED");
  assert.match(cancelled.notice, /cancel/i);
  noLeaks(JSON.stringify([unknown, failed, missing, expired, cancelled]));
  assert.equal(count(), 5);
});

test("Meshy downloads preserve signed-link confidentiality on every failure path", async (t) => {
  const { queue, count } = intercept(t);
  queue.push(
    new Response(detail, { status: 403 }),
    new Error(detail),
    new Response("broken"),
    new Response(
      new ReadableStream({
        start(controller) {
          controller.error(new Error(detail));
        },
      }),
    ),
  );
  await assert.rejects(
    downloadGlb(signed, signal),
    fail(/expired.*check task/i),
  );
  await assert.rejects(
    downloadGlb(signed, signal),
    fail(/download|connection/i),
  );
  await assert.rejects(downloadGlb(signed, signal), fail(/GLB/i));
  await assert.rejects(
    downloadGlb(signed, signal),
    fail(/download|connection/i),
  );
  await assert.rejects(downloadGlb(detail, signal), fail(/host|link/i));
  assert.equal(count(), 4);
});

test("simulated Codex process reads only the completed turn and keeps subprocess errors private", async (t) => {
  const userData = path.join(await fixture("studio-service-cli"), "profile");
  const calls = [],
    events = [];
  const output = (body) =>
    [
      { type: "thread.started", thread_id: "fixture" },
      { type: "turn.started" },
      { type: "item.completed", item: { type: "agent_message", text: detail } },
      { type: "item.completed", item: { type: "agent_message", text: body } },
      { type: "turn.completed" },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n");
  t.mock.method(childProcess, "execFile", (_command, args, options, done) => ({
    stdin: {
      on() {},
      end(prompt) {
        calls.push({ args, options, prompt });
        const event = events.shift();
        if (event instanceof Error) throw event;
        const { error = null, stdout = "", stderr = detail } = event;
        queueMicrotask(() => done(error, stdout, stderr));
      },
    },
  }));
  const make = () => generateConcepts(request("codex"), { signal, userData });
  events.push(
    { stdout: output("Suggested reading https://example.org/guide") },
    { stdout: output(JSON.stringify(collection)) },
  );
  const result = await generateConcepts(
    { ...request("codex"), search: true, image },
    { signal, userData },
  );
  assert.equal(result.concepts.length, 2);
  assert.match(result.researchWarning, /citation/i);
  assert.ok(result.sources.includes("https://example.org/guide"));
  noLeaks(JSON.stringify(result));
  assert.equal(calls.length, 2);
  const [research, design] = calls;
  for (const { args, options } of calls) {
    assert.ok(args.includes("--json"));
    assert.ok(args.includes("read-only"));
    assert.equal(args.at(-1), "-");
    assert.equal(options.shell, undefined);
    assert.equal(path.dirname(options.cwd), userData);
  }
  assert.ok(!research.args.includes("--image"));
  assert.ok(!research.args.includes("--output-schema"));
  assert.ok(research.args.includes('web_search="live"'));
  assert.ok(design.args.includes('web_search="disabled"'));
  assert.ok(design.args.includes("--image"));
  const schema = design.args[design.args.indexOf("--output-schema") + 1];
  assert.ok(JSON.parse(await fs.readFile(schema, "utf8")).properties.concepts);
  const cases = [
    [new Error(detail), /finish/i],
    [{ error: { code: "ENOENT" } }, /install/i],
    [
      { error: { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER", killed: true } },
      /length/i,
    ],
    [
      { error: { code: 1 }, stderr: detail + " authentication failed" },
      /login status/i,
    ],
    [{ error: { code: 2 }, stderr: detail + " unknown feature" }, /update/i],
    [{ error: { killed: true } }, /timed out/i],
    [
      {
        stdout: JSON.stringify({
          type: "turn.failed",
          error: { message: detail + " quota exceeded" },
        }),
      },
      /account limit/i,
    ],
    [
      {
        stdout: JSON.stringify({
          type: "item.completed",
          item: { type: "agent_message", text: detail },
        }),
      },
      /finish/i,
    ],
    [{ stdout: detail }, /invalid event/i],
  ];
  for (const [event, pattern] of cases) {
    events.push(event);
    await assert.rejects(make(), fail(pattern));
  }
  assert.equal(calls.length, cases.length + 2);
});
