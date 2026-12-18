const { spawnSync } = require("node:child_process");
const args = ["--test"];
if (process.env.SCOUT_RETAIN_FIXTURES === "1")
  args.push(
    "--test-skip-pattern=copy preserves source|collections persist|OBJ transfers|cached comparison resumes",
  );
args.push(
  ...[
    "core",
    "enhancements",
    "organization",
    "geometry",
    "reliability",
    "game-assets",
    "studio",
    "studio-reader",
    "studio-fit",
    "studio-services",
    "studio-workbench",
    "studio-geometry",
    "studio-directions",
    "studio-revisions",
    "studio-sets",
    "studio-creative",
    "studio-engineering",
    "studio-local-plan",
    "studio-passes",
    "studio-profile",
    "studio-image-sculpt",
    "studio-guided",
    "studio-phone-fit",
    "studio-pixel-detail",
    "studio-caches",
    "studio-gym",
    "studio-pal",
    "studio-figure-package",
    "studio-catalog",
  ].map((name) => `tests/${name}.test.cjs`),
);
const result = spawnSync(process.execPath, args, {
  stdio: "inherit",
  env: process.env,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
