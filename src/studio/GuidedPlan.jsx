import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  DraftingCompass,
  Layers3,
  RotateCcw,
  Search,
  ScanEye,
} from "lucide-react";
import { Research, Key } from "./Providers";
import { fitNote } from "../../app/studio/fit-notes.mjs";
import "./guided-plan.css";

export function startPlan({ p, domain, brief, signature, candidate, options }) {
  const gameArt = !!(
    p.gameArt ||
    candidate?.cropped ||
    domain === "games" ||
    candidate?.mode === "game"
  );
  return {
    domain,
    signature,
    originalBrief: brief,
    brief: brief.replace(/^Preferred families:.*\n/m, ""),
    goal: "",
    gameArt,
    subject: candidate?.subject ?? p.subject ?? "",
    companion:
      domain === p.domain && p.suggestedCompanion
        ? p.suggestedCompanion
        : domain === "trails"
          ? "fieldkit"
          : options.pairs[domain][1],
    provider: "local",
    attach: false,
    search: false,
  };
}
function invalidPair(pair, designs, trace) {
  if (!pair.name.trim()) return "Name the direction.";
  for (const c of pair.concepts) {
    if (!c.title.trim()) return "Give both models a name.";
    if (c.kind === "figurine" && c.values.height > trace.maxHeight)
      return trace.maxHeight < 35
        ? "Crop to one upright subject or change the standee family."
        : "Choose a height up to " +
            trace.maxHeight +
            " mm for this silhouette.";
    for (const [k, f] of Object.entries(designs[c.kind].fields)) {
      const value = c.values[k];
      if (
        !Number.isFinite(value) ||
        (f.options
          ? !f.options.includes(value)
          : value < f.min || value > f.max)
      )
        return (
          f.label +
          " needs " +
          (f.options ? "a preset." : f.min + "–" + f.max + " mm.")
        );
    }
  }
}
function Sketch({ pair, trace }) {
  const c = pair.concepts[0];
  return (
    <svg viewBox="-8 -8 116 116" width="54" height="54" aria-hidden="true">
      {c.kind === "figurine" ? (
        <>
          <rect x="4" y="87" width="92" height="10" rx="4" fill={c.color} />
          <image x="4" y="-2" width="92" height="92" href={trace.outline} />
        </>
      ) : (
        <>
          {c.outline ? (
            <polygon
              points={c.outline.map((p) => p.join(",")).join(" ")}
              fill={c.color}
            />
          ) : (
            <circle cx="50" cy="50" r="47" fill={c.color} />
          )}
          <circle cx="50" cy="50" r="30" fill="#f9f0d9" />
          <image x="28" y="28" width="44" height="44" href={trace.outline} />
        </>
      )}
    </svg>
  );
}
function fieldDefaults(design) {
  return Object.fromEntries(
    Object.entries(design.fields).map(([key, f]) => [key, f.value]),
  );
}
function Piece({ concept: c, designs, change, original, edited, all }) {
  const spec = designs[c.kind];
  const label = spec.goal;
  const swap = (kind) => {
    if (kind === original.kind) return change(original);
    const d = designs[kind];
    change({
      kind,
      title: d.title,
      color: c.color,
      motif: c.motif,
      values: fieldDefaults(d),
      reason: d.note,
      critique: "Check the revised measurements and print orientation.",
      sculpt:
        "A sculptural " +
        d.title +
        " incorporating the selected project motif on a wide base.",
    });
  };
  return (
    <section className="plan-piece" aria-label={label + " model"}>
      <div>
        <strong>{label}</strong>
        <label>
          <input
            type="color"
            aria-label={label + " color"}
            value={c.color}
            onChange={(e) => change({ ...c, color: e.target.value })}
          />
        </label>
      </div>
      <label>
        Model name
        <input
          aria-label={label + " name"}
          maxLength={80}
          value={c.title}
          onChange={(e) => change({ ...c, title: e.target.value })}
        />
      </label>
      <label>
        Model family
        <select
          aria-label={label + " family"}
          value={c.kind}
          onChange={(e) => swap(e.target.value)}
        >
          {Object.entries(designs)
            .filter(([, d]) => d.goal === label)
            .map(([id, d]) => (
              <option key={id} value={id}>
                {d.title}
              </option>
            ))}
        </select>
      </label>
      <p>
        {edited
          ? fitNote(c.kind, c.values, all) || spec.note
          : c.reason || spec.note}
      </p>
      {Object.entries(spec.fields).map(([key, f]) => {
        const value = c.values[key],
          set = (v) => change({ ...c, values: { ...c.values, [key]: v } });
        return (
          <label key={key} className="plan-quantity">
            <span>
              {f.label}
              <small>
                {f.options ? "From vertical" : f.min + "–" + f.max + " mm"}
              </small>
            </span>
            {f.options ? (
              <select
                aria-label={label + " " + f.label}
                value={value}
                onChange={(e) => set(+e.target.value)}
              >
                {f.options.map((v) => (
                  <option key={v} value={v}>
                    {v}°
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="number"
                aria-label={label + " " + f.label}
                step={f.step}
                min={f.min}
                max={f.max}
                value={value}
                aria-invalid={value === "" || value < f.min || value > f.max}
                onChange={(e) =>
                  set(e.target.value === "" ? "" : +e.target.value)
                }
              />
            )}
          </label>
        );
      })}
      <details>
        <summary>
          {edited ? "Original fit and print checks" : "Fit and print checks"}
        </summary>
        {c.critique}
      </details>
    </section>
  );
}

function Differences({ draft, pair, designs }) {
  const changes = [];
  for (const [i, current] of pair.concepts.entries()) {
    const previous = draft.concepts[i],
      spec = designs[current.kind];
    if (previous.kind !== current.kind) {
      changes.push(designs[previous.kind].title + " → " + spec.title);
      continue;
    }
    for (const [key, v] of Object.entries(current.values)) {
      if (previous.values[key] !== v)
        changes.push(
          spec.fields[key].label +
            " " +
            previous.values[key] +
            " → " +
            (v === "" ? "?" : v) +
            (key === "angle" ? "°" : " mm"),
        );
    }
    if (previous.color !== current.color)
      changes.push(
        spec.title + " color " + previous.color + " → " + current.color,
      );
    if (JSON.stringify(previous.outline) !== JSON.stringify(current.outline))
      changes.push(spec.title + " outline changed");
    if (previous.motif !== current.motif)
      changes.push(
        spec.title + " edge detail " + previous.motif + " → " + current.motif,
      );
  }
  return (
    <details className="plan-delta">
      <summary>Draft to current plan · {changes.length} changes</summary>
      <p>
        {draft.name} · {draft.description}
      </p>
      <ul>
        {changes.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </details>
  );
}

export function GuidedPlan({
  state,
  update,
  project,
  options,
  trace,
  service,
  configure,
  run,
  report,
  locked,
  request,
  build,
}) {
  const { designs } = options;
  const {
    provider,
    goal,
    brief,
    subject,
    companion,
    gameArt,
    search,
    attach,
    review,
    result,
    directions,
  } = state;
  const [active, setActive] = useState(0);
  const local = provider === "local";
  const codex = provider === "codex";
  const edit = (patch) => update({ ...state, ...patch });
  const revised = review && result;
  const issues =
    revised && directions.map((pair) => invalidPair(pair, designs, trace));
  const all = revised && directions.flatMap((d) => d.concepts);
  const edited =
    revised && JSON.stringify(directions) !== JSON.stringify(result.directions);
  const duplicate =
    revised &&
    new Set(directions.map((d) => d.name.trim().toLowerCase())).size !== 3;
  const editPair = (patch) =>
    edit({
      directions: directions.with(active, { ...directions[active], ...patch }),
    });
  const pair = revised && directions[active];
  const reference = result?.directions[active];
  const dirty = pair && JSON.stringify(pair) !== JSON.stringify(reference);
  const send = () => {
    setActive(0);
    request({
      provider,
      brief,
      goal,
      gameArt,
      companion,
      subject: gameArt ? subject : "",
      ...(local
        ? { mask: trace.mask }
        : {
            reviewed: true,
            model: state.model || "",
            search,
            image: attach ? trace.source : null,
          }),
    });
  };
  return (
    <>
      <fieldset className="guided-plan" disabled={locked}>
        {revised ? (
          <>
            <div className="plan-rail">
              <h3>Choose a pair to edit</h3>
              {directions.map((d, i) => (
                <button
                  key={i}
                  aria-pressed={active === i}
                  onClick={() => setActive(i)}
                >
                  <Sketch pair={d} trace={trace} />
                  <span>
                    <small>
                      {i === 1
                        ? "Project pair"
                        : "Experiment " + (i === 0 ? "A" : "B")}
                    </small>
                    <b>{d.name || "Unnamed"}</b>
                    {d.concepts
                      .map((item) => designs[item.kind].title)
                      .join(" + ")}
                    {issues[i] && <em>{issues[i]}</em>}
                  </span>
                </button>
              ))}
              <Research answer={result} project={project} run={run} />
              {result.researchWarning && (
                <p role="status" className="studio-warning">
                  {result.researchWarning}
                </p>
              )}
            </div>
            <div className="plan-edit" key={active}>
              <div className="plan-name">
                <label>
                  Direction name
                  <input
                    aria-label="Direction name"
                    maxLength={60}
                    value={pair.name}
                    onChange={(e) => editPair({ name: e.target.value })}
                  />
                </label>
                <button
                  className="button"
                  disabled={!dirty}
                  onClick={() => editPair(reference)}
                >
                  <RotateCcw size={14} />
                  Reset pair
                </button>
              </div>
              <div className="plan-review">
                <h3>
                  <ScanEye size={16} />{" "}
                  {edited ? "Updated fit checks" : "Design critique"}
                </h3>
                {edited ? (
                  <>
                    <p>
                      Measurements reflect edits across all three pairs. Check
                      clearances before building.
                    </p>
                    <details>
                      <summary>Original design critique</summary>
                      <p>{reference.critique}</p>
                    </details>
                  </>
                ) : (
                  <p>{reference.critique}</p>
                )}
                <Differences
                  draft={result.draft[active]}
                  pair={pair}
                  designs={designs}
                />
              </div>
              <div className="plan-pieces">
                {pair.concepts.map((c, i) => (
                  <Piece
                    key={i}
                    concept={c}
                    original={reference.concepts[i]}
                    designs={designs}
                    edited={edited}
                    all={all}
                    change={(next) =>
                      editPair({ concepts: pair.concepts.with(i, next) })
                    }
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="plan-about">
              <div className="plan-sample">
                <img src={trace.source} alt="Selected design artwork" />
              </div>
              <h3>{project.title}</h3>
              <p>
                {project.domainNames[state.domain]} ·{" "}
                {gameArt ? "Game collection" : "Project collection"}
              </p>
              <ol>
                <li>
                  <Search />
                  <div>
                    <b>Research</b>
                    <p>
                      {local
                        ? "Read project signals and measure the raised outline."
                        : search
                          ? "Look up public references from the brief and goal."
                          : "Work from your brief without web search."}
                    </p>
                  </div>
                </li>
                <li>
                  <DraftingCompass />
                  <div>
                    <b>Draft three pairs</b>
                    <p>
                      Explore two experiments and a practical design for the
                      project.
                    </p>
                  </div>
                </li>
                <li>
                  <ScanEye />
                  <div>
                    <b>Critique and revise</b>
                    <p>
                      Compare what changed, then edit all six designs before
                      building.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
            <div className="plan-inputs">
              <h3>What should this set do?</h3>
              <div className="plan-twin">
                <label>
                  Collection style
                  <select
                    value={gameArt ? "game" : "project"}
                    onChange={(e) =>
                      edit({ gameArt: e.target.value === "game" })
                    }
                  >
                    <option value="project">Project merchandise</option>
                    <option value="game">Game collectibles</option>
                  </select>
                </label>
                <label>
                  Project companion
                  <select
                    value={companion}
                    onChange={(e) => edit({ companion: e.target.value })}
                  >
                    {Object.entries(designs)
                      .filter(([, d]) => d.goal === "Functional")
                      .map(([key, d]) => (
                        <option key={key} value={key}>
                          {d.title}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              {gameArt && (
                <label>
                  Character, pet or item name (optional)
                  <input
                    maxLength={80}
                    placeholder="Name the subject in the selected artwork"
                    value={subject}
                    onChange={(e) => edit({ subject: e.target.value })}
                  />
                  <small>
                    The first pair starts with a standee. Choose a 3D figure in
                    the plan or open the Print catalog for a single model.
                  </small>
                </label>
              )}
              <label>
                Design goal
                <textarea
                  aria-label="Design goal"
                  placeholder={
                    gameArt
                      ? "Display collectible and a token tray for the game"
                      : companion === "fieldkit"
                        ? "Compact and rugged. Log length 65 mm, pencil length 82 mm."
                        : "Landscape filming, case slot 18 mm, tilt 20°"
                  }
                  maxLength={1000}
                  rows={3}
                  value={goal}
                  onChange={(e) => edit({ goal: e.target.value })}
                />
              </label>
              <label>
                Project brief
                <textarea
                  rows={4}
                  aria-label="Planning brief"
                  maxLength={8000}
                  value={brief}
                  onChange={(e) => edit({ brief: e.target.value })}
                />
              </label>
              <label>
                Planning service
                <select
                  value={provider}
                  onChange={(e) => {
                    const next = e.target.value;
                    edit({
                      provider: next,
                      model: next === service.provider ? service.model : "",
                      search: false,
                      attach: false,
                    });
                  }}
                >
                  <option value="local">Local · No network</option>
                  <option value="codex">ChatGPT via Codex</option>
                  <option value="openai">OpenAI API</option>
                  <option value="claude">Claude API</option>
                </select>
              </label>
              {!local && (
                <>
                  {!codex && (
                    <Key
                      key={provider}
                      provider={provider}
                      run={run}
                      configure={configure}
                      configured={options.configured[provider]}
                    />
                  )}
                  <label>
                    Model ID
                    <input
                      placeholder={options.models[provider] || "Codex default"}
                      value={state.model || ""}
                      onChange={(e) => edit({ model: e.target.value })}
                    />
                  </label>
                  <label className="studio-check">
                    <input
                      type="checkbox"
                      checked={search}
                      onChange={(e) => edit({ search: e.target.checked })}
                    />
                    Research public references
                  </label>
                  <label className="studio-check">
                    <input
                      type="checkbox"
                      checked={attach}
                      onChange={(e) => edit({ attach: e.target.checked })}
                    />
                    Send the displayed artwork with the draft
                  </label>
                  <div className="plan-send">
                    <strong>
                      {search ? "Three" : "Two"} requests · Provider usage
                      applies
                    </strong>
                    <p>
                      {search ? "Web research uses the goal and brief. " : ""}
                      The draft uses your brief, goal,{" "}
                      {gameArt ? "subject, " : ""}family choices and design
                      rules{attach ? " plus this 192 × 192 PNG" : ""}. The
                      reviewer receives the text, research and draft geometry
                      without the PNG.{" "}
                      {codex && attach
                        ? "Codex also retains the PNG locally."
                        : ""}
                    </p>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </fieldset>
      <footer>
        {revised ? (
          <>
            <button
              className="button"
              disabled={locked}
              onClick={() => {
                report("");
                edit({ review: false });
              }}
            >
              <ArrowLeft size={15} />
              Back to brief
            </button>
            {issues.some(Boolean) || duplicate ? (
              <p className="plan-invalid" role="alert">
                {issues.find(Boolean) || "Use three distinct direction names."}
              </p>
            ) : (
              <span>
                <Check size={16} />6 designs · Local build
              </span>
            )}
            <button
              className="button primary"
              disabled={locked || duplicate || issues.some(Boolean)}
              onClick={build}
            >
              <Layers3 size={16} />
              Build six models
            </button>
          </>
        ) : (
          <>
            {result ? (
              <button
                className="button"
                disabled={locked}
                onClick={() => {
                  report("");
                  edit({ ...state.prepared, review: true });
                }}
              >
                Resume previous plan
              </button>
            ) : (
              <small>
                {local
                  ? "Local planning uses project evidence and rules."
                  : "Review the text and selected attachments before sending."}
              </small>
            )}
            <button
              className="button primary"
              disabled={
                locked ||
                !brief.trim() ||
                (!local && !codex && !options.configured[provider])
              }
              onClick={send}
            >
              {local ? "Prepare plan" : "Send for planning"}{" "}
              <ArrowRight size={15} />
            </button>
          </>
        )}
      </footer>
    </>
  );
}
