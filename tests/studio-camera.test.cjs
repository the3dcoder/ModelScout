const { _electron: electron } = require("playwright");
const { fixture } = require("./helpers.cjs");
const { makeProject } = require("./studio-fixtures.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

(async () => {
  const root = await fixture("studio-camera");
  const source = await makeProject(root, true);
  const out = path.join(root, "exports");
  await fs.mkdir(out);
  const env = { ...process.env, SCOUT_TEST_DATA: path.join(root, "profile") };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch(
    process.env.SCOUT_PACKAGED
      ? {
          executablePath: path.resolve(
            "release",
            require("../package.json").version,
            "win-unpacked/Model Scout.exe",
          ),
          env,
          args: [],
        }
      : { args: [path.resolve(".")], env },
  );
  const page = await app.firstWindow();
  const errors = [];
  const screen = (name) =>
    page.screenshot({ path: path.join(root, name + ".png") });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog", { name: "Project studio" });
  const stage = dialog.locator(".studio-stage");
  const camera = stage.getByRole("group", { name: "Camera views" });
  const frame = stage.locator(".studio-canvas canvas");
  const bounds = stage.locator(".stage-info span").first();
  const view = async (kind) => {
    await dialog
      .locator('[data-model="' + kind + '"] .stage-actions')
      .waitFor();
    assert.equal(await frame.count(), 1);
    await frame.evaluate((canvas) => {
      window.cameraContexts ??= new Set();
      window.cameraContexts.add(canvas.getContext("webgl2"));
    });
  };
  // Read the rendered alpha channel. A framed view must be visible, unclipped
  // and leave room on all sides for the exported PNG.
  const inspect = async () => {
    const info = await frame.evaluate((canvas) => {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext("2d");
      ctx.drawImage(canvas, 0, 0);
      const { width, height } = copy;
      const rgba = ctx.getImageData(0, 0, width, height).data;
      let left = width,
        top = height,
        right = -1,
        bottom = -1;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (rgba[(y * width + x) * 4 + 3] < 128) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      return {
        margin: Math.min(left, top, width - right - 1, height - bottom - 1),
        coverage: Math.max((right - left) / width, (bottom - top) / height),
        image: canvas.toDataURL("image/png").split(",")[1],
      };
    });
    assert.ok(info.margin > 3, "camera clips model at " + info.margin + " px");
    assert.ok(info.coverage > 0.25, "empty or distant preview");
    return crypto
      .createHash("sha256")
      .update(info.image, "base64")
      .digest("hex");
  };
  console.log("Camera evidence", root);
  try {
    page.setDefaultTimeout(20000);
    page.on("pageerror", (e) => errors.push(e.message));
    await app.evaluate(
      ({ dialog }, { source, out }) => {
        dialog.showOpenDialog = async (_window, options) => ({
          canceled: false,
          filePaths: [options.title.startsWith("Select") ? source : out],
        });
        global.fetch = async () => {
          throw new Error("Camera tests must stay offline.");
        };
      },
      { source, out },
    );
    await button("Project studio").click();
    await button("Open folder").click();
    // Force delivery during React's detach, after the ref is cleared and
    // before deferred effect cleanup. A native resize can arrive here too.
    await page.evaluate(() => {
      window.lateSizes = 0;
      const resize = new WeakMap();
      window.ResizeObserver = class extends ResizeObserver {
        constructor(fn) {
          super(fn);
          this.fire = fn;
        }
        observe(node, ...rest) {
          if (node.classList.contains("studio-canvas"))
            resize.set(node, this.fire);
          return super.observe(node, ...rest);
        }
      };
      const remove = Node.prototype.removeChild;
      Node.prototype.removeChild = function (node) {
        const target = node.querySelector?.(".studio-canvas");
        const result = remove.call(this, node);
        if (resize.has(target)) {
          window.lateSizes++;
          try {
            resize.get(target)();
          } catch (e) {
            window.resizeFailure = e.message;
          }
        }
        return result;
      };
    });
    await button("Build local previews").click();
    await view("plate");
    await inspect();
    assert.match(await bounds.innerText(), /^78 × 78 × [\d.]+ mm$/);
    const stand = dialog.getByRole("button", { name: /workout phone stand/i });
    const plate = dialog.getByRole("button", { name: /weight plate badge/i });
    await stand.click();
    await view("stand");
    const baseline = await inspect();
    const physical = await bounds.innerText();
    assert.match(physical, /^108 × 140 × [\d.]+ mm$/);
    await screen("studio-camera");
    const views = [
      "Front view",
      "Side view",
      "Rear view",
      "View from above",
      "Align to 10°",
    ];
    const pictures = new Set();
    for (const [i, name] of views.entries()) {
      if (i === 0) await button(name).press("Enter");
      else await page.keyboard.press("ArrowRight");
      assert.equal(await button(name).getAttribute("aria-pressed"), "true");
      pictures.add(await inspect());
    }
    assert.equal(pictures.size, views.length);
    await page.keyboard.press("End");
    assert.equal(await inspect(), baseline);
    await page.keyboard.press("Home");
    assert.equal(await button(views[0]).getAttribute("aria-pressed"), "true");
    await button("Side view").click();
    const expected = await inspect();
    await button("Export set").click();
    await dialog.locator(".studio-receipt").waitFor();
    const [directory] = await fs.readdir(out);
    const png = await fs.readFile(path.join(out, directory, "preview.png"));
    assert.equal(
      crypto.createHash("sha256").update(png).digest("hex"),
      expected,
    );
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        .setSize(1000, 680),
    );
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".studio-canvas canvas");
      return (
        window.outerWidth <= 1000 &&
        canvas?.clientWidth === canvas?.parentElement.clientWidth
      );
    });
    assert.equal(
      await button("Side view").getAttribute("aria-pressed"),
      "true",
    );
    assert.ok(
      await camera.evaluate((el) => {
        const { left, right } = el.getBoundingClientRect();
        const region = el.parentElement.getBoundingClientRect();
        return left > region.left && right < region.right;
      }),
    );
    await inspect();
    await screen("small-side");
    const guide = dialog.getByLabel("Phone fit guide");
    for (const mode of ["portrait", "landscape"]) {
      await guide.selectOption(mode);
      await view("stand");
      assert.equal(await bounds.innerText(), "Stand only · " + physical);
      assert.equal(await button("Export set").isDisabled(), true);
      await button("Align to 10°").click();
      await inspect();
      await screen(mode);
    }
    await guide.selectOption("off");
    await view("stand");
    await dialog.getByLabel("Preview tilt from vertical").selectOption("30");
    await button("Update 3D preview").click();
    await view("stand");
    await button("Align to 30°").click();
    await inspect();
    for (let i = 0; i < 2; i++) {
      await plate.click();
      await view("plate");
      await stand.click();
      await view("stand");
    }
    await button("Close project studio").click();
    await page.waitForFunction(() =>
      Array.from(window.cameraContexts).every((gl) => gl.isContextLost()),
    );
    assert.ok((await page.evaluate(() => window.cameraContexts.size)) >= 6);
    assert.ok((await page.evaluate(() => window.lateSizes)) > 0);
    assert.equal(await page.evaluate(() => window.resizeFailure), undefined);
    assert.deepEqual(errors, []);
    console.log("Studio camera checks passed");
  } catch (error) {
    await screen("failure");
    throw error;
  } finally {
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
