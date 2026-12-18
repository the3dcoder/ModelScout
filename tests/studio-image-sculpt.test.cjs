const test = require("node:test");
const assert = require("node:assert/strict");
const { crc32, deflateSync } = require("node:zlib");
const { meshyTask } = require("../app/studio/meshy.cjs");
const { image } = require("./studio-fixtures.cjs");

const key = "fixture-only-key";
const id = "fixture-image-sculpt";
const signal = new AbortController().signal;
const base = "https://api.meshy.ai/openapi/v2/";
const prefix = "data:image/png;base64,";
const sample = image(192);
const raw = Buffer.from(sample.slice(prefix.length), "base64");
const header = raw.subarray(16, 29);
const payload = raw.subarray(41, -16);
const size = 192 * (192 * 4 + 1);
const privateData = /fixture-only-key|Private|base64|iVBOR/i;
const dataUrl = (bytes) => prefix + bytes.toString("base64");
const post = (input) => meshyTask(input, key, signal);

function chunk(type, bytes) {
  const part = Buffer.alloc(12 + bytes.length);
  part.writeUInt32BE(bytes.length);
  part.write(type, 4);
  bytes.copy(part, 8);
  part.writeUInt32BE(crc32(part.subarray(4, -4)), part.length - 4);
  return part;
}
const start = chunk("IHDR", header);
const srgb = chunk("sRGB", Buffer.of(0));
const pixels = chunk("IDAT", payload);
const end = chunk("IEND", Buffer.alloc(0));
const png = (...chunks) =>
  dataUrl(Buffer.concat([raw.subarray(0, 8), ...chunks]));
const raster = (data) => png(start, chunk("IDAT", data), end);

test("reviewed canvas images use one Image to 3D request each, without other prompts, paths or task inputs", async (t) => {
  const calls = [];
  t.mock.method(global, "fetch", async (url, init) => {
    calls.push({ url, init });
    return Response.json(
      { id, status: "PENDING", input: { image_url: sample } },
      { status: 202 },
    );
  });
  const rgb = Buffer.from(header);
  rgb[9] = 2;
  for (const value of [
    sample,
    image(768),
    png(
      start,
      srgb,
      chunk("IDAT", payload.subarray(0, 20)),
      chunk("IDAT", payload.subarray(20)),
      end,
    ),
    png(
      chunk("IHDR", rgb),
      chunk("IDAT", deflateSync(Buffer.alloc(192 * (3 * 192 + 1)))),
      end,
    ),
  ]) {
    const task = await post({
      image: value,
      input_task_id: "Private",
      texture_prompt: "Private",
      path: "Private",
    });
    assert.equal(task.id, id);
    assert.equal(task.status, "PENDING");
    assert.doesNotMatch(JSON.stringify(task), privateData);
    const { url, init } = calls.at(-1);
    assert.equal(url, base + "image-to-3d");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer " + key);
    assert.deepEqual(JSON.parse(init.body), {
      image_url: value,
      ai_model: "meshy-7.5",
      should_texture: true,
      texture_model: "meshy-7",
      target_formats: ["glb"],
    });
  }
  assert.equal(calls.length, 4);
});

test("text jobs remain separate, task checks only read the selected ID", async (t) => {
  const calls = [];
  t.mock.method(global, "fetch", async (url, init) => {
    calls.push({ url, init });
    return Response.json({ id, status: "IN_PROGRESS", progress: 35 });
  });
  await post({ prompt: "  Fictional game trophy  " });
  assert.equal(calls[0].url, base + "text-to-3d");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    prompt: "Fictional game trophy",
    ai_model: "meshy-7.5",
    should_texture: true,
    texture_model: "meshy-7",
    target_formats: ["glb"],
  });
  const status = await post({ id, image: sample, prompt: "Private" });
  assert.equal(status.progress, 35);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, base + "tasks/" + id);
  assert.equal(calls[1].init.method, "GET");
  assert.equal(calls[1].init.body, undefined);
});

test("missing approval inputs, mixed prompts, URLs and malformed PNGs fail before a charge", async (t) => {
  const fetch = t.mock.method(global, "fetch", async () => {
    throw new Error("unexpected");
  });
  await assert.rejects(meshyTask({ image: sample }, "", signal), /key/);
  for (const prompt of ["", null, "Private"])
    await assert.rejects(
      post({ image: sample, prompt }),
      /either a prompt or/i,
    );
  const broken = Buffer.from(raw);
  broken[30] ^= 1;
  const badFilter = Buffer.alloc(size);
  badFilter[size - (192 * 4 + 1)] = 5;
  const changedHeader = (offset, value) => {
    const changed = Buffer.from(header);
    changed[offset] = value;
    return png(chunk("IHDR", changed), pixels, end);
  };
  for (const value of [
    null,
    {},
    ["Private"],
    "",
    "file:///Private.png",
    "https://example.org/Private.png",
    "data:image/jpeg;base64," + sample.slice(prefix.length),
    prefix + "A".repeat(4 * 1024 ** 2 + 4),
    sample + "\n",
    image(191),
    image(193),
    image(256),
    image(769),
    changedHeader(7, 193),
    changedHeader(8, 16),
    changedHeader(9, 3),
    changedHeader(10, 1),
    changedHeader(11, 1),
    changedHeader(12, 1),
    dataUrl(Buffer.alloc(90)),
    dataUrl(broken),
    dataUrl(raw.subarray(0, -1)),
    png(start, end),
    png(start, pixels),
    png(start, start, pixels, end),
    png(start, pixels, end, end),
    png(start, pixels, chunk("IEND", Buffer.of(1))),
    png(start, srgb, srgb, pixels, end),
    png(start, pixels, srgb, end),
    png(start, chunk("sRGB", Buffer.of(4)), pixels, end),
    png(start, chunk("sRGB", Buffer.from("Private")), pixels, end),
    ...["eXIf", "tEXt", "iTXt", "zTXt", "iCCP", "acTL", "vpAg"].map((tag) =>
      png(start, chunk(tag, Buffer.from("Private")), pixels, end),
    ),
    raster(Buffer.of(1, 2, 3)),
    raster(deflateSync(Buffer.alloc(size + 1))),
    raster(deflateSync(Buffer.alloc(size - 1))),
    raster(deflateSync(badFilter)),
    raster(Buffer.concat([payload, Buffer.from("Private")])),
  ]) {
    await assert.rejects(post({ image: value }), (e) => {
      assert.doesNotMatch(e.message, privateData);
      return /canvas PNG/.test(e.message);
    });
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("image submissions preserve uncertain billing, no retries and private error handling", async (t) => {
  const controller = new AbortController();
  const responses = [
    Response.json({ error: { message: sample + key } }, { status: 402 }),
    Response.json({
      id,
      status: "FAILED",
      task_error: { type: "invalid_input", message: sample },
    }),
    Response.json({ id: "!" }),
    new Response("Private", { status: 502 }),
  ];
  const fetch = t.mock.method(global, "fetch", async () => {
    if (responses.length) return responses.shift();
    controller.abort();
    throw new Error("Private");
  });
  const input = { image: sample };
  await assert.rejects(post(input), /billing|credits/);
  const failed = await post(input);
  assert.match(failed.notice, /image/i);
  assert.doesNotMatch(JSON.stringify(failed), privateData);
  for (let i = 0; i < 3; i++)
    await assert.rejects(meshyTask(input, key, controller.signal), (e) => {
      assert.doesNotMatch(e.message, privateData);
      assert.equal(e.code, "MESHY_SUBMISSION_UNCERTAIN");
      return /dashboard/.test(e.message);
    });
  await assert.rejects(meshyTask(input, key, controller.signal), /cancelled/i);
  assert.equal(fetch.mock.callCount(), 5);
});
