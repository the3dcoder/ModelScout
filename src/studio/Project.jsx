import React, { useState } from "react";
import {
  FolderOpen,
  GitBranch,
  LockKeyhole,
  ArrowRight,
  CircleCheck,
  ScanSearch,
  FileCode2,
  Gamepad2,
  BookOpen,
} from "lucide-react";

const api = window.scout;
const quantity = (value, unit) =>
  value.toLocaleString() + " " + unit + (value === 1 ? "" : "s");
function EvidenceCounts({ counts, scope }) {
  return (
    <p>
      {scope} · {quantity(counts.documents, "document")},{" "}
      {quantity(counts.code, "source or config file")},{" "}
      {quantity(counts.visuals, "image")}
      {counts.other ? ", " + quantity(counts.other, "other file") : ""}.
    </p>
  );
}
export function Start({ run, load, progress, busy, openArtwork, openCatalog }) {
  const [repos, setRepos] = useState(null),
    [name, setName] = useState("");
  const read = (github) =>
    run("Reading project", async () => {
      const project = await api.studioRead(github);
      if (project) load(project);
    });
  const matches = repos?.filter((r) =>
    r.name.toLowerCase().includes(name.trim().toLowerCase()),
  );
  return (
    <div className="studio-start">
      <div className="studio-intro">
        <div className="studio-sketch" aria-hidden="true">
          <svg viewBox="0 0 360 264" fill="none">
            <defs>
              <pattern
                id="ruler"
                x="0"
                y="0"
                width="16"
                height="16"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r=".86" fill="#618799" opacity=".55" />
              </pattern>
            </defs>
            <path d="M0 0h360v264H0z" fill="url(#ruler)" />
            <g stroke="#72a7b8" strokeWidth="1" strokeDasharray="4 5">
              <path d="M54 36v180m249-180v180M36 120l296-32M176 17v231M16 190l310-31" />
            </g>
            <g
              transform="rotate(-9 180 138)"
              stroke="#88c4cf"
              strokeLinejoin="round"
              strokeWidth="1.4"
            >
              <path d="M65 142v22a115 54 0 0 0 230 0v-22" fill="#245267" />
              <ellipse cx="180" cy="142" rx="115" ry="54" fill="#163c50" />
              <ellipse cx="180" cy="142" rx="107" ry="48" />
              <path d="M77 132v10a103 45 0 0 0 206 0v-10" fill="#1a485e" />
              <ellipse cx="180" cy="132" rx="103" ry="45" fill="#2a5a6d" />
              <ellipse cx="180" cy="132" rx="96" ry="39" />
              <path
                d="M121 112l49-21 66 18-29 33-47 8-39-19z"
                fill="#ad753c"
                stroke="#ffe4b5"
              />
              <path
                d="M121 112l59-30 56 27-29 25-47 8z"
                fill="#efb95b"
                stroke="#ffe4b5"
              />
              <path
                d="M121 112l39 10 20-40 27 35 29-8m-76 13 47-5v17m-47-12v20"
                stroke="#79552d"
              />
              <path d="M78 164v17m9-10v17m10-11v17m11-11v17m12-12v16m13-14v17m13-14v17m14-16v17m14-16v17m14-17v17m14-18v17m13-18v17m13-19v16m13-20v16m13-21v16m12-23v16m11-24v16" />
            </g>
            <path d="M215 64l26-25h63M78 196l-19 22H20" stroke="#9cc8d6" />
            <circle cx="215" cy="64" r="3" fill="#fed499" />
            <circle cx="78" cy="196" r="3" fill="#fed499" />
          </svg>
        </div>
        <h1>From app to object</h1>
        <p>
          Turn your project’s artwork and features into a branded piece and a
          practical companion.
        </p>
      </div>
      <section>
        <h1>Choose a project</h1>
        <p>
          Read a GitHub snapshot or a folder on this PC. Your library and
          project files stay in place.
        </p>
        <div className="studio-pickers">
          <button
            className="button primary"
            disabled={!!busy}
            onClick={() =>
              run("Loading repositories", async () =>
                setRepos(await api.studioRepos()),
              )
            }
          >
            <GitBranch size={17} /> Browse GitHub
          </button>
          <button
            className="button"
            disabled={!!busy}
            onClick={() => read(null)}
          >
            <FolderOpen size={17} /> Open folder
          </button>
        </div>
        <div className="studio-pickers">
          <button className="button" disabled={!!busy} onClick={openArtwork}>
            <Gamepad2 size={17} /> Game artwork
          </button>
          <button className="button" disabled={!!busy} onClick={openCatalog}>
            <BookOpen size={17} /> Print catalog
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !busy) read(name);
          }}
        >
          <label>
            GitHub repository
            <div className="studio-inline">
              <input
                value={name}
                placeholder="Filter or enter owner/repository"
                onChange={(e) => setName(e.target.value)}
                disabled={!!busy}
              />
              <button
                className="button"
                aria-label="Read repository"
                disabled={!!busy || !name.trim()}
              >
                <ArrowRight size={16} />
              </button>
            </div>
          </label>
        </form>
        {repos && (
          <div className="repo-list">
            {matches.map((r) => (
              <button
                key={r.name}
                disabled={!!busy}
                onClick={() => read(r.name)}
              >
                <span>{r.name}</span>
                {r.private ? (
                  <LockKeyhole size={14} aria-label="Private" />
                ) : (
                  <GitBranch size={14} />
                )}
              </button>
            ))}
            {!matches.length && (
              <p>Enter the full project name above or choose a folder.</p>
            )}
          </div>
        )}
        {busy === "Reading project" && (
          <p role="status">
            <ScanSearch size={18} />{" "}
            {progress
              ? progress.seen.toLocaleString() + " files inspected"
              : "Opening project…"}{" "}
          </p>
        )}
        <p className="studio-small">
          GitHub uses your signed-in GitHub CLI account. Code and documents are
          analyzed locally. Build outputs, credentials and linked folders are
          skipped.
        </p>
      </section>
    </div>
  );
}

export function Evidence({
  project,
  domain,
  setDomain,
  trace,
  selected,
  select,
  inverted,
  invert,
  threshold,
  setThreshold,
  custom,
  pickArt,
  openArtwork,
  openCatalog,
  chooseApp,
}) {
  const { origin, counts, signals, candidates } = project;
  return (
    <>
      <section className="studio-section">
        <div className="studio-project">
          <FileCode2 size={19} />
          <h2>{project.title}</h2>
        </div>
        <p className="studio-small" title={origin.revision || origin.folder}>
          {project.starter
            ? "Local catalog history"
            : origin.artKey
              ? [project.subject, "Local artwork history"]
                  .filter(Boolean)
                  .join(" · ")
              : origin.name}{" "}
          {origin.revision && " · " + origin.revision.slice(0, 8)}
        </p>
        {project.apps.length > 1 && (
          <div className="studio-apps">
            <label>
              Application · {project.apps.length} found
              <select
                aria-label="Application"
                value={project.appId}
                onChange={(e) => chooseApp(e.target.value)}
              >
                {project.apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.title} · {app.root}
                  </option>
                ))}
              </select>
            </label>
            <p className="studio-small">
              {[...project.platforms, project.root].join(" · ")}
            </p>
            <p className="studio-small">
              Builds save to local History. Rebuild previews after switching.
              Unbuilt edits stay in memory until you close or change projects.
            </p>
          </div>
        )}
        <label>
          Project type
          <select
            aria-label="Project type"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
          >
            {Object.entries(project.domainNames).map(([k, name]) => (
              <option value={k} key={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button className="button open-prints" onClick={openCatalog}>
          <BookOpen size={15} /> Print catalog <ArrowRight size={15} />
        </button>
        {!project.starter && (
          <details>
            <summary>{quantity(counts.seen, "file")} · View evidence</summary>
            <EvidenceCounts counts={counts} scope="Entire project" />
            {project.apps.length > 1 && (
              <EvidenceCounts counts={project.appCounts} scope="This app" />
            )}
            {project.evidence.map((path) => (
              <p key={path}>{path}</p>
            ))}
            {project.workflows.length > 0 && (
              <p>Possible features include {project.workflows.join(", ")}.</p>
            )}
            {origin.artKey ? (
              <p>Reopen the same source to view these revisions.</p>
            ) : (
              <p>
                Game artwork lists {quantity(project.gameFiles.length, "image")}{" "}
                across the project. The reader limits each text file to 2 MiB
                and total content to 512 MiB.
              </p>
            )}
            {project.titleSource && <p>Title from {project.titleSource}</p>}
            {Object.entries(project.skipped).map(([label, n]) => (
              <div key={label}>
                {n} skipped · {label}
              </div>
            ))}
            {signals.map((s) => (
              <div key={s.key} className="studio-signals">
                <strong>{project.domainNames[s.key]}</strong>
                {s.files.slice(0, 3).map((f) => (
                  <p key={f.path}>
                    {f.signal} · {f.path}
                  </p>
                ))}
              </div>
            ))}
          </details>
        )}
      </section>
      <section className="studio-section">
        <h2>Artwork</h2>
        <div className="mark-compare">
          {["source", "outline"].map((key, i) => (
            <figure key={key}>
              <div>
                {trace?.[key] && (
                  <img
                    src={trace[key]}
                    alt={i ? "Raised outline" : "Selected artwork"}
                  />
                )}
              </div>
              <figcaption>{i ? "Raised outline" : "Source"}</figcaption>
            </figure>
          ))}
        </div>
        <label>
          Emblem
          <select
            aria-label="Emblem"
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            <option value="initials">Project initials</option>
            {custom && <option value="custom">Designed mark</option>}
            {candidates.map((c, i) => (
              <option value={i} key={c.id || c.path} title={c.path}>
                {c.gameArt ? "Game art · " : ""}
                {c.path.split("/").at(-1)} · {i + 1}
              </option>
            ))}
          </select>
        </label>
        {candidates[selected] && (
          <p className="studio-small asset-path">{candidates[selected].path}</p>
        )}
        <button className="button" onClick={pickArt}>
          <FolderOpen size={15} />
          Choose artwork
        </button>
        <button className="button" onClick={openArtwork}>
          <Gamepad2 size={15} /> Game artwork
        </button>
        <label className="range-label">
          Contrast threshold <span>{threshold}</span>
          <input
            type="range"
            min="12"
            max="245"
            value={threshold}
            onChange={(e) => setThreshold(+e.target.value)}
          />
        </label>
        <label className="studio-check">
          <input
            type="checkbox"
            checked={inverted}
            onChange={(e) => invert(e.target.checked)}
          />
          Invert outline
        </label>
        {trace?.error && (
          <p role="alert" className="studio-error">
            {trace.error}
          </p>
        )}
        {!trace?.error && trace && (
          <p className="studio-small">
            <CircleCheck size={14} /> Outline ready for review
          </p>
        )}
        {trace?.detail && (
          <p className="studio-small">
            Standee includes a second level of raised detail.
          </p>
        )}
      </section>
    </>
  );
}
