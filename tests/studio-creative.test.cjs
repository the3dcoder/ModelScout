const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { registerStudio } = require("../app/studio/index.cjs");
const { fixture } = require("./helpers.cjs");
const { makeWorkspace, image } = require("./studio-fixtures.cjs");

async function setup() {
  const root = await fixture("creative-bridge");
  const folder = await makeWorkspace(root);
  const output = path.join(root, "export");
  await fs.mkdir(output);
  const api = {};
  registerStudio({
    handle: (name, fn) => (api[name] = fn),
    win: Object.assign(new EventEmitter(), {
      isDestroyed: () => false,
      webContents: { send() {} },
    }),
    dialog: {
      showOpenDialog: async (_win, opts) => ({
        filePaths: [opts.title.startsWith("Select") ? folder : output],
      }),
    },
    userData: path.join(root, "profile"),
    requireIdle() {},
    openAIKey: () => "",
  });
  const project = await api.studioRead(null);
  const mask = new Uint8Array(192 * 192);
  for (let i = 50; i < 140; i++) mask.fill(255, i * 192 + 70, i * 192 + 120);
  const input = { id: project.id, domain: "fitness", seed: 0, mask };
  return { api, project, input };
}
test("local directions require the active app, a bounded variation and a valid mark", async () => {
  const { api, input } = await setup();
  const pairs = await api.studioDirections(input);
  assert.equal(pairs.length, 3);
  assert.ok(pairs.flatMap((p) => p.concepts).some((c) => c.kind === "stand"));
  for (const change of [
    { id: "expired" },
    { seed: -1 },
    { seed: NaN },
    { mask: new Uint8Array(10) },
    { domain: "toString" },
  ])
    await assert.rejects(api.studioDirections({ ...input, ...change }));
  const concept = pairs[0].concepts[0];
  for (const change of [
    { outline: [[0, 0]] },
    { kind: "stand", values: {}, outline: concept.outline },
  ])
    await assert.rejects(
      api.studioBuild({ ...concept, id: input.id, art: input.mask, ...change }),
      /outline|crest/i,
    );
});
test("only matching working previews can create revisions and comparisons cannot export", async () => {
  const { api, input, project } = await setup();
  const { id, mask } = input;
  const concept = (await api.studioDirections(input))[0].concepts[0];
  const model = await api.studioBuild({ ...concept, id, art: mask });
  const data = {
    label: "First crest",
    parent: null,
    preview: image(240),
    concept,
    domain: "fitness",
    brief: "Fixture",
    art: { mode: "image", threshold: 80, inverted: false, png: image(192) },
  };
  for (const change of [
    { color: "#123456" },
    { values: { ...concept.values, width: 129 } },
    { outline: undefined },
  ]) {
    await assert.rejects(
      api.studioRevisionSave(id, model.id, {
        ...data,
        concept: { ...concept, ...change },
      }),
      /preview/,
    );
  }
  const first = await api.studioRevisionSave(id, model.id, data);
  const read = await api.studioRevisionRead(id, first.id);
  assert.deepEqual(read.concept.outline, concept.outline);
  const compare = await api.studioBuild({
    ...read.concept,
    id,
    art: mask,
    compare: true,
  });
  await assert.rejects(api.studioExport(compare.id), /preview/);
  await assert.rejects(api.studioRevisionSave(id, compare.id, data), /preview/);
  const exported = await api.studioExport(model.id);
  const json = JSON.parse(
    await fs.readFile(path.join(exported.directory, "design.json"), "utf8"),
  );
  assert.equal(json.designRevision, first.id);
  assert.deepEqual(json.outline, concept.outline);
  assert.equal(json.brief, undefined);
  const other = await api.studioChooseApp(id, project.apps[1].id);
  await assert.rejects(api.studioRevisionRead(id, first.id), /Reopen/);
  await assert.rejects(api.studioRevisionRead(other.id, first.id));
  assert.equal((await api.studioRevisionList(other.id)).items.length, 0);
  const back = await api.studioChooseApp(other.id, project.appId);
  assert.equal((await api.studioRevisionList(back.id)).items[0].id, first.id);
  await assert.rejects(
    api.studioRevisionSave(back.id, model.id, data),
    /preview/,
  );
});
