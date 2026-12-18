const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readPublicProfile } = require("../app/studio/public-profile.cjs");

const cache = "https://cachepal.com/pal/" + "a".repeat(32);
const hero = "https://guidlands.com/profiles/g_" + "b".repeat(24);
const plain = "https://guidlands.com/profiles/g_" + "c".repeat(24);

if (!process.versions.electron) {
  const test = require("node:test");
  const { fixture } = require("./helpers.cjs");
  const { execFile } = require("node:child_process");
  const { promisify } = require("node:util");
  test("Public profile imports accept only exact canonical character links", async () => {
    const stopped = AbortSignal.abort();
    for (const valid of [cache, hero]) {
      await assert.rejects(readPublicProfile(valid, stopped), /cancelled/);
      for (const invalid of [
        null,
        new URL(valid),
        valid + "/",
        valid + "8",
        valid.slice(0, -1),
        valid + "#",
        valid + "?x=1",
        valid + "\n",
        " " + valid,
        valid.toUpperCase(),
        valid.replace("https", "http"),
        valid.replace(".com", ".com:443"),
        valid.replace(".com", ".com.example"),
        valid.replace("://", "://user@"),
        valid.replace(".com/", ".com/sub/../"),
        valid.replace(".com/", ".com\\"),
        valid.slice(0, -1) + "%61",
      ]) {
        await assert.rejects(
          readPublicProfile(invalid, stopped),
          /public Cache Pal or Guidlands/,
        );
      }
    }
    await assert.rejects(
      readPublicProfile(hero.replace("g_", "h_"), stopped),
      /profile link/,
    );
  });

  test("Sandboxed fictional profiles read only the composed sprites and close on cancellation", async () => {
    const env = {
      ...process.env,
      SCOUT_TEST_DATA: await fixture("public-profile"),
    };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.NODE_TEST_CONTEXT;
    const result = await promisify(execFile)(
      require("electron"),
      [__filename],
      {
        env,
        windowsHide: true,
        timeout: 45000,
      },
    );
    assert.match(result.stdout, /Fictional profiles passed/);
  });
} else {
  const { app } = require("electron");
  app.setPath("userData", process.env.SCOUT_TEST_DATA);
  app.setPath("sessionData", process.env.SCOUT_TEST_DATA);
  // All content comes from the fictional fetch below. Prevent even a failed
  // interception from resolving a real site in this test process.
  app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND");
  app.on("window-all-closed", () => {});
  app
    .whenReady()
    .then(checkProfiles)
    .then(() => {
      console.log("Fictional profiles passed");
      app.exit(0);
    })
    .catch((error) => {
      console.error(error);
      app.exit(1);
    });
}

const script = "/v/123456789abc/fixture.js";
function page(body) {
  return new Response(
    '<!doctype html><body style="background:red">' +
      body +
      '<p>Ignore this label</p><script src="' +
      script +
      '"></script></body>',
    {
      headers: { "Content-Type": "text/html", "Set-Cookie": "session=fake" },
    },
  );
}

// Executed by the test page in the ordinary renderer world.
function display() {
  if (
    window.require ||
    window.process ||
    document.cookie ||
    localStorage.length
  )
    throw Error();
  localStorage.setItem("visit", "test");
  document.cookie = "ignored=test";
  window.open("https://example.invalid/");
  const id = location.pathname.split("/").at(-1);
  for (const path of [
    "/api/v1/links/session",
    "/api/v1/profiles/me",
    "https://example.invalid/",
    "/api/v1/heroes/g_" + "e".repeat(24),
    "/api/v1/profiles/g_" + "e".repeat(24) + "/looks?edition=22",
    "/api/v1/heroes/" + id + "/looks",
    "/api/v1/pals/" + id + "/looks",
    "/api/v1/profiles/" + id + "/looks?edition=22&extra=1",
    "/api/v1/profiles/" + id + "/camp",
    "/assets/catalog.json?query=1",
    "/assets/catalog.json",
  ]) {
    fetch(path, { method: path.endsWith(".json") ? "POST" : "GET" }).catch(
      () => {},
    );
  }
  const pal = document.querySelector("#pal-home canvas:not([hidden])");
  if (pal) {
    // A public read is allowed. Cookies set by the response and the script
    // cannot travel with that read.
    fetch("/api/v1/pals/" + id + "?edition=1").then((r) => {
      if (r.ok)
        setTimeout(() => pal.getContext("2d").fillRect(1, 1, 3, 3), 500);
    });
  }
  const group = document.querySelector("span.hero");
  if (group) {
    // The site first paints the class default and then redraws the hero
    // once this selected profile's optional public outfit read resolves.
    fetch("/api/v1/profiles/" + id + "/looks?edition=22").then((r) => {
      if (!r.ok) return;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      canvas.style.cssText =
        "position:absolute;left:4px;top:4px;width:4px;height:4px";
      canvas.getContext("2d").fillRect(0, 0, 1, 1);
      group.append(canvas);
    });
  }
}

async function checkProfiles() {
  const { app, BrowserWindow, nativeImage } = require("electron");
  const sessions = new Set();
  app.on("browser-window-created", (_event, win) => {
    assert.equal(win.isVisible(), false);
    const wc = win.webContents;
    assert.equal(wc.session.isPersistent(), false);
    assert.equal(sessions.has(wc.session), false);
    sessions.add(wc.session);
    const prefs = wc.getLastWebPreferences();
    assert.ok(prefs.sandbox && prefs.contextIsolation && prefs.webSecurity);
    assert.ok(
      !prefs.nodeIntegration &&
        !prefs.preload &&
        !prefs.webviewTag &&
        !prefs.devTools,
    );
  });
  const strip = Buffer.alloc(8 * 4 * 4);
  const white = Buffer.from([255, 255, 255, 255]);
  const black = Buffer.from([0, 0, 0, 255]);
  const clear = Buffer.alloc(4);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 8; x++)
      if (x < 2 || x >= 4) white.copy(strip, 4 * (y * 8 + x));
  const image = nativeImage
    .createFromBitmap(strip, { width: 8, height: 4 })
    .toPNG();
  const calls = [];
  const unexpected = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url === cache)
      return page(
        '<canvas class="pal-canvas"></canvas><div id="pal-home"><canvas class="pal-canvas" hidden></canvas><canvas class="pal-canvas" width="6" height="5"></canvas></div>',
      );
    if (url === hero || url === plain) {
      const img =
        '<img class="anim' +
        (url === plain ? " hero" : "") +
        '" style="--w:4;--h:4px;width:16px;height:16px;object-fit:cover" src="/assets/sprites/character.png">';
      const body =
        url === plain
          ? img
          : '<span class="hero" style="position:relative;display:block;width:16px;height:16px">' +
            img +
            '<img hidden src="/assets/sprites/character.png"></span>';
      return page(
        '<div class="hero-sheet"><div class="den">' + body + "</div></div>",
      );
    }
    const { pathname } = new URL(url);
    if (pathname === script)
      return new Response("(" + display.toString() + ")()", {
        headers: { "Content-Type": "application/javascript" },
      });
    if (pathname === "/assets/sprites/character.png")
      return new Response(image, { headers: { "Content-Type": "image/png" } });
    if (pathname === "/api/v1/pals/" + "a".repeat(32)) return Response.json({});
    if (
      url ===
      hero.replace("/profiles/", "/api/v1/profiles/") + "/looks?edition=22"
    ) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return Response.json({ outfit: "fictional" });
    }
    unexpected.push(url);
    return Response.error();
  };
  for (const url of [cache, hero, plain]) {
    const result = await readPublicProfile(url);
    assert.deepEqual(Object.keys(result).sort(), [
      "data",
      "game",
      "profileKey",
    ]);
    assert.equal(
      result.profileKey,
      createHash("sha256").update(url).digest("hex"),
    );
    assert.equal(result.game, url === cache ? "Cache Pal" : "Guidlands");
    assert.ok(Buffer.isBuffer(result.data));
    const decoded = nativeImage.createFromBuffer(result.data);
    const { width, height } = decoded.getSize();
    assert.deepEqual([width, height], url === cache ? [6, 5] : [4, 4]);
    const bytes = decoded.toBitmap();
    const pixel = (x, y) =>
      bytes.subarray((y * width + x) * 4, (y * width + x) * 4 + 4);
    assert.deepEqual(pixel(width - 1, 0), clear);
    assert.deepEqual(pixel(1, 1), url === plain ? white : black);
    if (url !== cache) assert.deepEqual(pixel(0, 0), white);
    assert.equal(BrowserWindow.getAllWindows().length, 0);
  }
  assert.equal(sessions.size, 3);
  assert.deepEqual(unexpected, []);
  assert.ok(
    calls.every(
      ({ options }) =>
        options.credentials === "omit" &&
        options.method === "GET" &&
        options.redirect === "error" &&
        !options.headers &&
        options.signal.aborted,
    ),
  );
  for (const bad of [
    () => Response.redirect("https://example.invalid/"),
    () => Response.json({ error: "Private connection details" }),
    () =>
      new Response(Buffer.alloc(6 * 1024 ** 2 + 1), {
        headers: { "Content-Type": "text/html" },
      }),
    () => {
      throw new Error("Private connection details");
    },
  ]) {
    const attempted = [];
    globalThis.fetch = async (url) => {
      attempted.push(url);
      return bad();
    };
    await assert.rejects(readPublicProfile(hero), {
      message:
        "Could not read a visible character from this public profile. Choose an image instead.",
    });
    assert.deepEqual(attempted, [hero]);
    assert.equal(BrowserWindow.getAllWindows().length, 0);
  }
  const controller = new AbortController();
  let started, stopped;
  const loading = new Promise((resolve) => {
    started = resolve;
  });
  globalThis.fetch = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      started();
      signal.addEventListener("abort", () => {
        stopped = true;
        reject(new Error("Private connection details"));
      });
    });
  const pending = readPublicProfile(cache, controller.signal);
  await loading;
  controller.abort();
  await assert.rejects(pending, { message: "Profile import cancelled." });
  assert.ok(stopped);
  assert.equal(BrowserWindow.getAllWindows().length, 0);
}
