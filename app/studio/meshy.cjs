const { jsonRequest } = require("./providers.cjs");
const base = "https://api.meshy.ai/openapi/v2/";
const validId = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{6,100}$/.test(id);
function unconfirmed() {
  const error = new Error(
    "Meshy submission unconfirmed. The job may already be using credits. Check your Meshy dashboard and resume by task ID before starting another job.",
  );
  error.code = "MESHY_SUBMISSION_UNCERTAIN";
  return error;
}
function failureNotice(error) {
  if (
    error?.type === "moderation_blocked" ||
    error?.code?.startsWith?.("moderation_blocked")
  )
    return "Meshy declined this task. Review the prompt against the content guidelines.";
  if (error?.type === "invalid_input")
    return "Meshy could not use the input. Review the prompt and check your dashboard.";
  return "The task failed. Check your Meshy dashboard for details before starting another paid job.";
}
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
  if (signal.aborted) throw new Error("Request cancelled.");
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
  ).catch((error) => {
    // Only a definite rejection makes it safe to assume no paid task exists.
    if (
      creating &&
      !(error.status >= 400 && error.status < 500 && error.status !== 408)
    )
      throw unconfirmed();
    throw error;
  });
  if (creating && !validId(response.id)) throw unconfirmed();
  if (!validId(response.id) || (!creating && id !== response.id))
    throw new Error(
      "Unexpected Meshy task. Check your provider dashboard before retrying.",
    );
  const status = [
    "PENDING",
    "IN_PROGRESS",
    "SUCCEEDED",
    "FAILED",
    "CANCELED",
  ].includes(response.status)
    ? response.status
    : "UNKNOWN";
  let notice = "",
    download;
  if (status === "UNKNOWN")
    notice =
      "Status unavailable. Save this ID and use Check task before starting another paid job.";
  if (status === "FAILED") notice = failureNotice(response.task_error);
  if (status === "CANCELED")
    notice = "Meshy canceled this task. No preview is available.";
  if (status === "SUCCEEDED") {
    const glb = response.output?.model_urls?.glb;
    if (
      Number.isFinite(response.expires_at) &&
      response.expires_at <= Date.now()
    )
      notice =
        "The Meshy download expired. Check your dashboard for a saved copy.";
    else if (typeof glb !== "string" || !glb.trim())
      notice = "No GLB was returned. Check this task in the Meshy dashboard.";
    else download = glb;
  }
  return {
    id: response.id,
    status,
    notice,
    progress: Math.max(0, Math.min(100, Number(response.progress) || 0)),
    download,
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
  let meta;
  try {
    meta = JSON.parse(
      bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"),
    );
  } catch {
    throw new Error("Invalid GLB metadata.");
  }
  if (
    !Array.isArray(meta?.meshes) ||
    !meta.meshes.length ||
    (meta.buffers !== undefined && !Array.isArray(meta.buffers)) ||
    (meta.images !== undefined && !Array.isArray(meta.images)) ||
    [...(meta.buffers || []), ...(meta.images || [])].some(
      (item) => !item || item.uri !== undefined,
    )
  )
    throw new Error("Only embedded GLB geometry and textures are supported.");
}
async function downloadGlb(download, signal) {
  if (typeof download !== "string" || !URL.canParse(download))
    throw new Error("Invalid Meshy link. Use Check task to refresh it.");
  const url = new URL(download);
  if (
    url.protocol !== "https:" ||
    url.host !== "assets.meshy.ai" ||
    url.username ||
    url.password
  )
    throw new Error("Unexpected Meshy download host.");
  if (signal.aborted) throw new Error("Download cancelled.");
  const timed = AbortSignal.any([signal, AbortSignal.timeout(120000)]);
  const response = await fetch(url, { redirect: "error", signal: timed }).catch(
    () => {
      if (signal.aborted) throw new Error("Download cancelled.");
      throw new Error(
        "Meshy download failed. Check your connection and use Check task to refresh the link.",
      );
    },
  );
  if (!response.ok) {
    if ([401, 403, 404, 410].includes(response.status))
      throw new Error(
        "Meshy download link expired or unavailable. Use Check task to refresh it, then check your dashboard.",
      );
    throw new Error(
      "Meshy download unavailable. Check the provider status before opening the preview again.",
    );
  }
  const chunks = [];
  let size = 0;
  const limit = 96 * 1024 ** 2;
  try {
    for await (const data of response.body) {
      if ((size += data.length) > limit) break;
      chunks.push(data);
    }
  } catch {
    if (signal.aborted) throw new Error("Download cancelled.");
    throw new Error(
      "Meshy download interrupted. Check the connection and reopen the preview.",
    );
  }
  if (size > limit)
    throw new Error("Preview limit is 96 MiB. Use your Meshy dashboard.");
  const buffer = Buffer.concat(chunks);
  checkGlb(buffer);
  return new Uint8Array(buffer);
}
module.exports = { meshyTask, downloadGlb, checkGlb };
