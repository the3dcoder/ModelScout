const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { create } = require("tar-reader");
const { fixture } = require("./helpers.cjs");
const { visitSnapshot } = require("../app/studio/github.cjs");
const {
  analyze,
  gameImage,
  inventory,
  readBounded,
} = require("../app/studio/project.cjs");

const signal = new AbortController().signal;

const source = {
  "package.json": JSON.stringify({
    private: true,
    workspaces: ["apps/*", "packages/*"],
    name: "workspace",
  }),
  "README.md": "# Portfolio\nShared documentation about a 3D printer",
  "packages/utils/package.json": JSON.stringify({
    name: "formatter",
    main: "index.js",
  }),
  "packages/utils/index.js": "const word='phaser';",
  "apps/Fit/Workout.csproj":
    "<Project><PropertyGroup><UseMaui>true</UseMaui><ApplicationTitle>Pulse Steps</ApplicationTitle></PropertyGroup></Project>",
  "apps/Fit/README.md": "# Pulse Steps\nWorkout rest timer and exercise logs",
  "apps/Fit/Platforms/Android/AndroidManifest.xml":
    '<manifest><application android:label="Workout Android"/></manifest>',
  "apps/Fit/Platforms/iOS/Info.plist":
    "<plist><dict><key>CFBundleDisplayName</key><string>Pulse iOS</string></dict></plist>",
  "apps/Fit/Resources/AppIcon/appiconfg.svg":
    '<svg><path fill="#fedabc"/></svg>',
  "apps/Fit/Resources/Styles/Colors.xaml":
    "<Color x:Key='Primary'>#186791</Color>",
  "apps/Fit/Watch/Info.plist":
    "<plist><dict><key>CFBundleDisplayName</key><string>Pulse Watch</string><key>WKWatchKitApp</key><true/></dict></plist>",
  "apps/Fit/Watch/Assets.xcassets/AppIcon.appiconset/icon.svg":
    "<svg>Watch artwork</svg>",
  "apps/Fit/Watch/Timer.swift": "import WatchKit\n// workout logging",
  "apps/Map/package.json": JSON.stringify({
    productName: "Map Pilot",
    dependencies: { "react-dom": "1.0" },
  }),
  "apps/Map/public/site.webmanifest": JSON.stringify({ name: "Browser title" }),
  "apps/Map/README.md": "# Pilot\nGeocache, waypoint and field logbook",
  "apps/Map/assets/logo.svg": "<svg>Map artwork</svg>",
  "apps/Map/theme.css": ":root { --primary: #b45514 }",
  "apps/Map/tests/Example.csproj":
    "<ApplicationTitle>Ignore Example</ApplicationTitle>",
  "apps/Map/tests/logo.png": "Sample",
  "apps/Map/local.settings.json": JSON.stringify({ name: "SECRET-MARKER" }),
  "apps/Map/.env": "load=SECRET-MARKER",
  "apps/Map/ApiKey.json": JSON.stringify({ name: "SECRET-MARKER" }),
  "apps/Map/credentials/logo.png": "SECRET-MARKER",
  "apps/Map/node_modules/bad/app.json": JSON.stringify({
    displayName: "SECRET-MARKER",
  }),
};

async function project(files) {
  const dir = await fixture("studio-evidence");
  const folder = path.join(dir, "projects");
  for (const [relative, data] of Object.entries(files)) {
    const full = path.join(folder, relative);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data, { flag: "wx" });
  }
  return { dir, folder };
}

function gather(files) {
  const inv = inventory();
  for (const [name, data] of files) {
    const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
    inv.plan(name, b.length)?.(b);
  }
  return inv.result({ name: "demo" });
}

test("folder and snapshot rank the same product, sibling app and watch companion without sharing artwork", async () => {
  const { dir, folder } = await project(source);
  const local = await analyze({ folder }, signal);
  const inv = inventory();
  await visitSnapshot(
    create({ cwd: dir, gzip: true }, ["projects"]),
    inv,
    signal,
  );
  const remote = inv.result({ name: "studio/demo" });
  assert.equal(local.apps.length, 3);
  assert.deepEqual(remote.apps, local.apps);
  assert.deepEqual(gather(Object.entries(source).reverse()).apps, local.apps);
  const [main, web, watch] = local.apps;
  assert.deepEqual(
    local.apps.map((a) => [a.title, a.root, a.domain]),
    [
      ["Pulse Steps", "apps/Fit", "fitness"],
      ["Map Pilot", "apps/Map", "trails"],
      ["Pulse Watch", "apps/Fit/Watch", "watches"],
    ],
  );
  assert.equal(new Set(local.apps.map((app) => app.id)).size, 3);
  assert.deepEqual(main.colors, ["#186791"]);
  assert.deepEqual(web.colors, ["#b45514"]);
  assert.deepEqual(watch.colors, []);
  assert.equal(
    main.candidates[0].path,
    "apps/Fit/Resources/AppIcon/appiconfg.svg",
  );
  assert.deepEqual(
    watch.candidates.map((c) => c.path),
    ["apps/Fit/Watch/Assets.xcassets/AppIcon.appiconset/icon.svg"],
  );
  assert.deepEqual(
    web.candidates.map((c) => c.path),
    ["apps/Map/assets/logo.svg"],
  );
  assert.equal(main.workflows.includes("wearable companion"), false);
  assert.ok(main.workflows.includes("timed sets"));
  assert.ok(watch.workflows.includes("wearable companion"));
  assert.deepEqual(main.platforms, [".NET MAUI", "Android", "iOS"]);
  assert.deepEqual(watch.platforms, ["watchOS"]);
  assert.ok(main.evidence.includes("apps/Fit/Workout.csproj"));
  assert.equal(web.evidence.length, 2);
  assert.equal(main.title, local.title);
  assert.equal(main.domain, local.domain);
  assert.deepEqual(main.candidates, local.candidates);
  assert.ok(local.counts.seen > main.counts.seen);
  assert.equal(remote.skipped["sensitive or generated files"], 4);
  assert.equal(remote.skipped["build or dependency files"], 1);
  assert.doesNotMatch(
    JSON.stringify(local.apps),
    /SECRET-MARKER|Example|node_modules|packages\/utils/,
  );
});

test("a watch target from Swift and a Wear OS target from the Android manifest stay separate", () => {
  const r = gather([
    [
      "ios/Run/Info.plist",
      "<key>CFBundleDisplayName</key><string>City Loop</string>",
    ],
    [
      "ios/Run/Activity.swift",
      "import SwiftUI\nimport WatchConnectivity\n// workout",
    ],
    [
      "ios/Run/Watch App/Start.swift",
      "import SwiftUI\n@main struct ActivityWatch: App { var body: some Scene { WindowGroup {} } }",
    ],
    [
      "ios/Run/Watch App/Assets.xcassets/AppIcon.appiconset/1024.png",
      "watchicon",
    ],
    [
      "wear/src/main/AndroidManifest.xml",
      '<manifest><uses-feature android:name="android.hardware.type.watch"/><application android:label="@string/app_name" /></manifest>',
    ],
    [
      "wear/src/main/res/values/strings.xml",
      '<resources><string name="app_name">Run Mini</string></resources>',
    ],
    ["wear/src/main/res/mipmap-xxxhdpi/ic_launcher.png", "launcher"],
    ["wear/src/main/res/drawable/bird.png", "bird"],
  ]);
  assert.equal(r.apps.length, 3);
  const wear = r.apps.find((a) => a.root === "wear");
  assert.equal(wear.title, "Run Mini");
  assert.equal(wear.domain, "watches");
  assert.ok(wear.platforms.includes("Wear OS"));
  assert.equal(wear.candidates[0].data.toString(), "launcher");
  const swift = r.apps.find((a) => a.root === "ios/Run/Watch App");
  assert.equal(swift.domain, "watches");
  assert.equal(swift.candidates[0].data.toString(), "watchicon");
  assert.equal(r.apps[0].title, "City Loop");
  assert.equal(r.apps[0].candidates.length, 0);
});

test("a named wearable outranks a generic phone host and skips Android test and debug overlays", () => {
  const entries = [
    [
      "apple/PhoneApp/Info.plist",
      "<key>CFBundleDisplayName</key><string>Phone App</string>",
    ],
    ["apple/WatchApp/Info.plist", "<key>WKWatchKitApp</key><true/>"],
    [
      "wear/src/main/AndroidManifest.xml",
      '<uses-feature android:name="android.hardware.type.watch"/><application android:label="@string/app_name" />',
    ],
    [
      "wear/src/main/res/values/strings.xml",
      '<string name="app_name">Copper Pocket</string>',
    ],
    ["wear/src/main/res/drawable/monster_blue.png", "sprite"],
    [
      "wear/src/main/README.md",
      "# Copper Pocket\nA virtual pet game with character artwork",
    ],
    [
      "wear/src/debug/AndroidManifest.xml",
      '<application android:label="Debug" />',
    ],
    [
      "wear/src/androidTest/AndroidManifest.xml",
      '<application android:label="Test app" />',
    ],
    [
      "wear/src/androidTest/res/values/strings.xml",
      '<string name="app_name">Test runner</string>',
    ],
    ["wear/src/debug/res/drawable/monster.png", "debug"],
    ...Array.from({ length: 12 }, (_, i) => [
      "apple/PhoneApp/Screen" + i + ".swift",
      "import SwiftUI",
    ]),
  ];
  const p = gather(entries);
  assert.equal(p.apps.length, 3);
  assert.deepEqual(p.apps, gather(entries.reverse()).apps);
  assert.equal(p.title, "Copper Pocket");
  assert.equal(p.domain, "watches");
  assert.equal(p.gameArt, true);
  assert.equal(p.suggestedCompanion, "dock");
  assert.equal(p.apps[0].suggestedCompanion, "dock");
  assert.equal(p.apps[0].platforms[0], "Wear OS");
  assert.equal(p.apps[0].candidates[0].gameArt, true);
  assert.ok(p.apps.some((app) => app.title === "Phone App"));
  assert.deepEqual(p.gameFiles, [
    "wear/src/main/res/drawable/monster_blue.png",
  ]);
});

test("watch companions reflect the main workflow despite incidental minigame evidence", () => {
  for (const [text, companion] of [
    ["Track workouts and log sets", "stand"],
    ["Trail map, geocaching and waypoint navigation", "fieldkit"],
  ]) {
    const p = gather([
      ["Watch/Info.plist", "<key>WKWatchKitApp</key><true/>"],
      ["Watch/README.md", "# Starboard\n" + text],
      ["Watch/Break.swift", "// puzzle gameplay with a virtual pet"],
      ["Watch/Sprites/hero.png", "image"],
    ]);
    assert.equal(p.domain, "watches");
    assert.ok(p.signals.some((s) => s.key === "games"));
    assert.equal(p.gameArt, false);
    assert.equal(p.suggestedCompanion, companion);
    assert.equal(p.apps[0].candidates[0].gameArt, true);
  }
});

test("a product website with artwork ranks ahead of its tools and service without hiding them", () => {
  const entries = [
    ["tools/Runner/Check.csproj", "<OutputType>Exe</OutputType>"],
    ["api/Backend.csproj", "<OutputType>Exe</OutputType>"],
    [
      "src/Main/wwwroot/manifest.webmanifest",
      JSON.stringify({ name: "Pocket Orchard" }),
    ],
    ["src/Main/wwwroot/README.md", "# Pocket Orchard\nVirtual pet game"],
    ["src/Main/wwwroot/img/pets/bee.webp", "image"],
    ...Array.from({ length: 10 }, (_, i) => [
      "tools/Runner/File" + i + ".cs",
      "// gameplay",
    ]),
  ];
  const p = gather(entries);
  assert.equal(p.apps.length, 3);
  assert.equal(p.title, "Pocket Orchard");
  assert.equal(p.domain, "games");
  assert.equal(p.gameArt, true);
  assert.equal(p.apps[0].platforms[0], "Web");
});

test("the optional image picker indexes safe shared paths beyond the app shortlist without extra payloads", () => {
  const shared = Array.from({ length: 25 }, (_, i) => [
    "shared/monsters/item-" + i + ".png",
    "sprite",
  ]);
  const large = "shared/sprites/portrait.webp";
  const p = gather([
    ["apps/Red/app.json", '{"name":"Red"}'],
    ["apps/Blue/app.json", '{"name":"Blue"}'],
    ...shared,
    shared[0],
    [large, Buffer.alloc(1024 ** 2 + 1)],
    ["shared/Sprites/glyph.svg", ""],
    ["examples/hero.png", "test"],
    ["node_modules/hero.png", "dependency"],
    ["shared/privateKey.png", "sensitive"],
    ["shared/message.md", "document"],
  ]);
  assert.deepEqual(
    p.gameFiles,
    [...shared.map(([name]) => name), large].sort(),
  );
  assert.ok(p.apps.every((app) => app.candidates.length === 0));
  for (const invalid of [
    "../images/pet.png",
    "C:/file.png",
    "foo\\bar.png",
    "debug.env",
    "tests/pet.png",
    "credentials/art.png",
    "dist/art.png",
    "image.pdf",
  ])
    assert.equal(gameImage(invalid, 12), false);
  assert.equal(gameImage(large, 4 * 1024 ** 2), true);
  for (const size of [0, -1, 4 * 1024 ** 2 + 1, NaN])
    assert.equal(gameImage(large, size), false);
});

test("the shared image index bounds path count and total UTF-8 bytes independently", () => {
  for (const [prefix, expected] of [
    ["hero-", 16384],
    ["猫".repeat(500), null],
  ]) {
    const inv = inventory();
    const data = Buffer.from("image");
    const limit =
      expected ||
      Math.floor((4 * 1024 ** 2) / Buffer.byteLength(prefix + "00000.png"));
    for (let i = 0; i <= limit; i++) {
      const name = prefix + String(i).padStart(5, "0") + ".png";
      inv.plan(name, data.length)(data);
    }
    const p = inv.result({ name: "Inbox" });
    assert.equal(p.gameFiles.length, limit);
    assert.equal(p.skipped["game artwork index"], 1);
    assert.ok(
      p.gameFiles.reduce((n, s) => n + Buffer.byteLength(s), 0) <=
        4 * 1024 ** 2,
    );
    assert.equal(p.candidates.length, 20);
  }
});

test("a project wordmark outranks a pack of UI icons, logout buttons and prototype logos", () => {
  const files = [
    ["Resources/pulselogoblack.png", "brand"],
    ["Resources/pulselogowhite.png", "brand"],
    ["Resources/logotest5.png", "prototype"],
    ["Resources/BlkLogoutWF095.png", "button"],
    ...Array.from({ length: 35 }, (_, i) => [
      "Resources/BlkIconsWF" + i + ".png",
      "UI",
    ]),
  ];
  for (const list of [files, [...files].reverse()]) {
    const { candidates } = gather(list);
    assert.equal(candidates[0].path, "Resources/pulselogoblack.png");
    assert.equal(candidates[1].path, "Resources/pulselogowhite.png");
  }
});

test("ordinary folders retain one inferred application when no manifest is present", () => {
  const r = gather([
    ["docs/README.md", "# Willow Lane\nA geocache logbook"],
    ["art/logo.svg", "<svg/>"],
  ]);
  assert.equal(r.apps.length, 1);
  assert.equal(r.apps[0].root, ".");
  assert.equal(r.title, "Willow Lane");
  assert.equal(r.domain, "trails");
  assert.equal(r.candidates[0].path, "art/logo.svg");
  const nested = gather([
    ["README.md", "# City Maps\nGeocache tracker"],
    [
      "src/Maps/Maps.csproj",
      "<ApplicationTitle>City Maps Pro</ApplicationTitle>",
    ],
    ["art/logo.svg", "<svg/>"],
  ]);
  assert.equal(nested.title, "City Maps Pro");
  assert.equal(nested.domain, "trails");
  assert.equal(nested.candidates[0].path, "art/logo.svg");
});

test("snapshot input rejects mixed wrappers and local evidence never includes a different app's raw text", async () => {
  const { dir } = await project({ "README.md": "# Field Atlas\nA logbook" });
  await fs.mkdir(path.join(dir, "unrelated"));
  await fs.writeFile(
    path.join(dir, "unrelated", "app.json"),
    JSON.stringify({ displayName: "Ignore me" }),
    { flag: "wx" },
  );
  const inv = inventory();
  await visitSnapshot(
    create({ cwd: dir, gzip: true }, [
      "projects/README.md",
      "unrelated/app.json",
    ]),
    inv,
    signal,
  );
  const result = inv.result({ name: "studio/demo" });
  assert.equal(result.skipped["unsafe names"], 1);
  assert.equal(result.title, "Field Atlas");
  assert.equal(result.apps.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /Ignore me/);
});

test("multiple mobile manifests fold into a parent, remaining web, Expo and game applications stay distinct", () => {
  const result = gather([
    ["my-game/project.godot", '[application]\nconfig/name="Singular"'],
    ["wellness/app.json", JSON.stringify({ expo: { name: "Rise Again" } })],
    [
      "wellness/ios/MyRunner/Info.plist",
      "<key>CFBundleDisplayName</key><string>Expo iOS</string>",
    ],
    [
      "wellness/android/app/src/main/AndroidManifest.xml",
      '<manifest><application android:label="Expo Android" /></manifest>',
    ],
    ["wellness/README.md", "# Rise Again\nWorkout goals"],
    [
      "campaign/public/manifest.webmanifest",
      JSON.stringify({ name: "Launch Page" }),
    ],
    ["campaign/logo.png", "logo"],
  ]);
  assert.equal(result.apps.length, 3);
  const expo = result.apps.find((x) => x.title === "Rise Again");
  assert.deepEqual(expo.platforms, ["Android", "Expo", "iOS"]);
  assert.equal(expo.domain, "fitness");
  assert.equal(
    result.apps.find((x) => x.title === "Launch Page").domain,
    "web",
  );
  assert.equal(result.apps.find((x) => x.title === "Singular").domain, "games");
});

test("ranking is stable at evidence and image limits and app artwork remains bounded", () => {
  const files = [];
  for (let i = 0; i < 35; i++) {
    const root = "apps/item-" + String(i).padStart(2, "0");
    files.push([
      root + "/app.json",
      JSON.stringify({ expo: { name: "Project " + i } }),
    ]);
    for (let j = 0; j < 30; j++)
      files.push([root + "/icons/mark-" + j + ".svg", "mark"]);
    for (let j = 0; j < 9; j++)
      files.push([root + "/screen-" + j + ".js", "exercise"]);
  }
  const a = gather(files),
    b = gather(files.reverse());
  assert.equal(a.apps.length, 32);
  assert.deepEqual(a.apps, b.apps);
  assert.equal(a.apps[0].signals[0].files.length, 6);
  assert.ok(
    a.apps.every((x) => x.candidates.length > 0 && x.candidates.length <= 20),
  );
  assert.ok(a.apps.flatMap((x) => x.candidates).length <= 48);
  assert.ok(
    a.apps
      .flatMap((x) => x.candidates)
      .reduce((sum, c) => sum + c.data.byteLength, 0) <=
      48 * 1024 ** 2,
  );
  assert.equal(a.skipped["app shortlist"], 3);
  const siblings = gather(
    Array.from({ length: 30 }, (_, i) => ["art/logo-" + i + ".png", "file"]),
  );
  assert.equal(siblings.candidates.length, 20);
  assert.deepEqual(
    siblings.candidates.map((c) => c.path),
    siblings.candidates.map((c) => c.path).sort(),
  );
});

test("bounded metadata, credential filters and cancellation guard both folder and snapshot reads", async () => {
  const inv = inventory();
  for (const filename of [
    "token.json",
    "service-account.json",
    ".env.local",
    "signing.p8",
    "private-key.txt",
    "a/.ssh/config",
    "bad\\logo.png",
    "../README.md",
  ])
    assert.equal(inv.plan(filename, 1), undefined);
  assert.equal(inv.plan("large.md", 2 * 1024 ** 2 + 1), undefined);
  assert.equal(inv.plan("large.png", 4 * 1024 ** 2 + 1), undefined);
  for (let i = 0; i < 128; i++)
    assert.equal(
      typeof inv.plan("img" + i + ".png", 4 * 1024 ** 2),
      "function",
    );
  assert.equal(inv.plan("overflow.md", 1), undefined);
  const { dir, folder } = await project({
    "README.md": "# Sample",
    "logo.png": "artwork",
  });
  const outside = path.join(dir, "outside");
  await fs.mkdir(outside);
  await fs.writeFile(
    path.join(outside, "app.json"),
    JSON.stringify({ displayName: "Foreign" }),
    { flag: "wx" },
  );
  const linked = path.join(folder, "linked");
  await fs.symlink(outside, linked, "junction");
  const local = await analyze({ folder }, signal);
  assert.equal(local.title, "Sample");
  assert.equal(local.skipped.links, 1);
  await assert.rejects(analyze({ folder: linked }, signal), /link/);
  const snapshot = inventory();
  await visitSnapshot(
    create({ cwd: dir, gzip: true }, ["projects"]),
    snapshot,
    signal,
  );
  const remote = snapshot.result({ name: "archive" });
  assert.equal(remote.title, "Sample");
  assert.equal(remote.skipped.links, 1);
  const folderAbort = new AbortController();
  await assert.rejects(
    analyze({ folder }, folderAbort.signal, () => folderAbort.abort()),
    /abort/i,
  );
  const tarAbort = new AbortController();
  await assert.rejects(
    visitSnapshot(
      create({ cwd: dir, gzip: true }, ["projects"]),
      inventory(() => tarAbort.abort()),
      tarAbort.signal,
    ),
    /abort/i,
  );
  await assert.rejects(
    visitSnapshot(Buffer.alloc(0), inventory(), AbortSignal.abort()),
    /abort/i,
  );
});

test("bounded local reads respect cancellation and the approved byte count", async () => {
  const { folder } = await project({ "report.json": "{}" });
  const file = path.join(folder, "report.json");
  const approved = await fs.lstat(file);
  assert.equal((await readBounded(file, approved, signal)).toString(), "{}");
  await assert.rejects(
    readBounded(file, approved, AbortSignal.abort()),
    /abort/i,
  );
  await fs.appendFile(file, "\n");
  await assert.rejects(readBounded(file, approved, signal), /changed/i);
  await assert.rejects(
    readBounded(folder, await fs.lstat(folder), signal),
    /regular file/i,
  );
});
