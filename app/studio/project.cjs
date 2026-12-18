const fs = require("node:fs/promises");
const path = require("node:path");
const { rejectLinks, unchanged } = require("../files.cjs");
const { visitGitHub } = require("./github.cjs");

const excluded =
  /^(?:\.git|\.vs|\.idea|\.nuget|\.gradle|\.next|node_modules|build|packages\.cache|deriveddata|obj|bin|vendor|pods|dist|coverage|release|\.test-data|\.local|artifacts|__pycache__|\.venv|\.cache|\.build|\.swiftpm|\.dart_tool|\.expo|target)$/i;
const protectedName =
  /(?:^\.env|^\.npmrc|^\.netrc|^\.ssh$|^\.aws$|^id_(rsa|ecdsa|ed25519)|^google-services\.json|^GoogleService-Info\.plist|auth\.json|secret|credential|password|private.?key|keystore|\.pfx$|\.p12$|\.pem$|\.key$|\.mobileprovision$|\.jks$|\.lock$|lock\.json$|\.min\.(js|css)$|\.map$)/i;
const imageType = /\.(png|webp|jpe?g|svg|gif|bmp|ico)$/i;
const textType =
  /\.(mdx?|rst|txt|adoc|html?|jsonc?|xml|ya?ml|plist|toml|csproj|fsproj|vbproj|pbxproj|gradle|kts|cs|xaml|dart|vue|svelte|[mc]?[jt]sx?|swift|kt|java|py|rb|rs|gd|lua|go|cpp|c|cc|h|m|mm|css|scss|sass|less|php|sql|sh|ps1|razor|tsx|fs|astro|godot|webmanifest|strings|properties|resx|axaml|conf|cfg|ini|shader|glsl|jsonl|csv|jsx?|tf|ex|erl|clj|pl|r|scala|graphql|proto|vb|cshtml|config|sln|swiftinterface|ipynb|swiftpm)$/i;
const domains = {
  trails:
    /geocach(?:e|ing|es)?|adventure\s?cache|hide\s*(a\s*)?cache|cache\s?(?:find|container|hunt|log|trail)|treasure.?hunt|trail.?clue|waypoint|trackable/i,
  fitness:
    /workout|strength.?train|repetition|rest.?timer|bench.?press|exercise|fitness|weight.?lift|log.?sets|dumbbell/i,
  games:
    /phaser|unityengine|gameplay|gamestate|sprite|godot|spritekit|level.?up|puzzle|role.playing|game.?scene|player.?score/i,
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
function inventory(emit = () => {}) {
  const counts = {
    seen: 0,
    documents: 0,
    code: 0,
    visuals: 0,
    other: 0,
    readBytes: 0,
  };
  const skipped = {};
  const candidates = [],
    titles = [],
    palette = new Map(),
    detected = new Map();
  const scores = Object.fromEntries(
    Object.keys(domains).map((key) => [key, { key, score: 0, files: [] }]),
  );
  let last = 0;
  function skip(key) {
    skipped[key] = (skipped[key] || 0) + 1;
  }
  function plan(name, size) {
    counts.seen++;
    if (Date.now() - last > 180) {
      last = Date.now();
      emit({ ...counts });
    }
    const parts = name.split("/"),
      base = parts.at(-1);
    if (
      name.length > 2000 ||
      parts.some((p) => !p || p === ".." || p === "." || /[\\\0-\x1f:]/.test(p))
    )
      return skip("unsafe names");
    if (parts.some((p) => excluded.test(p)))
      return skip("build or dependency files");
    if (parts.some((p) => protectedName.test(p)))
      return skip("sensitive or generated files");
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
    counts.readBytes += size;
    return (data) => {
      if (data.length !== size) return skip("changed files");
      if (image) {
        counts.visuals++;
        const rank =
          (/(?:^|\/)(?:appicon(?:fg)?|favicon|icon|logo)(?:1024)?\./i.test(name)
            ? 50
            : 0) +
          (/(?:logo|icon|launcher|brand|wordmark)/i.test(name) ? 25 : 0) +
          (/appiconset|1024|resources\/appicon/i.test(name) ? 14 : 0) +
          (/(?:square|foreground|appiconfg|mark)/i.test(name) ? 8 : 0) +
          (/\.png$/i.test(name) ? 5 : 0) +
          (/\.svg$/i.test(name) ? 4 : 0) -
          (/(?:test|sample|demo|template|splash|tinted|dark|horizontal|xamarin|microsoft|placeholder|background)/i.test(
            name,
          )
            ? 30
            : 0) -
          parts.length;
        if (
          size > 0 &&
          size <= 1024 ** 2 &&
          (candidates.length < 20 || rank > candidates.at(-1).rank)
        ) {
          candidates.push({ path: name, rank, data });
          candidates.sort(
            (a, b) => b.rank - a.rank || a.path.localeCompare(b.path),
          );
          if (candidates.length > 20) candidates.pop();
        }
        return;
      }
      const text =
        data[0] === 255 && data[1] === 254
          ? data.toString("utf16le")
          : data.toString("utf8");
      if (text.includes("\0")) return skip("binary files");
      counts[doc ? "documents" : "code"]++;
      const docMain = /^readme(?:\..*)?$/i.test(base);
      const metadata =
        /^(?:package|app|manifest|project)\.json$|\.webmanifest$|^info\.plist$|\.csproj$|^androidmanifest\.xml$/i.test(
          base,
        );
      const priority = docMain ? 8 : metadata ? 7 : doc ? 3 : 1;
      const title = (value, w) => {
        if (validTitle(value))
          titles.push({
            name: value.trim(),
            path: name,
            score:
              w -
              parts.length -
              (/test|example|sample|demo/i.test(name) ? 25 : 0),
          });
      };
      if (metadata) {
        if (/\.(json|webmanifest)$/i.test(base)) {
          try {
            const obj = JSON.parse(text);
            title(
              obj.expo?.name ||
                obj.productName ||
                obj.build?.productName ||
                obj.displayName ||
                obj.short_name,
              55,
            );
            title(obj.name, base === "package.json" ? 18 : 45);
          } catch {}
        }
        title(
          text.match(
            /<ApplicationTitle>\s*([^<]{1,75})\s*<\/ApplicationTitle>/i,
          )?.[1],
          60,
        );
        title(
          text.match(
            /<key>CFBundleDisplayName<\/key>\s*<string>([^<]{1,75})/i,
          )?.[1],
          55,
        );
        title(text.match(/android:label="([^"@]{1,75})"/)?.[1], 49);
      }
      if (docMain) title(text.match(/^#\s+([^#\r\n]{1,75})\s*$/m)?.[1], 37);
      if (/index\.html?$/i.test(name))
        title(text.match(/<title>([^<]{1,75})<\/title>/i)?.[1], 36);
      const testFile =
        /(?:^|\/)(?:test[s]?|examples?|samples?|fixtures?|mock[s]?)(?:\/|\.)/i.test(
          name,
        );
      if (!testFile)
        for (const [feature, pattern] of Object.entries(features)) {
          if (pattern.test(name) || pattern.test(text))
            detected.set(feature, (detected.get(feature) || 0) + priority);
        }
      if (!testFile)
        for (const [key, match] of Object.entries(domains)) {
          const hit = match.exec(name + "\n" + text);
          if (!hit) continue;
          const score = scores[key];
          score.score += priority;
          if (score.files.length < 6 || priority > score.files.at(-1).weight) {
            score.files.push({
              path: name,
              signal: hit[0].slice(0, 40),
              weight: priority,
            });
            score.files.sort(
              (a, b) => b.weight - a.weight || a.path.localeCompare(b.path),
            );
            score.files = score.files.slice(0, 6);
          }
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
            .map((s) => parseInt(s, 16));
          if (Math.max(...rgb) - Math.min(...rgb) < 48 || palette.size > 3000)
            continue;
          palette.set(
            color,
            (palette.get(color) || 0) +
              (/primary|accent|brand/i.test(
                text.slice(Math.max(0, found.index - 50), found.index),
              )
                ? 6
                : 1),
          );
        }
      }
    };
  }
  function result(origin) {
    if (!counts.code && !counts.documents && !counts.visuals)
      throw new Error(
        "No readable code, documents or artwork found. Choose the project root.",
      );
    const ranked = Object.values(scores)
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score);
    const title = titles.sort(
      (a, b) => b.score - a.score || a.path.localeCompare(b.path),
    )[0];
    const strong = ranked.filter(
      (s) =>
        !["mobile", "web", "watches"].includes(s.key) &&
        s.score >= Math.max(2, ranked[0].score * 0.12),
    );
    const domain = (strong[0] || ranked[0])?.key || "general";
    const workflows = [...detected]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 6);
    return {
      origin,
      title: title?.name || toLabel(origin.name.split("/").at(-1)) || "Project",
      titleSource: title?.path,
      domain,
      signals: ranked.map(({ key, files }) => ({ key, files })),
      workflows,
      domainNames,
      counts,
      skipped,
      colors: [...palette]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([c]) => c),
      candidates,
    };
  }
  return { plan, skip, result };
}

async function visitFolder(root, inv, signal) {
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
            const data = await fs.readFile(full, { signal });
            await unchanged({
              path: full,
              mtime: stat.mtimeMs,
              ctime: stat.ctimeMs,
              size: stat.size,
            });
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
module.exports = { analyze, inventory };
