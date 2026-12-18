const { createHash, randomUUID } = require("node:crypto");

const fallback =
  "Could not read a visible character from this public profile. Choose an image instead.";
const contentTypes = {
  page: "text/html",
  style: "text/css",
  script: "text/javascript",
  data: "application/json",
  looks: "application/json",
  image: "image/png",
};
const resourceTypes = {
  page: "mainFrame",
  script: "script",
  style: "stylesheet",
  data: "xhr",
  looks: "xhr",
  image: "image",
};

function target(url) {
  const cache =
    typeof url === "string" &&
    /^https:\/\/cachepal\.com\/pal\/[a-f0-9]{32}$/.test(url);
  if (
    !cache &&
    (typeof url !== "string" ||
      !/^https:\/\/guidlands\.com\/profiles\/g_[a-f0-9]{24}$/.test(url))
  )
    throw new Error(
      "Use a public Cache Pal or Guidlands profile link without extra parameters, or choose an image.",
    );
  const { origin, pathname } = new URL(url);
  return { cache, url, origin, id: pathname.split("/").at(-1) };
}

// Only the selected character, public display code and its sprite resources.
// Reject the site's session, social and account reads before making a request.
function resource(profile, href) {
  if (href === profile.url) return "page";
  if (!href.startsWith(profile.origin + "/") || href.length > 300) return;
  const path = href.slice(profile.origin.length);
  if (/^\/v\/[a-f\d]{12,64}\/(?:(?:assets|pals|park)\/)?[\w-]+\.js$/.test(path))
    return "script";
  if (/^\/v\/[a-f\d]{12,64}\/style\.css$/.test(path)) return "style";
  if (/^\/assets\/(?:catalog|sprites)\/[\w-]+\.png$/.test(path)) return "image";
  if (path === "/assets/catalog.json" || path === "/api/v1/features?site=1")
    return "data";
  const display =
    /^\/api\/v1\/(pals|heroes|profiles)\/([g_a-f0-9]+)(\/looks)?(?:\?edition=\d{1,4})?$/.exec(
      path,
    );
  if (
    display &&
    display[2] === profile.id &&
    (display[1] === "pals") === profile.cache
  ) {
    if (display[3]) return display[1] === "profiles" ? "looks" : undefined;
    return "data";
  }
}

// Serve the page from this fresh partition's HTTPS handler. Forward neither
// browser headers nor credentials. Never pass server cookies, redirects,
// preconnects or download instructions back to Chromium.
function transport(signal) {
  let requests = 0,
    bytes = 0,
    started = false;
  const denied = () => new Response(null, { status: 403 });
  return async ({ url, method }, type) => {
    if (!type || method !== "GET" || signal.aborted || ++requests > 200)
      return denied();
    if (type === "page") {
      if (started) return denied();
      started = true;
    }
    try {
      const response = await fetch(url, {
        method: "GET",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal,
      });
      const mime = response.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase();
      if (
        response.status !== 200 ||
        response.redirected ||
        (mime !== contentTypes[type] &&
          !(type === "script" && mime === "application/javascript"))
      ) {
        await response.body?.cancel();
        return denied();
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        bytes += chunk.length;
        if (size > 6 * 1024 ** 2 || bytes > 24 * 1024 ** 2 || signal.aborted)
          return denied();
        chunks.push(chunk);
      }
      const headers = {
        "Content-Type": contentTypes[type],
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      };
      if (type === "page") {
        headers["X-DNS-Prefetch-Control"] = "off";
        headers["Content-Security-Policy"] = [
          "default-src 'none'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self'",
          "connect-src 'self'",
          "worker-src 'none'",
          "frame-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
          "frame-ancestors 'none'",
        ].join("; ");
      }
      return new Response(Buffer.concat(chunks), { headers });
    } catch {
      return denied();
    }
  };
}

// Serialized into an isolated world. Read just the visible sprite layers. No
// page text, HTML, user input or screen capture crosses back to the main process.
async function character(cache) {
  const selector = cache
    ? "#pal-home canvas.pal-canvas"
    : ".hero-sheet .den .hero";
  const visible = (node) =>
    node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  function frame(node) {
    const image = node instanceof HTMLImageElement;
    if (image && (!node.complete || !node.naturalWidth)) return;
    const style = getComputedStyle(node);
    const strip = image && node.classList.contains("anim");
    const dimension = (key) =>
      Number(style.getPropertyValue(key).trim().replace(/px$/, ""));
    const width = strip
      ? dimension("--w")
      : image
        ? node.naturalWidth
        : node.width;
    const height = strip
      ? dimension("--h")
      : image
        ? node.naturalHeight
        : node.height;
    if (
      ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 512) ||
      (strip &&
        (node.naturalWidth % width ||
          node.naturalHeight !== height ||
          node.naturalWidth > 8192))
    )
      return;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    return {
      node,
      width,
      height,
      rect,
      order: Number(style.zIndex) || 0,
      opacity: Number(style.opacity),
    };
  }
  function compose() {
    const roots = [...document.querySelectorAll(selector)].filter(visible);
    if (roots.length !== 1) return;
    const [root] = roots;
    const nodes = root.matches("img,canvas")
      ? [root]
      : [...root.querySelectorAll("img,canvas")].filter(visible);
    if (!nodes.length || nodes.length > 16) return;
    const layers = nodes.map(frame);
    if (layers.some((layer) => !layer)) return;
    const [base] = layers;
    const rect = root.getBoundingClientRect();
    const sx = base.width / base.rect.width,
      sy = base.height / base.rect.height;
    const w = Math.round(rect.width * sx),
      h = Math.round(rect.height * sy);
    if (w < 1 || h < 1 || w > 512 || h > 512) return;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    for (const layer of layers.sort((a, b) => a.order - b.order)) {
      const r = layer.rect;
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(
        layer.node,
        0,
        0,
        layer.width,
        layer.height,
        Math.round((r.left - rect.left) * sx),
        Math.round((r.top - rect.top) * sy),
        Math.round(r.width * sx),
        Math.round(r.height * sy),
      );
    }
    const pixels = ctx.getImageData(0, 0, w, h).data;
    let ink = 0,
      clear = false;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 0) clear = true;
      if (pixels[i] >= 128) ink++;
    }
    if (clear && ink >= 4) return { canvas, nodes };
  }
  const deadline = performance.now() + 12000;
  let prior = [],
    since = 0;
  while (performance.now() < deadline) {
    const result = compose();
    const nodes = result?.nodes || [];
    if (
      !nodes.length ||
      nodes.length !== prior.length ||
      nodes.some((node, i) => node !== prior[i])
    ) {
      since = performance.now();
      prior = nodes;
    } else if (performance.now() - since >= 800) {
      return result.canvas.toDataURL("image/png");
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function png(value) {
  const prefix = "data:image/png;base64,";
  if (
    typeof value !== "string" ||
    value.length > 2 * 1024 ** 2 ||
    !value.startsWith(prefix)
  )
    throw new Error(fallback);
  const data = Buffer.from(value.slice(prefix.length), "base64");
  if (
    data.length < 33 ||
    data.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
    data.toString("ascii", 12, 16) !== "IHDR" ||
    ![16, 20].every(
      (i) => data.readUInt32BE(i) >= 1 && data.readUInt32BE(i) <= 512,
    )
  )
    throw new Error(fallback);
  return data;
}

async function readPublicProfile(url, signal) {
  const profile = target(url);
  const cancelled = "Profile import cancelled.";
  if (signal?.aborted) throw new Error(cancelled);
  const { BrowserWindow, session } = require("electron");
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, 20000);
  signal?.addEventListener("abort", abort, { once: true });
  let win, isolated;
  try {
    isolated = session.fromPartition("scout-profile-" + randomUUID(), {
      cache: false,
    });
    isolated.setPermissionCheckHandler(() => false);
    isolated.setPermissionRequestHandler((_wc, _permission, done) =>
      done(false),
    );
    isolated.setDevicePermissionHandler(() => false);
    isolated.setDisplayMediaRequestHandler((_request, done) => done({}));
    isolated.on("will-download", (event) => event.preventDefault());
    isolated.webRequest.onBeforeRequest((request, done) => {
      const type = resource(profile, request.url);
      done({
        cancel:
          !type ||
          request.method !== "GET" ||
          request.resourceType !== resourceTypes[type],
      });
    });
    const serve = transport(controller.signal);
    let unavailable = false,
      looks;
    isolated.protocol.handle("https", async (request) => {
      const type = resource(profile, request.url);
      const read = serve(request, type);
      if (type === "looks") looks = read.then((response) => response.ok);
      const response = await read;
      if (response.ok || request.url !== profile.url) return response;
      // Avoid putting a failed profile URL into Chromium's load diagnostics.
      unavailable = true;
      return new Response("", { headers: { "Content-Type": "text/html" } });
    });
    win = new BrowserWindow({
      show: false,
      skipTaskbar: true,
      focusable: false,
      width: 1024,
      height: 900,
      webPreferences: {
        session: isolated,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        disableDialogs: true,
        devTools: false,
        spellcheck: false,
        webgl: false,
        backgroundThrottling: false,
      },
    });
    const wc = win.webContents;
    wc.setAudioMuted(true);
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    for (const name of [
      "will-attach-webview",
      "will-navigate",
      "will-frame-navigate",
      "will-redirect",
      "console-message",
    ])
      wc.on(name, (event) => event.preventDefault());
    const interrupted = new Promise((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(new Error(fallback)),
        { once: true },
      );
    });
    await Promise.race([win.loadURL(profile.url), interrupted]);
    if (unavailable || controller.signal.aborted || wc.getURL() !== profile.url)
      throw new Error(fallback);
    const code = "(" + character.toString() + ")(" + profile.cache + ")";
    // Guidlands may paint a temporary class outfit while its public looks
    // request runs. Capture after that read, including when it starts late.
    let value, pending;
    do {
      pending = looks;
      if (pending && !(await Promise.race([pending, interrupted])))
        throw new Error(fallback);
      value = await Promise.race([
        wc.executeJavaScriptInIsolatedWorld(1001, [{ code }]),
        interrupted,
      ]);
    } while (pending !== looks);
    if (controller.signal.aborted || wc.getURL() !== profile.url)
      throw new Error(fallback);
    return {
      game: profile.cache ? "Cache Pal" : "Guidlands",
      profileKey: createHash("sha256").update(profile.url).digest("hex"),
      data: png(value),
    };
  } catch {
    throw new Error(signal?.aborted ? cancelled : fallback);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
    abort();
    if (win && !win.isDestroyed()) win.destroy();
    if (isolated) {
      isolated.webRequest.onBeforeRequest((_request, done) =>
        done({ cancel: true }),
      );
      isolated.protocol.unhandle("https");
      isolated.closeAllConnections().catch(() => {});
    }
  }
}

module.exports = { readPublicProfile };
