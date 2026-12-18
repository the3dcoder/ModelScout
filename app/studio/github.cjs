const { spawn } = require("node:child_process");
const { entries: readEntries } = require("tar-reader");

function repositoryName(value) {
  const name = String(value || "")
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[\w.-]{1,100}$/.test(name) ||
    /^\.+$/.test(name.split("/")[1])
  )
    throw new Error("Choose a GitHub project or enter owner/repository.");
  return name;
}

async function github(endpoint, signal, consume, raw = false) {
  signal.throwIfAborted();
  const controller = new AbortController();
  const combined = AbortSignal.any([
    signal,
    controller.signal,
    AbortSignal.timeout(420000),
  ]);
  const child = spawn(
    "gh",
    // gh attempts a UTF-8 JSON transform for +json media types, even on a PNG.
    [
      "api",
      "--hostname",
      "github.com",
      "--method",
      "GET",
      ...(raw ? ["-H", "Accept: application/vnd.github.raw"] : []),
      endpoint,
    ],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
      signal: combined,
      env: {
        ...process.env,
        GH_PROMPT_DISABLED: "1",
        GH_NO_UPDATE_NOTIFIER: "1",
        GH_NO_EXTENSION_UPDATE_NOTIFIER: "1",
      },
    },
  );
  const complete = new Promise((resolve, reject) => {
    child.once("error", (err) =>
      reject(
        new Error(
          err.code === "ENOENT"
            ? "Install GitHub CLI and sign in with gh auth login, or choose a local folder."
            : "GitHub request interrupted.",
        ),
      ),
    );
    child.once("close", (code) =>
      code === 0
        ? resolve()
        : reject(
            new Error(
              "GitHub could not open this project. Check the name, connection and gh auth status.",
            ),
          ),
    );
  });
  try {
    const [data] = await Promise.all([consume(child.stdout), complete]);
    return data;
  } finally {
    controller.abort();
  }
}

async function api(endpoint, signal) {
  return github(endpoint, signal, async (stream) => {
    const chunks = [];
    let length = 0;
    for await (const data of stream) {
      length += data.length;
      if (length > 8 * 1024 ** 2)
        throw new Error("GitHub metadata exceeds 8 MiB.");
      chunks.push(data);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      throw new Error(
        "Cannot read this GitHub response. Check gh auth status.",
      );
    }
  });
}

async function listProjects(signal) {
  const projects = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await api(
      "user/repos?affiliation=owner&sort=pushed&per_page=100&page=" + page,
      signal,
    );
    for (const repo of batch) {
      if (!repo.archived && !repo.fork)
        projects.push({
          name: repositoryName(repo.full_name),
          private: repo.private === true,
        });
    }
    if (batch.length < 100) break;
  }
  return projects;
}

// Consume the transport archive in memory. No checkout, extraction, hooks or nested archives.
async function visitSnapshot(stream, inventory, signal) {
  signal.throwIfAborted();
  let total = 0,
    entries = 0,
    prefix;
  for await (const entry of readEntries(stream, {
    strict: true,
    platform: "posix",
  })) {
    signal.throwIfAborted();
    if (++entries > 250000 || (total += entry.size) > 2 * 1024 ** 3) {
      throw new Error(
        "Repository exceeds 250,000 entries or 2 GiB. Open a local project folder instead.",
      );
    }
    // GitHub archives have one wrapper directory. Never strip arbitrary
    // path components and let an absolute or mixed-root path masquerade
    // as an app manifest in that directory.
    const slash = entry.path.indexOf("/");
    const wrapper = entry.path.slice(0, slash);
    if (
      slash < 1 ||
      wrapper === "." ||
      wrapper === ".." ||
      /[\\\0-\x1f:]/.test(wrapper) ||
      (prefix && wrapper !== prefix)
    ) {
      inventory.skip("unsafe names");
      continue;
    }
    prefix = wrapper;
    const name = entry.path.slice(slash + 1);
    if (!name || entry.type === "Directory") continue;
    if (entry.type !== "File" && entry.type !== "OldFile") {
      inventory.skip("links");
      continue;
    }
    const accept = inventory.plan(name, entry.size);
    signal.throwIfAborted();
    if (accept) {
      const data = await entry.bytes();
      signal.throwIfAborted();
      accept(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    }
  }
  signal.throwIfAborted();
}

async function visitGitHub(value, inventory, signal) {
  const name = repositoryName(value);
  const commit = await api("repos/" + name + "/commits/HEAD", signal);
  if (!/^[a-f0-9]{40}$/.test(commit.sha))
    throw new Error("Unable to identify the current GitHub commit.");
  await github("repos/" + name + "/tarball/" + commit.sha, signal, (stream) =>
    visitSnapshot(stream, inventory, signal),
  );
  return { name, revision: commit.sha };
}
function artworkEndpoint({ name, revision }, relative) {
  if (
    !/^[0-9a-f]{40}$/.test(revision) ||
    typeof relative !== "string" ||
    relative
      .split("/")
      .some((p) => !p || p === "." || p === ".." || /[\\:\x00-\x1f]/.test(p))
  )
    throw new Error("Reopen the repository and select artwork again.");
  return (
    "repos/" +
    repositoryName(name) +
    "/contents/" +
    relative.split("/").map(encodeURIComponent).join("/") +
    "?ref=" +
    revision
  );
}
async function githubArtwork(origin, relative, signal) {
  return github(
    artworkEndpoint(origin, relative),
    signal,
    async (stream) => {
      const parts = [];
      let size = 0;
      for await (const part of stream) {
        signal.throwIfAborted();
        size += part.length;
        if (size > 4 * 1024 ** 2)
          throw new Error("Choose an image up to 4 MiB.");
        parts.push(part);
      }
      const bytes = Buffer.concat(parts);
      if (
        !bytes.length ||
        bytes
          .toString("ascii", 0, 60)
          .startsWith("version https://git-lfs.github.com/")
      )
        throw new Error("Open the original image from a local checkout.");
      return bytes;
    },
    true,
  );
}
module.exports = {
  repositoryName,
  listProjects,
  visitGitHub,
  visitSnapshot,
  githubArtwork,
  artworkEndpoint,
};
