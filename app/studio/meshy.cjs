const { jsonRequest } = require("./providers.cjs");
const base = "https://api.meshy.ai/openapi/v2/";
const validId = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{6,100}$/.test(id);
async function meshyTask({ prompt, id }, key, signal) {
  if (!key)
    throw new Error(
      "Set a Meshy key for this session to create or check a sculpture.",
    );
  const creating = id === undefined;
  if (
    creating &&
    (typeof prompt !== "string" || !prompt.trim() || prompt.length > 600)
  )
    throw new Error("Review the sculpture prompt (1–600 characters).");
  if (!creating && !validId(id))
    throw new Error("Enter a valid Meshy task ID.");
  const response = await jsonRequest(
    base + (creating ? "text-to-3d" : "tasks/" + id),
    {
      method: creating ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: creating
        ? JSON.stringify({
            prompt: prompt.trim(),
            ai_model: "meshy-7.5",
            should_texture: true,
            texture_model: "meshy-7",
            target_formats: ["glb"],
          })
        : undefined,
    },
    signal,
    "Meshy",
  );
  if (!validId(response.id) || (!creating && id !== response.id))
    throw new Error(
      "Unexpected Meshy task. Check your provider dashboard before retrying.",
    );
  return {
    id: response.id,
    status: response.status,
    progress: Math.max(0, Math.min(100, Number(response.progress) || 0)),
    download: response.output?.model_urls?.glb,
  };
}
function checkGlb(bytes) {
  if (
    bytes.length < 24 ||
    bytes.readUInt32LE(0) !== 0x46546c67 ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length ||
    bytes.readUInt32LE(16) !== 0x4e4f534a ||
    bytes.readUInt32LE(12) > 8 * 1024 ** 2
  )
    throw new Error("Invalid GLB result.");
  const meta = JSON.parse(
    bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"),
  );
  if (
    !meta.meshes?.length ||
    [...(meta.buffers || []), ...(meta.images || [])].some(
      (item) => item.uri !== undefined,
    )
  )
    throw new Error("Only embedded GLB geometry and textures are supported.");
}
async function downloadGlb(download, signal) {
  const url = new URL(download);
  if (
    url.protocol !== "https:" ||
    url.host !== "assets.meshy.ai" ||
    url.username ||
    url.password
  )
    throw new Error("Unexpected Meshy download host.");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
  });
  if (!response.ok)
    throw new Error("Meshy file expired or unavailable. Refresh the task.");
  const chunks = [];
  let size = 0;
  for await (const data of response.body) {
    if ((size += data.length) > 96 * 1024 ** 2)
      throw new Error("Preview limit is 96 MiB. Use your Meshy dashboard.");
    chunks.push(data);
  }
  const buffer = Buffer.concat(chunks);
  checkGlb(buffer);
  return new Uint8Array(buffer);
}
module.exports = { meshyTask, downloadGlb, checkGlb };
