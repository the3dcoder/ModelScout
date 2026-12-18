import React, { useState, useEffect, useRef } from "react";
import {
  DraftingCompass,
  X,
  LoaderCircle,
  ChevronLeft,
  FolderOpen,
  Download,
  CheckCircle2,
  PencilRuler,
  ScanEye,
  Layers3,
} from "lucide-react";
import { Start, Evidence } from "./Project";
import { Designer, Sculpt } from "./Providers";
import { traceMark } from "./artwork";
import { Stage } from "./Stage";
import { FitTest } from "./Fit";
import "./studio.css";
const api = window.scout;

function initialBrief(p, domain, kinds) {
  const evidence =
    p.signals
      .find((s) => s.key === domain)
      ?.files.map((f) => f.signal)
      .filter(Boolean) || [];
  return [
    p.title + " · " + p.domainNames[domain],
    "Possible features include " +
      (p.workflows.join(", ") ||
        [...new Set(evidence)].join(", ") ||
        "an app-specific emblem") +
      ".",
    "Preferred families: " + kinds.join(", ") + ".",
    ...(domain === "fitness"
      ? [
          "Include the workout stand with indexed tilt for repeatable portrait and landscape video. Keep both camera and charging access in mind.",
        ]
      : []),
    ...(domain === "trails"
      ? [
          "Include a hidden cache for a rolled paper log. Keep the opening accessible and the cap removable.",
        ]
      : []),
    "Make a recognizable promotional piece and a useful printable object. Critique the design, refine it, and identify what I should measure before printing.",
  ].join("\n");
}
function localPair(options, p, domain) {
  return options.pairs[domain].map((kind) => {
    const design = options.designs[kind];
    return {
      kind,
      title: design.title,
      values: Object.fromEntries(
        Object.entries(design.fields).map(([k, f]) => [k, f.value]),
      ),
      color: p.colors[0] || "#206558",
      motif: "classic",
      sculpt:
        "A premium sculptural interpretation of " +
        p.title +
        " for a " +
        p.domainNames[domain].toLowerCase() +
        " app. A bold, coherent silhouette on a shallow plinth with finely sculpted detailing, no lettering. " +
        design.title +
        " theme.",
    };
  });
}
function Measurements({
  spec,
  concept,
  change,
  colors,
  build,
  blocked,
  guide,
  setGuide,
  previewFit,
}) {
  return (
    <section className="studio-section">
      <h2>Dimensions</h2>
      <label>
        Model family
        <select
          aria-label="Model family"
          value={concept.kind}
          onChange={(e) => change(null, e.target.value)}
        >
          {Object.entries(spec.designs).map(([k, d]) => (
            <option value={k} key={k}>
              {d.title}
            </option>
          ))}
        </select>
      </label>
      {["stand", "capsule"].includes(concept.kind) && (
        <FitTest kind={concept.kind} onBuild={previewFit} />
      )}
      {concept.kind === "stand" && (
        <div className="studio-fit">
          <label>
            Phone fit guide
            <select
              aria-label="Phone fit guide"
              value={guide.mode}
              onChange={(e) => setGuide({ ...guide, mode: e.target.value })}
            >
              <option value="off">Stand only</option>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </label>
          {guide.mode !== "off" && (
            <>
              <p className="studio-small">
                Enter your phone size with its case in mm. This illustration
                ignores camera bumps, buttons and lens positions.
              </p>
              <div className="studio-device">
                {["Width", "Height", "Thickness"].map((key, i) => (
                  <label key={key}>
                    {key}
                    <input
                      type="number"
                      step="any"
                      min={[45, 90, 3][i]}
                      max={[120, 225, 30][i]}
                      aria-label={"Phone " + key.toLowerCase()}
                      value={guide[key]}
                      onChange={(e) =>
                        setGuide({ ...guide, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
              {!guide.valid ? (
                <p role="alert">
                  Use 45–120 mm wide, 90–225 mm tall and 3–30 mm thick.
                </p>
              ) : (
                <p className="studio-small">
                  {guide.clearance > 0
                    ? guide.clearance +
                      " mm spare depth. Allow for print tolerances."
                    : "Case fills or exceeds the slot. Increase the case slot."}{" "}
                  Check the actual camera view on your device.
                </p>
              )}
            </>
          )}
        </div>
      )}
      {Object.entries(spec.designs[concept.kind].fields).map(([key, f]) =>
        f.options ? (
          <label key={key}>
            {f.label}
            <select
              aria-label={f.label}
              value={concept.values[key]}
              onChange={(e) =>
                change({
                  values: { ...concept.values, [key]: Number(e.target.value) },
                })
              }
            >
              {f.options.map((angle) => (
                <option key={angle} value={angle}>
                  {angle}°
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="studio-number" key={key}>
            <span>
              {f.label}
              <small>
                {f.min} – {f.max} mm
              </small>
            </span>
            <input
              type="number"
              min={f.min}
              max={f.max}
              step={f.step}
              value={concept.values[key]}
              aria-label={f.label}
              onChange={(e) =>
                change({
                  values: {
                    ...concept.values,
                    [key]: e.target.value === "" ? "" : +e.target.value,
                  },
                })
              }
            />
          </label>
        ),
      )}
      {["token", "capsule"].includes(concept.kind) && (
        <label>
          Edge detail
          <select
            value={concept.motif}
            onChange={(e) => change({ motif: e.target.value })}
          >
            <option value="minimal">Sparse</option>
            <option value="classic">Classic</option>
            <option value="radial">Fine radial</option>
          </select>
        </label>
      )}
      <div className="studio-colors">
        <label>
          Base color
          <input
            type="color"
            aria-label="Base color"
            value={concept.color}
            onChange={(e) => change({ color: e.target.value })}
          />
        </label>
        {colors.slice(0, 5).map((c) => (
          <button
            key={c}
            title={c}
            aria-label={"Use " + c}
            style={{ background: c }}
            onClick={() => change({ color: c })}
          />
        ))}
      </div>
      <button
        className="button primary full"
        disabled={blocked}
        onClick={build}
      >
        <PencilRuler size={16} />
        Update 3D preview
      </button>
      <p>{spec.designs[concept.kind].note}</p>
    </section>
  );
}

function Workbench({
  project: p,
  options,
  configure,
  run,
  locked,
  report,
  chooseApp,
  draft,
}) {
  const [domain, setDomain] = useState(draft?.domain ?? p.domain),
    [selection, setSelection] = useState(
      draft?.selection ?? (p.candidates.length ? "0" : "initials"),
    );
  const [extra, setExtra] = useState(draft?.extra ?? null);
  const candidates = extra ? [...p.candidates, extra] : p.candidates;
  const pickArt = () =>
    run("Choosing artwork", async () => {
      const image = await api.studioArtwork(p.id);
      if (!image) return;
      setExtra({ ...image, id: crypto.randomUUID() });
      setSelection(String(p.candidates.length));
    });
  const [threshold, setThreshold] = useState(draft?.threshold ?? 74),
    [inverted, setInverted] = useState(draft?.inverted ?? false),
    [trace, setTrace] = useState(null);
  const [brief, setBrief] = useState(
    () => draft?.brief ?? initialBrief(p, p.domain, options.pairs[p.domain]),
  );
  const [edited, setEdited] = useState(draft?.edited ?? false),
    [tab, setTab] = useState("Design");
  const [concepts, setConcepts] = useState(
      () => draft?.concepts ?? localPair(options, p, p.domain),
    ),
    [index, setIndex] = useState(draft?.index ?? 0);
  const [answer, setAnswer] = useState(draft?.answer ?? null),
    [task, setTask] = useState(draft?.task ?? null),
    [sculpt, setSculpt] = useState(null);
  const [uncertain, setUncertain] = useState(draft?.uncertain ?? false);
  const [service, setService] = useState(
    draft?.service ?? {
      provider: "codex",
      model: "",
      search: true,
      attach: true,
    },
  );
  const [samples, setSamples] = useState(null);
  const [ready, setReady] = useState(null),
    [receipt, setReceipt] = useState(null);
  const [reviews, setReviews] = useState({}),
    [reviewing, setReviewing] = useState(null);
  const [phone, setPhone] = useState(
    draft?.phone ?? {
      mode: "off",
      Width: "76",
      Height: "155",
      Thickness: "11",
    },
  );
  const stage = useRef(null),
    tools = useRef(null);
  const concept = concepts[index],
    candidate = candidates[selection];
  const custom = concept.mark;
  const stamp = selection === "custom" ? custom : null;
  const signature = JSON.stringify([
    selection,
    threshold,
    inverted,
    stamp,
    candidate?.id,
  ]);
  const traced = trace?.signature === signature ? trace : null;
  const model =
    samples ||
    sculpt ||
    (concept.signature === signature ? concept.model : null);
  const visiblePlans = [
    ...concepts.map((c) => c.model?.id),
    sculpt?.id,
    samples?.id,
  ].filter(Boolean);
  const guide = {
    ...phone,
    valid:
      phone.Width >= 45 &&
      phone.Width <= 120 &&
      phone.Height >= 90 &&
      phone.Height <= 225 &&
      phone.Thickness >= 3 &&
      phone.Thickness <= 30,
    clearance: +(concept.values.slot - phone.Thickness).toFixed(2),
  };
  const showPhone =
    model?.kind === "stand" && phone.mode !== "off" && guide.valid;
  const canBuild = !!traced && !traced.error;
  useEffect(() => {
    setReceipt(null);
    setReviewing(null);
  }, [model?.id]);
  useEffect(() => {
    tools.current.scrollTop = 0;
  }, [tab, reviewing, samples?.id]);
  function captureReview(layout = "single", question) {
    const focus = sculpt
      ? "Check silhouette, presentation and visual identity."
      : concept.kind === "stand"
        ? "Check visible case support, camera clearance, charging access and repeatability for exercise footage."
        : "Check proportions, emblem legibility and visible print concerns.";
    const device = showPhone
      ? " The phone is an illustrative " +
        phone.mode +
        " guide for a " +
        [phone.Width, phone.Height, phone.Thickness].join(" × ") +
        " mm device."
      : "";
    const brief =
      (sculpt
        ? "Promotional sculpture"
        : concept.title +
          " · " +
          Object.entries(model.values)
            .map(
              ([key, value]) =>
                key + " " + value + (key === "angle" ? "°" : " mm"),
            )
            .join(", ")) +
      "." +
      device +
      " " +
      focus;
    const image =
      layout === "sheet"
        ? stage.current.captureViews(960)
        : stage.current.capture(960);
    setReviews((prev) => ({
      ...prev,
      [model.id]: { image, layout, brief: question ?? brief },
    }));
    setReviewing(model.id);
    setTab("Design");
  }
  useEffect(() => {
    let active = true;
    traceMark({ candidate, threshold, inverted, title: p.title, mark: stamp })
      .then((value) => {
        if (active) setTrace({ ...value, signature });
      })
      .catch((e) => {
        if (active) setTrace({ error: e.message, signature });
      });
    return () => {
      active = false;
    };
  }, [signature]);
  function chooseDomain(next) {
    setSamples(null);
    setDomain(next);
    setIndex(0);
    setSculpt(null);
    setReceipt(null);
    setAnswer(null);
    if (selection === "custom") setSelection("initials");
    if (!edited) setBrief(initialBrief(p, next, options.pairs[next]));
    setConcepts(localPair(options, p, next));
    setReviews({});
    setTab("Design");
  }
  async function build(list, all = true) {
    if (!canBuild) throw new Error("Review the outline first.");
    const next = list.slice(),
      issues = [];
    for (let i = 0; i < list.length; i++) {
      if (!all && index !== i) continue;
      const item = list[i];
      try {
        const selectedMark = selection === "custom" ? item.mark || null : null;
        const nextSelection =
          selection === "custom" && !selectedMark ? "initials" : selection;
        const art =
          selectedMark !== stamp
            ? await traceMark({
                title: p.title,
                mark: selectedMark,
                threshold,
                inverted,
              })
            : traced;
        const result = await api.studioBuild({
          id: p.id,
          keep: [
            ...visiblePlans,
            ...next
              .slice(0, i)
              .map((c) => c.model?.id)
              .filter(Boolean),
          ],
          kind: item.kind,
          title: item.title,
          values: item.values,
          motif: item.motif,
          color: item.color,
          art: art.mask,
          label:
            candidate?.path ||
            (selectedMark ? "Designed mark" : "Project initials"),
        });
        next[i] = {
          ...item,
          model: result,
          signature: JSON.stringify([
            nextSelection,
            threshold,
            inverted,
            selectedMark,
            candidate?.id,
          ]),
        };
      } catch (e) {
        if (/cancelled/i.test(e.message)) throw e;
        issues.push(item.title + " — " + e.message);
      }
    }
    setSculpt(null);
    setSamples(null);
    setReceipt(null);
    setConcepts(next);
    setTab("Dimensions");
    setReviews((prev) =>
      Object.fromEntries(
        next
          .filter((item) => prev[item.model?.id])
          .map((item) => [item.model.id, prev[item.model.id]]),
      ),
    );
    if (all) {
      const first = Math.max(
        0,
        next.findIndex((item) => item.model),
      );
      setIndex(first);
      if (selection === "custom" && !next[first].mark) setSelection("initials");
    }
    if (issues.length) report(issues.join(" "));
  }
  function change(values, kind) {
    setSamples(null);
    if (kind) {
      const d = options.designs[kind];
      values = {
        kind,
        title: d.title,
        values: Object.fromEntries(
          Object.entries(d.fields).map(([k, f]) => [k, f.value]),
        ),
        reason: null,
        critique: null,
        sculpt:
          "A sculptural " +
          d.title +
          " inspired by " +
          p.title +
          ". A bold silhouette with tactile details and no lettering.",
      };
    }
    setConcepts(
      concepts.map((c, i) =>
        i === index ? { ...c, ...values, model: null } : c,
      ),
    );
    setReceipt(null);
    setSculpt(null);
  }
  function select(i) {
    setSamples(null);
    if (selection === "custom" && !concepts[i].mark) setSelection("initials");
    setIndex(i);
    setSculpt(null);
    setReceipt(null);
  }
  function showSculpt(result) {
    setSamples(null);
    setReceipt(null);
    setSculpt(result);
  }
  async function accept(result) {
    await build(result.concepts);
    setAnswer(result);
  }
  function previewFit(reopened) {
    return run(
      reopened ? "Opening fit test" : "Building fit test",
      async () => {
        const prepare = reopened ? api.studioOpenFit : api.studioFit;
        const model = await prepare({
          id: p.id,
          keep: visiblePlans,
          kind: concept.kind,
          values: concept.values,
          color: concept.color,
        });
        if (model) setSamples({ ...model, reopened, hasSetup: !!model.setup });
      },
    );
  }
  function applyGap(gap) {
    return run("Rebuilding full model", async () => {
      const updated = concepts.map((item, i) =>
        i === index
          ? { ...item, values: { ...samples.values, gap }, model: null }
          : item,
      );
      await build(updated, false);
    });
  }
  const exportDesign = () =>
    run("Verifying export", async () => {
      const result = await api.studioExport(
        model.id,
        stage.current.capture(),
        samples?.setup,
      );
      if (result) setReceipt(result);
    });
  return (
    <div className="studio-workbench">
      <fieldset disabled={locked} className="studio-sidebar">
        <Evidence
          project={{ ...p, candidates }}
          chooseApp={(id) =>
            chooseApp(id, {
              domain,
              selection,
              extra,
              threshold,
              inverted,
              brief,
              edited,
              index,
              phone,
              answer,
              service,
              uncertain,
              task: task && {
                ...task,
                ready: false,
                notice: "Check this task to refresh its status and preview.",
              },
              // Rebuild geometry for the new session before allowing export.
              concepts: concepts.map(
                ({ model, signature, ...fields }) => fields,
              ),
            })
          }
          domain={domain}
          setDomain={chooseDomain}
          trace={traced}
          selected={selection}
          select={setSelection}
          inverted={inverted}
          invert={setInverted}
          threshold={threshold}
          setThreshold={setThreshold}
          custom={custom}
          pickArt={pickArt}
        />
      </fieldset>
      <section className="studio-center">
        <div className="studio-concepts" aria-label="Generated concepts">
          {concepts.map((c, i) => (
            <button
              key={i}
              disabled={locked}
              aria-pressed={index === i && !sculpt}
              onClick={() => select(i)}
            >
              <small>
                {index === i && samples
                  ? "Fit test"
                  : options.designs[c.kind].goal}
                {concepts.some(
                  (other, j) => i !== j && other.title === c.title,
                ) && " · " + (i + 1)}
              </small>
              <strong>{c.title}</strong>
            </button>
          ))}
        </div>
        {answer?.researchWarning && (
          <p role="status" className="studio-warning studio-research-alert">
            {answer.researchWarning}
          </p>
        )}
        {model ? (
          <Stage
            model={model}
            guide={showPhone ? phone : null}
            ref={stage}
            ready={setReady}
            fail={() => setReady(null)}
          />
        ) : (
          <div className="studio-empty">
            <div className="studio-seal" style={{ background: concept.color }}>
              {traced?.outline ? (
                <img src={traced.outline} alt="Emblem proof" />
              ) : (
                <DraftingCompass size={62} />
              )}
            </div>
            <h1>{concept.title}</h1>
            <p>
              {concept.reason ||
                "Review your mark and brief. Generate a collection with a design service or inspect the local shapes first."}
            </p>
            <button
              disabled={locked || !canBuild}
              className="button"
              onClick={() => run("Building previews", () => build(concepts))}
            >
              <Layers3 size={16} />
              Build local previews
            </button>
          </div>
        )}
        <section className="studio-bottom">
          {model ? (
            <>
              <div className="studio-stats">
                <div>
                  <h2>
                    {samples
                      ? "Fit test · " + concept.title
                      : sculpt
                        ? "Meshy sculpture"
                        : concept.title}
                  </h2>
                  {samples ? (
                    <p>4 STL parts · {model.gaps.join(" / ")} mm</p>
                  ) : (
                    model.parts.map((part) => (
                      <p key={part.name}>
                        {part.name} · {part.dimensions.join(" × ")} mm ·{" "}
                        {part.triangles.toLocaleString()} triangles
                      </p>
                    ))
                  )}
                  <small>
                    {samples
                      ? "Gauge and three labeled samples"
                      : sculpt
                        ? "GLB only · Unverified scale"
                        : showPhone
                          ? "Phone guide · Switch to Stand only to export"
                          : "Closed edges checked · Confirm fit in a slicer"}
                  </small>
                </div>
                <div className="studio-export">
                  {!samples && (
                    <button
                      disabled={locked || model.id !== ready}
                      className="button"
                      onClick={() => run("Capturing view", captureReview)}
                    >
                      <ScanEye size={16} />
                      Review render
                    </button>
                  )}
                  <button
                    disabled={locked || showPhone || model.id !== ready}
                    className="button primary"
                    onClick={exportDesign}
                  >
                    <Download size={16} />
                    Export set
                  </button>
                </div>
              </div>
              {reviews[model.id]?.result && (
                <details>
                  <summary>Feedback on captured view</summary>
                  <div className="render-review">
                    <img src={reviews[model.id].image} alt="Reviewed view" />
                    <p>{reviews[model.id].result.feedback}</p>
                  </div>
                </details>
              )}
              {receipt && (
                <div className="studio-receipt" role="status">
                  <CheckCircle2 size={16} /> {receipt.files.length} verified
                  files
                  <button
                    className="button"
                    title={receipt.directory}
                    onClick={() =>
                      run("Opening folder", () => api.studioReveal())
                    }
                  >
                    <FolderOpen size={15} />
                    Show files
                  </button>
                </div>
              )}
            </>
          ) : (
            <p>
              <ScanEye size={16} /> Check the raised outline before building.
              Exports include a color GLB, a PNG and one STL per local part.
            </p>
          )}
          {concept.critique && !sculpt && !samples && (
            <details open>
              <summary>Design review</summary>
              <p>{concept.reason}</p>
              <p>{concept.critique}</p>
            </details>
          )}
        </section>
      </section>
      <fieldset ref={tools} className="studio-tools" disabled={locked}>
        <div className="studio-tabs">
          {["Design", "Dimensions", "Sculpt"].map((name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => {
                setTab(name);
                if (name !== "Dimensions") setSamples(null);
                if (name === "Dimensions") setSculpt(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div hidden={tab !== "Design"}>
          <Designer
            options={options}
            configure={configure}
            run={run}
            project={p}
            trace={traced}
            brief={brief}
            edit={(s) => {
              setBrief(s);
              setEdited(true);
            }}
            accept={accept}
            answer={answer}
            service={service}
            setService={setService}
            blocked={!canBuild}
            review={model && reviewing === model.id ? reviews[model.id] : null}
            captureReview={(layout, question) =>
              run("Capturing view", () => captureReview(layout, question))
            }
            canCapture={model?.id === ready}
            updateReview={(r) =>
              r
                ? setReviews((prev) => ({ ...prev, [model.id]: r }))
                : setReviewing(null)
            }
          />
        </div>
        {tab === "Dimensions" && samples && (
          <FitTest
            key={samples.id}
            model={samples}
            kind={concept.kind}
            onReturn={() => setSamples(null)}
            onApply={applyGap}
            onSetup={(field, value) => {
              setSamples((prev) => ({
                ...prev,
                setup: { ...prev.setup, [field]: value },
              }));
              setReceipt(null);
            }}
            disabled={!canBuild}
          />
        )}
        {tab === "Dimensions" && !samples && (
          <Measurements
            spec={options}
            concept={concept}
            colors={p.colors}
            change={change}
            build={() => run("Building preview", () => build(concepts, false))}
            blocked={!canBuild}
            guide={guide}
            setGuide={setPhone}
            previewFit={previewFit}
          />
        )}
        {tab === "Sculpt" && (
          <Sculpt
            key={index}
            options={options}
            configure={configure}
            run={run}
            project={p}
            prompt={concept.sculpt}
            setPrompt={(sculpt) =>
              setConcepts(
                concepts.map((c, i) => (i === index ? { ...c, sculpt } : c)),
              )
            }
            task={task}
            keep={visiblePlans}
            setTask={setTask}
            load={showSculpt}
            uncertain={uncertain}
            setUncertain={setUncertain}
          />
        )}
      </fieldset>
    </div>
  );
}

export function Studio({ onClose }) {
  const drafts = useRef(new Map());
  const ref = useRef(),
    [project, setProject] = useState(null),
    [options, setOptions] = useState(null);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(null);
  useEffect(() => {
    ref.current.showModal();
    api
      .studioSettings()
      .then(setOptions)
      .catch((e) => setError(e.message));
    return api.onStudioProgress(setProgress);
  }, []);
  function report(s) {
    setError(
      s.replace(/Error invoking remote method '[^']+': (Error: )?/g, ""),
    );
  }
  async function run(label, action) {
    setBusy(label);
    setError("");
    setProgress(null);
    try {
      await action();
    } catch (e) {
      report(e.message);
    } finally {
      setBusy("");
    }
  }
  const stopAllowed =
    busy &&
    !["Verifying export", "Submitting sculpture", "Saving key"].includes(busy);
  function leave(close) {
    if (!project) return onClose();
    return run("Closing project", async () => {
      await api.studioClose(project.id);
      drafts.current.clear();
      if (close) onClose();
      else setProject(null);
    });
  }
  return (
    <dialog
      className={"studio-dialog" + (project ? " studio-expanded" : "")}
      aria-label="Project studio"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) leave(true);
      }}
    >
      <header>
        <div>
          <DraftingCompass size={23} />
          <strong>Project studio</strong>
          {project && (
            <button
              className="button"
              disabled={!!busy}
              onClick={() => leave(false)}
            >
              <ChevronLeft size={14} />
              Change project
            </button>
          )}
        </div>
        <div>
          {busy && (
            <>
              <span role="status">
                <LoaderCircle size={17} className="spin" /> {busy}…
              </span>
              {stopAllowed && (
                <button className="button" onClick={() => api.studioStop()}>
                  Cancel
                </button>
              )}
            </>
          )}
          <button
            className="icon-button"
            disabled={!!busy}
            aria-label="Close project studio"
            onClick={() => leave(true)}
          >
            <X size={20} />
          </button>
        </div>
      </header>
      {error && (
        <div role="alert" className="studio-error">
          {error}
          <button
            className="icon-button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {options &&
        (project ? (
          <Workbench
            key={project.id}
            project={project}
            draft={drafts.current.get(project.appId)}
            chooseApp={(appId, snapshot) =>
              run("Switching application", async () => {
                const next = await api.studioChooseApp(project.id, appId);
                drafts.current.set(project.appId, snapshot);
                setProject(next);
              })
            }
            options={options}
            configure={setOptions}
            run={run}
            locked={!!busy}
            report={report}
          />
        ) : (
          <Start run={run} load={setProject} progress={progress} busy={busy} />
        ))}
    </dialog>
  );
}
