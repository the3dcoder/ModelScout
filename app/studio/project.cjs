const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { rejectLinks, unchanged } = require("../files.cjs");
const { visitGitHub } = require("./github.cjs");

const excluded =
  /^(?:\.git|\.vs|\.idea|\.nuget|\.gradle|\.next|node_modules|build|packages\.cache|deriveddata|obj|bin|vendor|pods|dist|coverage|release|\.test-data|\.local|artifacts|__pycache__|\.venv|\.cache|\.build|\.swiftpm|\.dart_tool|\.expo|target)$/i;
const protectedName =
  /(?:^\.env|^\.npmrc|^\.netrc|^\.ssh$|^\.aws$|^\.gnupg$|^\.azure$|^id_(rsa|ecdsa|ed25519)|^google-services\.json|^GoogleService-Info\.plist|auth\.json|secret|credential|password|private.?key|keystore|^local\.settings\.json$|^local\.properties$|^(?:api[._-]?keys?|service[._-]?account|tokens?)(?:[._-]|$)|\.(?:pfx|p12|pem|p8|key|mobileprovision|jks|lock)$|lock\.json$|\.min\.(js|css)$|\.map$)/i;
const imageType = /\.(png|webp|jpe?g|svg|gif|bmp|ico)$/i;
const textType =
  /\.(mdx?|rst|txt|adoc|html?|jsonc?|xml|ya?ml|plist|toml|csproj|fsproj|vbproj|pbxproj|gradle|kts|cs|xaml|dart|vue|svelte|[mc]?[jt]sx?|swift|kt|java|py|rb|rs|gd|lua|go|cpp|c|cc|h|m|mm|css|scss|sass|less|php|sql|sh|ps1|razor|tsx|fs|astro|godot|webmanifest|strings|properties|resx|axaml|conf|cfg|ini|shader|glsl|jsonl|csv|jsx?|tf|ex|erl|clj|pl|r|scala|graphql|proto|vb|cshtml|config|sln|swiftinterface|ipynb|swiftpm)$/i;
const domains = {
  trails:
    /geocach(?:e|ing|es)?|adventure\s?cache|hide\s*(a\s*)?cache|cache\s?(?:find|container|hunt|log|trail)|treasure.?hunt|trail.?clue|waypoint|trackable/i,
  fitness:
    /workout|strength.?train|repetition|rest.?timer|bench.?press|exercise|fitness|weight.?lift|log.?sets|dumbbell/i,
  games:
    /phaser|unityengine|gameplay|gamestate|sprite|godot|spritekit|level.?up|puzzle|role.playing|game.?scene|player.?score|\brpg\b|virtual.?pet|pet.?game|watch.?game/i,
  watches:
    /watchkit|watchos|watch.?face|wear.?os|watch.?app|watchconnectivity|androidx\.wear/i,
  printing: /filament|gcode|spool|slicer|3d.?print|stl.?file|nozzle/i,
  web: /react-dom|next\/|astro\.config|web.?app|document\.querySelector|html5|vite\/|vite\.config|dashboard/i,
  mobile:
    /androidmanifest|uikit|flutter|mobile.?app|com\.android\.application|mauiprogram|androidx|react-native|swiftui/i,
};
const domainNames = {
  trails: "Trail & geocaching",
  fitness: "Fitness",
  games: "Game",
  watches: "Watch",
  printing: "3D printing",
  web: "Web",
  mobile: "Mobile",
  general: "General",
};
const features = {
  "waypoint navigation": /waypoints?|compass.?bearing|trail.?map/i,
  "hide and seek caches": /geocach|cache.?hunt|hide.?cache/i,
  "field logbook": /log.?book|cache.?log|log.?entry/i,
  "collectible trackables": /trackable|travel.?bug/i,
  "workout logging": /workout|log.?sets|exercise.?history/i,
  "timed sets": /rest.?timer|interval.?timer|countdown/i,
  "strength training": /dumbbell|bench.?press|weight.?lift|one.?rep.?max/i,
  "camera capture":
    /camera.?capture|camera.?view|avcapture|record.?video|pose.?estimation/i,
  "wearable companion": /wear.?os|watch.?os|watchkit|watchconnectivity/i,
  "tile maps": /tile.?map|tileset/i,
  "player inventory": /player.?inventory|item.?slot|inventory.?screen/i,
  "character artwork":
    /hero.?sprite|character.?art|monster.?sprite|character.?sheet|player.?avatar/i,
  "pet care": /virtual.?pet|pet.?care|feed.?pet|pet.?game/i,
  achievements: /achievement|unlock.?badge/i,
  "3D printing": /filament|gcode|slicer|3d.?print/i,
  "file library": /asset.?library|file.?browser|search.?files/i,
};
const toLabel = (name) =>
  name
    .replace(/[_-]/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
const validTitle = (value) =>
  typeof value === "string" &&
  value.length <= 75 &&
  /[\p{L}\p{N}]/u.test(value) &&
  !/[<>\r\n\$\\\/{}]/.test(value);
const samplePath =
  /(?:^|[/.])(?:test[s]?|examples?|samples?|fixtures?|mocks?|testdata|uitests?)(?:[/.]|$)|(?:^|\/)src\/(?:androidTest\w*|debug)(?:\/|$)/i;
const watchName =
  /(?:^|[\/ _.-])(?:watch(?:kit|os|[ _.-]?app|[ _.-]?extension)?|wear(?:os)?)$|watch(?:kit|os|app|extension)$/i;
const appLimit = 32,
  imageLimit = 48,
  imageSlots = 20,
  gameFileLimit = 16384,
  gamePathBudget = 4 * 1024 ** 2;
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byScore = (a, b) => b.score - a.score || compare(a.path, b.path);
const bySignal = (a, b) => b.weight - a.weight || compare(a.path, b.path);
const byArt = (a, b) => b.rank - a.rank || compare(a.path, b.path);
const shortList = (list, item, limit, order) => {
  if (list.length === limit && order(item, list.at(-1)) >= 0) return;
  list.push(item);
  list.sort(order);
  if (list.length > limit) list.pop();
};
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
const rankedKeys = (map) =>
  [...map]
    .sort(([a, x], [b, y]) => y - x || compare(a, b))
    .slice(0, 6)
    .map(([key]) => key);
const totals = () => ({
  seen: 0,
  documents: 0,
  code: 0,
  visuals: 0,
  other: 0,
  readBytes: 0,
});
const summary = () => ({
  counts: totals(),
  scores: new Map(),
  palette: new Map(),
  detected: new Map(),
  titles: [],
});
const dirOf = path.posix.dirname;
// Copy short matches so V8 can release the full file backing each substring.
const copyMatch = (value) => Buffer.from(value).toString();
const titleAt = (s, name, value, weight) => {
  if (validTitle(value))
    shortList(
      s.titles,
      {
        name: copyMatch(value.trim()),
        path: name,
        score: weight - name.split("/").length,
      },
      1,
      byScore,
    );
};

// A snapshot may put artwork and source before its manifest. Aggregate only
// lightweight evidence per directory, then assign each to its nearest app.
function marker(name, text, s) {
  const file = path.posix.basename(name),
    dir = dirOf(name);
  const app = (score, title, platform, root = dir, weight = score) => {
    titleAt(s, name, title, weight);
    return { root, path: name, score, platform };
  };
  if (/\.(?:cs|fs|vb)proj$/i.test(file)) {
    const label = text.match(
      /<ApplicationTitle>\s*([^<]{1,75})\s*<\/ApplicationTitle>/i,
    )?.[1];
    const maui = /<UseMaui>\s*true/i.test(text);
    if (label || maui || /<OutputType>\s*(?:Win)?Exe\s*</i.test(text))
      return app(
        maui ? 85 : 72,
        label || toLabel(path.posix.parse(file).name),
        maui ? ".NET MAUI" : ".NET",
        dir,
        label ? 70 : 20,
      );
  }
  if (/^Info\.plist$/i.test(file)) {
    const title =
      text.match(
        /<key>CFBundleDisplayName<\/key>\s*<string>([^<]{1,75})</i,
      )?.[1] ||
      text.match(/<key>CFBundleName<\/key>\s*<string>([^<]{1,75})</i)?.[1];
    const watch =
      watchName.test(dir) ||
      /<key>(?:WKWatchKitApp|WKApplication|WKCompanionAppBundleIdentifier)<\/key>/i.test(
        text,
      );
    if (watch || title || /<string>APPL<\/string>/i.test(text))
      return app(65, title, watch ? "watchOS" : "iOS", dir, 54);
  }
  if (
    /\.swift$/i.test(file) &&
    /@main\s+(?:(?:public|private|internal|final)\s+)*struct\s+\w+\s*:\s*(?:SwiftUI\.)?App\b/.test(
      text,
    )
  ) {
    return app(
      62,
      null,
      watchName.test(dir) || /\bimport\s+WatchKit\b/.test(text)
        ? "watchOS"
        : "iOS",
    );
  }
  if (/^AndroidManifest\.xml$/i.test(file) && /<application\b/i.test(text)) {
    const root = dir.replace(/(?:^|\/)src\/main$/i, "") || ".";
    const watch =
      /android\.hardware\.type\.watch/i.test(text) || watchName.test(root);
    const title = text.match(
      /<application\b[^>]*\bandroid:label=["']([^"'@]{1,75})["']/i,
    )?.[1];
    return app(63, title, watch ? "Wear OS" : "Android", root, 51);
  }
  if (/\/res\/values\/strings\.xml$/i.test(name)) {
    titleAt(
      s,
      name,
      text.match(/<string\s+name=["']app_name["']\s*>([^<]{1,75})</i)?.[1],
      49,
    );
  }
  if (/^(?:package|app|manifest|project)\.json$|\.webmanifest$/i.test(file)) {
    let obj;
    try {
      obj = JSON.parse(text);
    } catch {
      return;
    }
    if (!obj || typeof obj !== "object") return;
    const label =
      obj.expo?.name ||
      obj.productName ||
      obj.build?.productName ||
      obj.displayName ||
      obj.short_name;
    if (/^package\.json$/i.test(file)) {
      const uses = (dependency) =>
        obj.dependencies?.[dependency] || obj.devDependencies?.[dependency];
      const mobile = uses("expo") || uses("react-native");
      const web = ["react-dom", "vite", "next", "vue", "svelte", "phaser"].some(
        uses,
      );
      const executable =
        label ||
        mobile ||
        web ||
        uses("electron") ||
        obj.scripts?.start ||
        obj.scripts?.dev ||
        /(?:^|\/)(?:apps|applications)\/[^/]+$/i.test(dir);
      if (executable && (!obj.workspaces || label))
        return app(
          68,
          label || obj.name,
          mobile
            ? "Mobile"
            : uses("electron")
              ? "Electron"
              : web
                ? "Web"
                : undefined,
          dir,
          label ? 58 : 18,
        );
      titleAt(s, name, obj.name, 18);
    } else if (label || obj.name) {
      const web = /manifest/i.test(file);
      const root = web
        ? dir.replace(/(?:^|\/)(public|static)$/i, "") || "."
        : dir;
      return app(
        web ? 59 : 69,
        label || obj.name,
        web ? "Web" : obj.expo ? "Expo" : undefined,
        root,
        label ? 55 : 45,
      );
    }
  }
  if (/^project\.godot$/i.test(file)) {
    return app(
      68,
      text.match(/config\/name\s*=\s*"([^"]{1,75})"/i)?.[1],
      "Godot",
    );
  }
  if (/^pubspec\.yaml$/i.test(file) && /\bflutter\s*:/.test(text)) {
    return app(68, text.match(/^name:\s*(\S{1,75})/m)?.[1], "Flutter", dir, 28);
  }
}

function addText(s, name, text, doc) {
  if (samplePath.test(name)) return;
  const main = /(?:^|\/)readme(?:\..*)?$/i.test(name);
  const app = marker(name, text, s);
  const priority = main ? 8 : app ? 7 : doc ? 3 : 1;
  if (main) titleAt(s, name, text.match(/^#\s+([^#\r\n]{1,75})\s*$/m)?.[1], 37);
  if (/index\.html?$/i.test(name))
    titleAt(s, name, text.match(/<title>([^<]{1,75})<\/title>/i)?.[1], 36);
  // Never count the parent app's directory name as a child app feature.
  const file = path.posix.basename(name);
  for (const [feature, pattern] of Object.entries(features)) {
    if (pattern.test(file) || pattern.test(text))
      add(s.detected, feature, priority);
  }
  for (const [key, match] of Object.entries(domains)) {
    const hit = match.exec(file) || match.exec(text);
    if (!hit) continue;
    const score = s.scores.get(key) || { key, score: 0, files: [] };
    score.score += priority;
    shortList(
      score.files,
      {
        path: name,
        signal: copyMatch(hit[0].slice(0, 40)),
        weight: priority,
      },
      6,
      bySignal,
    );
    s.scores.set(key, score);
  }
  if (
    /css|theme|brand|colors?|app\.xaml|manifest|style|palette|\.csproj/i.test(
      name,
    )
  ) {
    for (const found of text
      .slice(0, 160000)
      .matchAll(/#([a-f0-9]{6})(?![\w])/gi)) {
      const color = found[0].toLowerCase();
      const rgb = color
        .slice(1)
        .match(/../g)
        .map((c) => parseInt(c, 16));
      if (Math.max(...rgb) - Math.min(...rgb) < 48) continue;
      if (s.palette.size >= 128 && !s.palette.has(color)) continue;
      add(
        s.palette,
        color,
        /primary|accent|brand/i.test(
          text.slice(Math.max(0, found.index - 50), found.index),
        )
          ? 6
          : 1,
      );
    }
  }
  return app;
}

const gameSubject =
  /(?:^|[\/_. -])(?:heroes|hero|avatars?|pals?|pets?|characters?|monsters?|creatures?|boss(?:es)?|items?|weapons?|sprites?|outfits?)(?=[\/_. -]|$)/i;
function imageRank(name) {
  const file = name.split("/").at(-1);
  const wordmark =
    /(?:logo|wordmark|brandmark)[-_ ]?(?:black|white|mono(?:chrome)?|light|dark|fullcolor)?\./i.test(
      file,
    );
  const strong =
    /(?:^|\/)(?:appicon(?:fg)?|favicon|icon|logo|ic_launcher(?:_foreground)?)(?:1024)?\./i.test(
      name,
    );
  const platform = /appiconset|1024|resources\/appicon|mipmap-xxxhdpi/i.test(
    name,
  );
  const secondary =
    /(?:demo|template|splash|tinted|dark|horizontal|xamarin|microsoft|placeholder|background)/i.test(
      name,
    );
  return (
    (strong ? 50 : wordmark ? 40 : 0) +
    (gameSubject.test(name) ? 32 : 0) +
    (/logo(?!ut)|icon|launcher|brand|wordmark/i.test(file) ? 25 : 0) +
    (platform ? 14 : 0) +
    (/square|foreground|appiconfg|mark/i.test(name) ? 8 : 0) +
    (/\.png$/i.test(name) ? 5 : /\.svg$/i.test(name) ? 4 : 0) -
    (secondary ? 30 : 0) -
    name.split("/").length
  );
}

// Keep a diverse pool under one global cap, even when the first app in the
// stream has hundreds of icons. Each bucket's best mark gets priority.
function keepArtwork(pool, name, data) {
  if (!data.length || data.length > 1024 ** 2 || samplePath.test(name)) return;
  const bucket =
    dirOf(name).replace(
      /(?:^|\/)(?:assets(?:\.xcassets)?|public|resources|src\/main\/res|icons?|artwork)(?:\/.*)?$/i,
      "",
    ) || ".";
  const list = pool.get(bucket) || [];
  shortList(
    list,
    {
      path: name,
      rank: imageRank(name),
      data,
      gameArt: gameSubject.test(name),
    },
    imageSlots,
    byArt,
  );
  pool.set(bucket, list);
  let n = 0,
    worst;
  for (const [key, items] of pool) {
    n += items.length;
    if (
      !worst ||
      items.length > worst.items.length ||
      (items.length === worst.items.length &&
        byArt(items.at(-1), worst.items.at(-1)) > 0)
    )
      worst = { key, items };
  }
  if (n > imageLimit) {
    worst.items.pop();
    if (!worst.items.length) pool.delete(worst.key);
  }
}

function mergeInto(target, source) {
  for (const key of Object.keys(target.counts))
    target.counts[key] += source.counts[key];
  for (const title of source.titles)
    shortList(target.titles, title, 1, byScore);
  for (const [name, n] of source.detected) add(target.detected, name, n);
  for (const [color, n] of source.palette) add(target.palette, color, n);
  for (const [key, score] of source.scores) {
    const next = target.scores.get(key) || { key, score: 0, files: [] };
    next.score += score.score;
    for (const file of score.files) shortList(next.files, file, 6, bySignal);
    target.scores.set(key, next);
  }
}

const isWatch = (platform) => platform === "watchOS" || platform === "Wear OS";
function summarize(app, origin) {
  const { root, markers, s, candidates } = app;
  const platforms = [
    ...new Set(markers.map((m) => m.platform).filter(Boolean)),
  ].sort(compare);
  const ranked = [...s.scores.values()].sort(
    (a, b) => b.score - a.score || compare(a.key, b.key),
  );
  const strong = ranked.find(
    (item) =>
      !["mobile", "web", "watches"].includes(item.key) &&
      item.score >= Math.max(2, ranked[0].score * 0.12),
  );
  const watch = platforms.some(isWatch);
  const domain = watch
    ? "watches"
    : (strong || ranked[0])?.key ||
      (platforms.includes("Web")
        ? "web"
        : platforms.some((p) =>
              [
                ".NET MAUI",
                "Android",
                "iOS",
                "Expo",
                "Flutter",
                "Mobile",
              ].includes(p),
            )
          ? "mobile"
          : "general");
  const fallback =
    root === "." ? origin.name.split("/").at(-1) : path.posix.basename(root);
  const title = s.titles[0];
  // A watch is a platform. Choose its principal activity separately so a
  // small game bundled with a workout or trail app doesn't dictate the set.
  const activity = ranked.find(({ key }) =>
    ["games", "trails", "fitness"].includes(key),
  )?.key;
  const purpose = domain === "watches" ? activity : domain;
  const gameArt =
    purpose === "games" ||
    (domain === "watches" &&
      !activity &&
      candidates.some((item) => item.gameArt));
  const suggestedCompanion =
    purpose === "trails"
      ? "fieldkit"
      : purpose === "fitness"
        ? "stand"
        : domain === "watches"
          ? "dock"
          : undefined;
  return {
    id: createHash("sha256").update(root).digest("hex").slice(0, 20),
    root,
    title: title?.name || toLabel(fallback) || "Project",
    titleSource: title?.path,
    platforms,
    evidence: markers.slice(0, 8).map((m) => m.path),
    domain,
    gameArt,
    suggestedCompanion,
    workflows: rankedKeys(s.detected),
    signals: ranked.map(({ key, files }) => ({ key, files })),
    colors: rankedKeys(s.palette),
    counts: s.counts,
    candidates: candidates.sort(byArt).slice(0, imageSlots),
  };
}
function applications(markers, dirs, pool) {
  const roots = new Map();
  const owner = (dir) => {
    for (;;) {
      if (roots.has(dir)) return roots.get(dir);
      if (dir === ".") return;
      dir = dirOf(dir);
    }
  };
  const make = (root) => ({ root, markers: [], s: summary(), candidates: [] });
  // Process outer roots first. Platform manifests in a MAUI, Flutter or
  // React Native tree belong to that app. A watch target stays independent.
  for (const marker of markers.sort(
    (a, b) => a.root.length - b.root.length || byScore(a, b),
  )) {
    const { root, platform } = marker;
    const outer = owner(root);
    let app = roots.get(root);
    if (!app && outer) {
      const relative =
        outer.root === "." ? root : root.slice(outer.root.length + 1);
      const crossPlatform = outer.markers.some((m) =>
        [".NET MAUI", "Expo", "Flutter", "Mobile"].includes(m.platform),
      );
      if (
        !isWatch(platform) &&
        crossPlatform &&
        /^(?:platforms\/(?:android|ios|maccatalyst)|(?:android|ios)(?:\/[^/]+)?)$/i.test(
          relative,
        )
      )
        app = outer;
      // An @main entry below a target's Info.plist still belongs to the
      // target. A WatchKit import in a phone app alone is not a new target.
      if (
        /\.swift$/i.test(marker.path) &&
        outer.markers.some(
          (m) =>
            m.platform === platform ||
            (isWatch(m.platform) && !isWatch(platform)),
        )
      )
        app = outer;
    }
    if (!app) {
      app = make(root);
      roots.set(root, app);
    }
    app.markers.push(marker);
  }
  if (!roots.size) roots.set(".", make("."));
  // In a single-project repository a root README and sibling branding
  // folder still describe the application nested in src/.
  const only = roots.size === 1 ? roots.values().next().value : undefined;
  for (const [dir, s] of dirs) {
    const app = only || owner(dir);
    if (app) mergeInto(app.s, s);
  }
  for (const list of pool.values())
    for (const image of list)
      (only || owner(dirOf(image.path)))?.candidates.push(image);
  const apps = [...roots.values()];
  const hasWatch = apps.some((app) =>
    app.markers.some((m) => isWatch(m.platform)),
  );
  for (const app of apps) {
    app.markers.sort(byScore);
    const { counts } = app.s;
    const watch = app.markers.some((m) => isWatch(m.platform));
    const mobile = app.markers.some(
      (m) => m.platform === "iOS" || m.platform === "Android",
    );
    const title = app.s.titles[0]?.name || path.posix.basename(app.root);
    const generic =
      /^(?:phone|mobile|watch|wear|ios|android)(?:[ ._-]*app(?:lication)?)?$/i.test(
        title,
      );
    const tooling =
      /(?:^|\/)(?:tools?|scripts?|utilities)(?:\/|$)|(?:^|[./_-])(?:api|server|backend|cli)$/i.test(
        app.root,
      );
    // Keep helper targets selectable. Prefer the wearable to a generic
    // host, while a named phone product still wins over its companion.
    app.score =
      (app.markers[0]?.score || 0) +
      Math.min(8, counts.code) +
      Math.min(4, counts.documents) +
      Math.min(2, counts.visuals) -
      (tooling ? 28 : 0) -
      (watch ? (generic ? 14 : 8) : hasWatch && mobile && generic ? 25 : 0);
  }
  return apps.sort(
    (a, b) =>
      b.score - a.score ||
      b.s.counts.code - a.s.counts.code ||
      b.s.counts.visuals - a.s.counts.visuals ||
      compare(a.root, b.root),
  );
}

function pathIssue(name) {
  if (typeof name !== "string" || name.length > 2000) return "unsafe names";
  const parts = name.split("/");
  if (
    parts.some((p) => !p || p === ".." || p === "." || /[\\\0-\x1f:]/.test(p))
  )
    return "unsafe names";
  if (parts.some((p) => excluded.test(p))) return "build or dependency files";
  if (parts.some((p) => protectedName.test(p)))
    return "sensitive or generated files";
}

function gameImage(name, size) {
  return (
    !pathIssue(name) &&
    imageType.test(name) &&
    !samplePath.test(name) &&
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= 4 * 1024 ** 2
  );
}

function inventory(emit = () => {}) {
  const counts = totals(),
    skipped = {},
    dirs = new Map(),
    pool = new Map(),
    gameFiles = new Set(),
    markers = [];
  let last = 0,
    gameBytes = 0;
  function skip(key) {
    skipped[key] = (skipped[key] || 0) + 1;
  }
  function plan(name, size) {
    counts.seen++;
    if (Date.now() - last > 180) {
      last = Date.now();
      emit({ ...counts });
    }
    const issue = pathIssue(name);
    if (issue) return skip(issue);
    const base = path.posix.basename(name);
    const image = imageType.test(base);
    const doc =
      /\.(mdx?|adoc|rst|txt)$/i.test(name) ||
      /^(readme|license|changelog)$/i.test(base);
    if (!image && !doc && !textType.test(base) && base.includes(".")) {
      counts.other++;
      return;
    }
    if (
      !Number.isSafeInteger(size) ||
      size < 0 ||
      size > (image ? 4 : 2) * 1024 ** 2
    )
      return skip("size limit");
    if (counts.readBytes + size > 512 * 1024 ** 2) return skip("read budget");
    const dir = dirOf(name);
    if (dirs.size >= 16384 && !dirs.has(dir))
      return skip("directory evidence limit");
    counts.readBytes += size;
    return (data) => {
      if (data.length !== size) return skip("changed files");
      const text = image
        ? ""
        : data.toString(
            data[0] === 255 && data[1] === 254 ? "utf16le" : "utf8",
          );
      if (text.includes("\0")) return skip("binary files");
      const s = dirs.get(dir) || summary();
      dirs.set(dir, s);
      const type = image ? "visuals" : doc ? "documents" : "code";
      counts[type]++;
      s.counts[type]++;
      s.counts.seen++;
      s.counts.readBytes += size;
      if (image) {
        // Include shared art across targets without widening the shortlist
        // or keeping another copy of the image data in memory.
        if (size && !samplePath.test(name) && !gameFiles.has(name)) {
          const bytes = Buffer.byteLength(name);
          if (
            gameFiles.size >= gameFileLimit ||
            gameBytes + bytes > gamePathBudget
          )
            skip("game artwork index");
          else {
            gameFiles.add(name);
            gameBytes += bytes;
          }
        }
        return keepArtwork(pool, name, data);
      }
      const app = addText(s, name, text.replace(/^\uFEFF/, ""), doc);
      if (app) {
        if (markers.length < 4096) markers.push(app);
        else skip("manifest evidence limit");
      }
    };
  }
  function result(origin) {
    if (!counts.code && !counts.documents && !counts.visuals)
      throw new Error(
        "No readable code, documents or artwork found. Choose the project root.",
      );
    const ranked = applications(markers, dirs, pool);
    if (ranked.length > appLimit)
      skipped["app shortlist"] = ranked.length - appLimit;
    const apps = ranked.slice(0, appLimit).map((app) => summarize(app, origin));
    const {
      title,
      titleSource,
      domain,
      gameArt,
      suggestedCompanion,
      signals,
      workflows,
      colors,
      candidates,
    } = apps[0];
    return {
      origin,
      title,
      titleSource,
      domain,
      gameArt,
      suggestedCompanion,
      gameFiles: [...gameFiles].sort(compare),
      signals,
      workflows,
      domainNames,
      counts,
      skipped,
      colors,
      candidates,
      apps,
    };
  }
  return { plan, skip, result };
}

// Callers reject links and check the lstat size against their own read budget.
// A changing file must not grow past that budget between lstat and a read.
async function readBounded(full, stat, signal) {
  signal.throwIfAborted();
  if (!stat.isFile() || stat.isSymbolicLink())
    throw new Error("Expected a regular file.");
  const handle = await fs.open(full, "r");
  try {
    const current = await handle.stat();
    if (
      !current.isFile() ||
      current.dev !== stat.dev ||
      current.ino !== stat.ino ||
      current.size !== stat.size
    )
      throw new Error("Project file changed.");
    const data = Buffer.allocUnsafe(stat.size);
    for (let offset = 0; offset < data.length;) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(
        data,
        offset,
        Math.min(256 * 1024, data.length - offset),
        offset,
      );
      if (!bytesRead) throw new Error("Project file changed.");
      offset += bytesRead;
    }
    await unchanged({
      path: full,
      mtime: stat.mtimeMs,
      ctime: stat.ctimeMs,
      size: stat.size,
    });
    signal.throwIfAborted();
    return data;
  } finally {
    await handle.close();
  }
}

async function visitFolder(root, inv, signal) {
  signal.throwIfAborted();
  await rejectLinks(root);
  const base = await fs.realpath(root);
  if (!(await fs.stat(base)).isDirectory())
    throw new Error("Choose a project folder.");
  const queue = [base];
  while (queue.length) {
    signal.throwIfAborted();
    const dir = queue.pop();
    try {
      await rejectLinks(dir);
      for await (const entry of await fs.opendir(dir)) {
        signal.throwIfAborted();
        const full = path.join(dir, entry.name);
        if (entry.isSymbolicLink()) {
          inv.skip("links");
          continue;
        }
        if (entry.isDirectory()) {
          if (excluded.test(entry.name) || protectedName.test(entry.name))
            inv.skip("excluded folders");
          else queue.push(full);
        } else if (entry.isFile()) {
          try {
            const stat = await fs.lstat(full);
            if (!stat.isFile() || stat.isSymbolicLink()) {
              inv.skip("links");
              continue;
            }
            const accept = inv.plan(
              path.relative(base, full).split(path.sep).join("/"),
              stat.size,
            );
            if (!accept) continue;
            const data = await readBounded(full, stat, signal);
            signal.throwIfAborted();
            accept(data);
          } catch {
            signal.throwIfAborted();
            inv.skip("unreadable or changed files");
          }
        }
      }
    } catch (err) {
      signal.throwIfAborted();
      if (dir === base) throw err;
      inv.skip("unreadable folders");
    }
  }
  return { name: path.basename(base), folder: base };
}
async function analyze(input, signal, emit) {
  const inv = inventory(emit);
  const origin = input.folder
    ? await visitFolder(input.folder, inv, signal)
    : await visitGitHub(input.github, inv, signal);
  signal.throwIfAborted();
  return inv.result(origin);
}
module.exports = { analyze, inventory, readBounded, domainNames, gameImage };
