const fs = require("node:fs/promises");
const path = require("node:path");

async function makeProject(root, fitness = false) {
  const project = path.join(root, fitness ? "Pulse" : "Trail");
  await fs.mkdir(project);
  const title = fitness ? "Pulse Steps" : "Trail Loom";
  const readme = fitness
    ? "Workout rest timer and exercise sessions"
    : "Find a geocache using waypoints and record a logbook entry.";
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="240" height="240"><path fill="#156757" fill-rule="evenodd" d="M50 2 91 93 50 72 9 93Z M50 31 35 68 50 60 65 68Z"/></svg>';
  await Promise.all(
    Object.entries({
      "package.json": JSON.stringify({ name: "demo", productName: title }),
      "README.md": "# " + title + "\n" + readme + "\nLocalOnlyDocMarker",
      "app.js": 'throw Error("LocalOnlySourceMarker")',
      "colors.css": "body{--brand-primary:#156757}",
      "appicon.svg": svg,
      ".env": "SKIP=LocalOnlySecretMarker",
    }).map(([name, text]) =>
      fs.writeFile(path.join(project, name), text, { flag: "wx" }),
    ),
  );
  return project;
}
const common = {
  color: "#1c5469",
  motif: "radial",
  reason: "A compass silhouette for a trail log.",
  critique: "Measure the paper roll and test a slip fit before printing.",
  sculpt: "A spiral mountain with a path rising to a four-pointed compass.",
};
const collection = {
  summary: "A matching pocket set for trail explorers.",
  sources: ["https://example.org/fixture"],
  concepts: [
    {
      ...common,
      title: "Ridgeline badge",
      kind: "token",
      values: { diameter: 70 },
      mark: [
        [
          [50, 6],
          [88, 90],
          [50, 70],
          [12, 90],
        ],
      ],
    },
    {
      ...common,
      title: "Waypoint container",
      kind: "capsule",
      values: { depth: 54, gap: 0.45 },
    },
  ],
};
module.exports = { makeProject, collection };
