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
async function makeWorkspace(root) {
  const folder = path.join(root, "Suite");
  const files = {
    "Fit/Workout.csproj":
      "<Project><PropertyGroup><UseMaui>true</UseMaui><ApplicationTitle>Pulse Steps</ApplicationTitle></PropertyGroup></Project>",
    "Fit/README.md": "# Pulse Steps\nWorkout rest timer and exercise logs",
    "Fit/Resources/AppIcon/appiconfg.svg":
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><path fill="#207566" d="M20 35h20V14h20v21h20v25H60v21H40V60H20Z"/></svg>',
    "Fit/Watch/Info.plist":
      "<plist><dict><key>CFBundleDisplayName</key><string>Pulse Watch</string><key>WKWatchKitApp</key><true/></dict></plist>",
    "Fit/Watch/Assets.xcassets/AppIcon.appiconset/icon.svg":
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100"><path fill="#245aa5" d="M20 20h60L50 80Z"/></svg>',
    "Fit/Watch/Timer.swift": "import WatchKit",
    "Fit/.env": "NeverIncludeFakeSecrets",
  };
  for (const [relative, contents] of Object.entries(files)) {
    const file = path.join(folder, relative);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents, { flag: "wx" });
  }
  return folder;
}
module.exports = { makeProject, makeWorkspace, collection };
