const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const { rejectLinks } = require("../files.cjs");
const path = require("node:path");
const { analyze, readBounded } = require("./project.cjs");
const { listProjects } = require("./github.cjs");
const { designs, pairs } = require("./designs.cjs");
const {
  buildModel,
  saveSet,
  readFitTest,
  printSetup,
} = require("./models.cjs");
const {
  models,
  generateConcepts,
  reviewRender,
  reviewConcept,
} = require("./providers.cjs");
const { creativeDirections } = require("./directions.cjs");
const {
  listRevisions,
  readRevision,
  saveRevision,
} = require("./revisions.cjs");
const { isDeepStrictEqual } = require("node:util");
const { meshyTask, downloadGlb } = require("./meshy.cjs");

const formats = {
  svg: "svg+xml",
  ico: "x-icon",
  jpg: "jpeg",
  jpeg: "jpeg",
  png: "png",
  webp: "webp",
  gif: "gif",
  bmp: "bmp",
};
function artwork({ path: name, data }) {
  const mime = formats[path.extname(name).slice(1).toLowerCase()];
  if (!mime) throw new Error("Choose supported image artwork.");
  return {
    path: name,
    url: "data:image/" + mime + ";base64," + data.toString("base64"),
  };
}

function registerStudio({
  handle,
  win,
  dialog,
  shell,
  userData,
  requireIdle,
  openAIKey,
}) {
  let job, inventory, project, lastExport, task;
  const plans = new Map();
  const references = new Map();
  const keys = {};
  const key = (p) =>
    Object.hasOwn(keys, p) ? keys[p] : p === "openai" ? openAIKey() : "";
  const settings = () => ({
    designs,
    pairs,
    models,
    configured: Object.fromEntries(
      ["openai", "claude", "meshy"].map((p) => [p, !!key(p)]),
    ),
  });
  function run(action) {
    return async (...args) => {
      requireIdle();
      if (job) throw new Error("Wait for the current studio operation.");
      job = new AbortController();
      try {
        return await action(job.signal, ...args);
      } catch (error) {
        if (error.code === "MESHY_SUBMISSION_UNCERTAIN") throw error;
        if (job.signal.aborted)
          throw new Error("Cancelled. Your last preview is available.");
        throw error;
      } finally {
        job = null;
      }
    };
  }
  function requireProject(id) {
    if (!project || project.id !== id)
      throw new Error("Reopen the project before generating.");
  }
  function chooseApp(source, selected) {
    if (!selected) throw new Error("Select an app from the current project.");
    const { apps, origin, counts, skipped, domainNames } = source;
    const { id: appId, candidates, counts: appCounts, ...evidence } = selected;
    const next = {
      ...evidence,
      appId,
      appCounts,
      origin,
      counts,
      skipped,
      domainNames,
      apps: apps.map(({ id, title, root, platforms, domain }) => ({
        id,
        title,
        root,
        platforms,
        domain,
      })),
      candidates: candidates.map(artwork),
      id: randomUUID(),
    };
    if (source !== inventory) references.clear();
    inventory = source;
    project = next;
    plans.clear();
    lastExport = null;
    task = null;
    return next;
  }
  const show = (model, kind, description, keep) => {
    // Keep the original six, an editable set and its replacement plus fit/sculpt previews.
    const visible = new Set(Array.isArray(keep) ? keep.slice(0, 22) : []);
    for (const [id, old] of plans) {
      if (
        !visible.has(id) &&
        (old.kind === "sculpture" || old.description.calibration)
      )
        plans.delete(id);
    }
    const plan = {
      id: randomUUID(),
      model,
      kind,
      folder: project.origin.folder,
      description: {
        project: project.title,
        applicationRoot: project.root,
        revision: project.origin.revision,
        ...description,
      },
    };
    plans.set(plan.id, plan);
    if (plans.size > 24)
      plans.delete([...plans.keys()].find((id) => !visible.has(id)));
    return {
      id: plan.id,
      kind,
      glb: model.glb,
      values: model.values,
      gaps: model.gaps,
      parts: model.parts.map(({ name, dimensions, triangles, volume }) => ({
        name,
        dimensions,
        triangles,
        volume,
      })),
    };
  };
  handle("studioSettings", settings);
  handle("studioKey", (provider, value) => {
    if (
      !["openai", "claude", "meshy"].includes(provider) ||
      typeof value !== "string" ||
      value.length > 1000 ||
      /[\r\n]/.test(value)
    )
      throw new Error("Invalid session key.");
    keys[provider] = value.trim();
    return settings();
  });
  handle("studioStop", () => {
    job?.abort();
  });
  handle("studioClose", (id) => {
    requireProject(id);
    if (job) throw new Error("Wait for the current studio operation.");
    project = inventory = task = lastExport = null;
    plans.clear();
    references.clear();
  });
  handle(
    "studioRepos",
    run((signal) => listProjects(signal)),
  );
  handle(
    "studioRead",
    run(async (signal, github) => {
      let folder;
      if (github === null) {
        const choice = await dialog.showOpenDialog(win, {
          title: "Select a project folder",
          properties: ["openDirectory"],
        });
        if (choice.canceled) return null;
        folder = choice.filePaths[0];
      }
      const result = await analyze({ github, folder }, signal, (counts) => {
        if (!win.isDestroyed())
          win.webContents.send("scout:studioProgress", counts);
      });
      signal.throwIfAborted();
      return chooseApp(result, result.apps[0]);
    }),
  );
  handle(
    "studioChooseApp",
    run(async (_signal, projectId, appId) => {
      requireProject(projectId);
      return chooseApp(
        inventory,
        inventory.apps.find((item) => item.id === appId),
      );
    }),
  );
  handle(
    "studioArtwork",
    run(async (signal, id) => {
      requireProject(id);
      const choice = await dialog.showOpenDialog(win, {
        title: "Select artwork",
        properties: ["openFile"],
        filters: [
          { name: "Project artwork", extensions: Object.keys(formats) },
        ],
      });
      if (choice.canceled) return null;
      const file = choice.filePaths[0];
      await rejectLinks(file);
      const stat = await fs.lstat(file);
      if (!stat.isFile() || stat.size > 4 * 1024 ** 2)
        throw new Error("Choose an image up to 4 MiB.");
      const data = await readBounded(file, stat, signal);
      return artwork({ path: path.basename(file), data });
    }),
  );
  const designRequest = (action) =>
    run(async (signal, input) => {
      requireProject(input.id);
      return action(input, {
        key: key(input.provider),
        userData: path.join(userData, "studio"),
        signal,
      });
    });
  handle(
    "studioConcepts",
    designRequest(async (input, context) => {
      const result = await generateConcepts(input, context);
      references.set(project.appId, new Set(result.sources));
      return result;
    }),
  );
  handle("studioReference", async (id, url) => {
    requireProject(id);
    if (!references.get(project.appId)?.has(url))
      throw new Error("Choose a reference from the latest design research.");
    const address = new URL(url);
    if (address.protocol !== "https:" || address.username || address.password)
      throw new Error("Only HTTPS references are supported.");
    await shell.openExternal(address.href);
  });
  handle("studioReview", designRequest(reviewRender));
  function requireDomain(domain) {
    if (
      typeof domain !== "string" ||
      !Object.hasOwn(project.domainNames, domain)
    )
      throw new Error("Choose a project category.");
  }
  handle(
    "studioDirections",
    run((_signal, { id, domain, seed, mask }) => {
      requireProject(id);
      requireDomain(domain);
      if (
        !Number.isSafeInteger(seed) ||
        seed < 0 ||
        seed > 1000000 ||
        !(mask instanceof Uint8Array) ||
        mask.length !== 192 * 192
      )
        throw new Error("Review the artwork and variation number.");
      return creativeDirections({ ...project, domain }, { seed, mask });
    }),
  );
  handle(
    "studioRevisionList",
    run((signal, projectId, offset = 0) => {
      requireProject(projectId);
      return listRevisions(userData, project, signal, offset);
    }),
  );
  handle(
    "studioRevisionRead",
    run(async (signal, projectId, id) => {
      requireProject(projectId);
      const item = await readRevision(userData, project, id, signal);
      requireDomain(item.domain);
      return { ...item, concept: reviewConcept(item.concept) };
    }),
  );
  handle(
    "studioRevisionSave",
    run(async (signal, projectId, planId, payload) => {
      requireProject(projectId);
      requireDomain(payload.domain);
      const plan = plans.get(planId);
      const concept = reviewConcept(payload.concept);
      if (
        !plan ||
        plan.kind !== concept.kind ||
        plan.description.color.toLowerCase() !== concept.color.toLowerCase() ||
        plan.description.motif !== concept.motif ||
        !isDeepStrictEqual(plan.model.values, concept.values) ||
        !isDeepStrictEqual(plan.model.outline, concept.outline ?? undefined)
      )
        throw new Error(
          "Update the current 3D preview before saving a revision.",
        );
      const saved = await saveRevision(
        userData,
        project,
        { ...payload, concept },
        signal,
      );
      plan.description.designRevision = saved.id;
      return saved;
    }),
  );
  handle(
    "studioBuild",
    run(async (signal, input) => {
      requireProject(input.id);
      let designRevision;
      if (input.revisionId && !input.compare) {
        const record = await readRevision(
          userData,
          project,
          input.revisionId,
          signal,
        );
        const expected = reviewConcept(record.concept);
        if (
          input.kind !== expected.kind ||
          input.color !== expected.color ||
          input.motif !== expected.motif ||
          !isDeepStrictEqual(input.values, expected.values) ||
          !isDeepStrictEqual(input.outline, expected.outline)
        )
          throw new Error(
            "The saved design has changed. Reopen it from History.",
          );
        designRevision = record.id;
      }
      const result = await buildModel({ ...input, fit: false }, signal);
      // Comparing history must never replace an exportable working preview.
      if (input.compare === true)
        return {
          id: randomUUID(),
          kind: input.kind,
          glb: result.glb,
          values: result.values,
        };
      return show(
        result,
        input.kind,
        {
          color: input.color,
          motif: input.motif,
          designRevision,
          outline: result.outline,
          artwork: String(input.label || "").slice(0, 250),
          design: String(input.title || "").slice(0, 80),
        },
        input.keep,
      );
    }),
  );
  function buildFit(restore) {
    return run(async (signal, input) => {
      requireProject(input.id);
      const { kind, color } = input;
      let { values } = input,
        setup;
      if (restore) {
        const choice = await dialog.showOpenDialog(win, {
          title: "Open a fit test design.json",
          properties: ["openFile"],
          filters: [{ name: "Model Scout fit test", extensions: ["json"] }],
        });
        if (choice.canceled) return null;
        ({ values, setup } = await readFitTest(
          choice.filePaths[0],
          kind,
          signal,
        ));
      }
      const result = await buildModel(
        { kind, values, color, fit: true },
        signal,
      );
      const preview = show(
        result,
        kind + "-fit",
        {
          design: designs[kind].title + " fit test",
          color,
          calibration: {
            family: kind,
            clearancesMm: result.gaps,
            measurement: kind === "stand" ? "per side" : "radial",
            setup,
          },
        },
        input.keep,
      );
      return { ...preview, setup };
    });
  }
  handle("studioFit", buildFit(false));
  handle("studioOpenFit", buildFit(true));
  handle(
    "studioSculpt",
    run(async (signal, input) => {
      requireProject(input.project);
      if (input.id === undefined && input.reviewed !== true)
        throw new Error(
          "Review the prompt and credit use before starting a task.",
        );
      task = await meshyTask(input, key("meshy"), signal);
      return {
        id: task.id,
        status: task.status,
        progress: task.progress,
        notice: task.notice,
        ready: !!task.download && task.status === "SUCCEEDED",
      };
    }),
  );
  handle(
    "studioDownload",
    run(async (signal, id, keep) => {
      if (
        !task ||
        id !== task.id ||
        !task.download ||
        task.status !== "SUCCEEDED"
      )
        throw new Error("Refresh the completed Meshy task first.");
      return show(
        { glb: await downloadGlb(task.download, signal), parts: [] },
        "sculpture",
        { provider: "Meshy", taskId: id },
        keep,
      );
    }),
  );
  handle(
    "studioExport",
    run(async (_signal, id, preview, setup) => {
      const plan = plans.get(id);
      if (!plan || plan.id !== id)
        throw new Error("Review the current preview before exporting.");
      const { calibration } = plan.description;
      const description =
        calibration && setup !== undefined
          ? {
              ...plan.description,
              calibration: { ...calibration, setup: printSetup(setup) },
            }
          : plan.description;
      const dest = await dialog.showOpenDialog(win, {
        title: "Create a new model set here",
        properties: ["openDirectory", "createDirectory"],
      });
      if (dest.canceled) return null;
      lastExport = await saveSet(
        dest.filePaths[0],
        { ...plan, description },
        preview,
      );
      return lastExport;
    }),
  );
  handle("studioReveal", () => {
    if (!lastExport) throw new Error("Export a design first.");
    shell.showItemInFolder(path.join(lastExport.directory, "design.json"));
  });
  win.on("closed", () => job?.abort());
}
module.exports = { registerStudio };
