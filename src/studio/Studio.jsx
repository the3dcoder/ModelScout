import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Compare,
  Collection,
  HistoryList,
  SaveForm,
  StudioPanel,
} from "./Creative";
import { generate, artworkKey, saveDesign } from "./generation";
import { designFields, rebuild } from "./revision-tools";
import {
  History,
  Save,
  Shapes,
  ArrowLeft,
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
import { PhoneFit } from "./PhoneFit";
import { GameArtwork } from "./GameArtwork";
import { PrintCatalog, FigureMatch } from "./PrintCatalog";
import { catalog, catalogModel, sizes } from "../../app/studio/catalog.mjs";
import { GuidedPlan, startPlan } from "./GuidedPlan";
import { Workflow } from "lucide-react";
import { OutlineEditor } from "./OutlineEditor";
import { shield } from "../../app/studio/outline.mjs";
import { fitNote } from "../../app/studio/fit-notes.mjs";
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
  const kinds = options.pairs[domain];
  return (
    p.origin.artKey && p.domain === domain ? ["figurine", kinds[1]] : kinds
  ).map((kind) => {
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
        kind === "figurine"
          ? "A fully rounded collectible of " +
            (p.subject || "the selected game character") +
            " on a low, wide display base. Preserve the distinctive features of the character. No text or background."
          : "A premium sculptural interpretation of " +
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
  editOutline,
  figure,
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
      {catalog[concept.kind] && (
        <>
          <div className="print-sizes" role="group" aria-label="Size presets">
            {sizes.map((size) => {
              const entry = catalog[concept.kind];
              const keys = Object.keys(entry.small);
              const { values } = catalogModel(spec.designs, concept.kind, size);
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={keys.every(
                    (key) => concept.values[key] === values[key],
                  )}
                  onClick={() =>
                    change({
                      values: {
                        ...concept.values,
                        ...Object.fromEntries(keys.map((k) => [k, values[k]])),
                      },
                    })
                  }
                >
                  <strong>{size}</strong>
                </button>
              );
            })}
          </div>
          {catalog[concept.kind].parts === 1 && (
            <p className="studio-small">
              {figure?.kind === concept.kind
                ? "Palette sampled from your crop."
                : "Using the sculpt’s original palette."}{" "}
              The STL uses one material. The 3MF includes display colors for
              reference.
            </p>
          )}
          <p className="studio-small">
            {fitNote(concept.kind, concept.values)}
          </p>
        </>
      )}
      {["crest", "caddy"].includes(concept.kind) && (
        <button className="button" disabled={blocked} onClick={editOutline}>
          <Shapes size={15} /> Edit outline
        </button>
      )}
      {Object.hasOwn(spec.fits, concept.kind) && (
        <FitTest kind={concept.kind} onBuild={previewFit} />
      )}
      {concept.kind === "stand" && (
        <PhoneFit
          guide={guide}
          setGuide={setGuide}
          values={concept.values}
          apply={(values) => change({ values })}
        />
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
      {[
        "token",
        "capsule",
        "fieldkit",
        "crest",
        "caddy",
        "counter",
        "wraps",
        "screwcache",
        "rockcache",
        "stumpcache",
        "pal",
      ].includes(concept.kind) && (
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
  header,
  error,
  status,
  cancel,
  signal,
  openArtwork,
  progress,
}) {
  const [panel, setPanel] = useState(null),
    [notice, setNotice] = useState(""),
    [page, setPage] = useState(null),
    [selected, setSelected] = useState([]),
    [records, setRecords] = useState(null),
    [gallery, setGallery] = useState([]),
    [focus, setFocus] = useState(0),
    [pending, setPending] = useState(null),
    [back, setBack] = useState(draft?.back || null);
  const iteration = useRef(draft?.iteration || 0);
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
    () =>
      draft?.brief ??
      p.starter?.reason ??
      initialBrief(
        p,
        p.domain,
        p.origin.artKey
          ? ["figurine", options.pairs[p.domain][1]]
          : options.pairs[p.domain],
      ),
  );
  const [plan, setPlan] = useState(draft?.plan || null);
  const [edited, setEdited] = useState(draft?.edited ?? false),
    [tab, setTab] = useState("Design");
  const [concepts, setConcepts] = useState(
      () =>
        draft?.concepts ??
        (p.starter ? [p.starter] : localPair(options, p, p.domain)),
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
  const signature = artworkKey(
    selection,
    threshold,
    inverted,
    stamp,
    candidate,
  );
  const traced = trace?.signature === signature ? trace : null;
  const model =
    samples ||
    sculpt ||
    (concept.signature === signature ? concept.model : null);
  const visiblePlans = [
    ...concepts.map((c) => c.model?.id),
    ...(back?.concepts || []).map((c) => c.model?.id),
    back?.samples?.id,
    back?.sculpt?.id,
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
  const gameSource = !!(p.gameArt || candidate?.cropped || domain === "games");
  const matchedFigure = traced?.figure;
  const opening = useRef(!!p.starter && !draft);
  useEffect(() => {
    if (!opening.current || !canBuild || locked) return;
    opening.current = false;
    run("Building print", () => build([p.starter]));
  }, [canBuild, locked]);
  const currentPlan =
    plan &&
    plan.signature === signature &&
    plan.domain === domain &&
    plan.originalBrief === brief;
  function openPlan() {
    if (!canBuild) return;
    report("");
    if (!currentPlan) {
      setPlan(startPlan({ p, domain, brief, signature, candidate, options }));
    }
    setPanel("plan");
  }
  function importGameArt() {
    openArtwork(candidate, ({ url, subject, game }) => {
      setExtra({
        url,
        subject,
        game,
        gameArt: true,
        cropped: true,
        path: "Selected crop.png",
        id: crypto.randomUUID(),
      });
      setSelection(String(p.candidates.length));
      setThreshold(74);
      setInverted(false);
      setPlan(null);
      setNotice("Crop ready · Open Guided design");
    });
  }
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
    setPlan(null);
    setSamples(null);
    setDomain(next);
    setNotice("");
    setIndex(0);
    setSculpt(null);
    setReceipt(null);
    setAnswer(null);
    if (selection === "custom") setSelection("initials");
    const pair = localPair(options, p, next);
    if (!edited)
      setBrief(
        initialBrief(
          p,
          next,
          pair.map((c) => c.kind),
        ),
      );
    setConcepts(pair);
    setReviews({});
    setTab("Design");
  }
  const context = {
    p,
    brief,
    domain,
    phone: guide.valid ? phone : null,
    candidate,
    traced,
    selection,
    inverted,
    threshold,
  };
  const inCollection =
    concepts.length === 6 && concepts.every((item) => item.direction);
  const upToDate = (c) =>
    c.model &&
    c.signature ===
      artworkKey(selection, threshold, inverted, c.mark, candidate);
  const pendingCopy =
    back &&
    concepts.some(
      (c) =>
        !c.saved ||
        !upToDate(c) ||
        brief !== c.savedBrief ||
        (c.kind === "stand" && c.savedPhone !== JSON.stringify(context.phone)),
    );
  const confirmExit = (resume) => {
    if (!pendingCopy) return resume();
    setPending({ resume, panel });
    setPanel("unsaved");
  };
  const cancelExit = () => {
    setPanel(pending.panel);
    setPending(null);
  };
  const sibling = index % 2 === 0 ? index + 1 : index - 1;
  const companion = concepts[sibling];
  const matched =
    companion &&
    (inCollection || concepts.length === 2) &&
    companion.kind === (concept.kind === "crest" ? "caddy" : "crest") &&
    JSON.stringify(companion.outline || shield) ===
      JSON.stringify(concept.outline || shield);
  const canSave =
    !!model &&
    !sculpt &&
    !samples &&
    canBuild &&
    ready === model.id &&
    (model.kind !== "stand" || phone.mode === "off" || guide.valid);
  function closePanel(clearError = true) {
    setPanel(null);
    setRecords(null);
    setGallery([]);
    if (clearError) report("");
  }
  function rememberCollection() {
    if (!back)
      setBack({
        plan,
        concepts,
        index,
        phone,
        selection,
        extra,
        domain,
        threshold,
        inverted,
        brief,
        edited,
        answer,
        reviews,
        samples,
        sculpt,
        tab,
      });
  }
  function printDesign(kind, size) {
    return confirmExit(() =>
      run("Building print", async () => {
        const next = catalogModel(options.designs, kind, size);
        if (selection === "custom") next.mark = custom;
        if (!(await build([next]))) return;
        rememberCollection();
        setAnswer(null);
        setPlan(null);
        closePanel(false);
      }),
    );
  }
  async function build(
    list,
    {
      all = true,
      showGallery = false,
      partner = null,
      buildBrief = brief,
    } = {},
  ) {
    if (!canBuild) throw new Error("Review the outline first.");
    setNotice("");
    const { next, issues, built, saved } = await generate(list, {
      context: { ...context, brief: buildBrief },
      index,
      partner,
      all,
      signal: signal.current,
      visiblePlans,
      progress: showGallery ? setGallery : null,
    });
    if (signal.current.aborted) {
      setPanel(null);
      setGallery([]);
      report(
        "Stopped. Kept the previous collection. " +
          saved +
          " completed revisions in History.",
      );
      return false;
    }
    if (partner !== null && built !== 2) {
      report(
        "Both designs must build before the pair changes. The previous previews are still available. " +
          saved +
          " completed revisions in History. " +
          issues.join(" "),
      );
      return false;
    }
    if (!built) {
      report(issues.join(" ") || "No previews could be built.");
      return false;
    }
    setSculpt(null);
    setSamples(null);
    setReceipt(null);
    setConcepts(next);
    setTab("Dimensions");
    setReviews((prev) =>
      Object.fromEntries(
        next
          .filter((c) => prev[c.model?.id])
          .map((c) => [c.model.id, prev[c.model.id]]),
      ),
    );
    if (all) {
      const first = next.findIndex((item) => item.model);
      setIndex(first);
      if (!showGallery) setFocus(first);
      if (selection === "custom" && !next[first].mark) setSelection("initials");
    } else if (selection === "custom" && !next[index].mark)
      setSelection("initials");
    setNotice(saved === 1 ? "Revision saved" : saved + " revisions saved");
    if (issues.length) report(issues.join(" "));
    return true;
  }
  function explore() {
    return confirmExit(buildMore);
  }
  function buildMore() {
    return run("Building six models", async () => {
      if (!canBuild) throw new Error("Review the outline first.");
      const directions = await api.studioDirections({
        id: p.id,
        domain,
        mask: traced.mask,
        seed: iteration.current++,
      });
      signal.current.throwIfAborted();
      setPlan(null);
      return buildCollection(directions);
    });
  }
  function refreshChecks(list, changed) {
    return list.map((c, i) => {
      const edited = changed(c, i);
      if (!edited && c.kind !== "token") return c;
      const spec = options.designs[c.kind];
      return {
        ...c,
        reason: edited
          ? catalog[c.kind]?.summary ||
            spec.title + " with the selected artwork."
          : c.reason,
        critique: fitNote(c.kind, c.values, list) || spec.note,
      };
    });
  }
  async function buildCollection(directions, guided) {
    const planned = directions.flatMap((d) =>
      d.concepts.map((c) => ({
        ...c,
        direction: d.name,
        ...(selection === "custom" ? { mark: custom } : {}),
        description: d.description,
      })),
    );
    const list = guided
      ? refreshChecks(planned, (c, i) => {
          const original =
            guided.result.directions[Math.floor(i / 2)].concepts[i % 2];
          return (
            c.kind !== original.kind ||
            JSON.stringify(c.values) !== JSON.stringify(original.values)
          );
        })
      : planned;
    setGallery(list);
    setFocus(0);
    setPanel("explore");
    const buildBrief = guided?.brief ?? brief;
    if (await build(list, { showGallery: true, buildBrief })) {
      setAnswer(guided?.result || null);
      if (guided) {
        setBrief(buildBrief);
        setEdited(true);
        setPlan({ ...guided, originalBrief: buildBrief });
      }
    } else if (guided) setPanel("plan");
  }
  function showCollection() {
    report("");
    setFocus(index);
    setGallery(
      concepts.map((c) =>
        upToDate(c) ? c : { ...c, model: null, saved: false },
      ),
    );
    setPanel("explore");
  }
  function loadHistory(more = false) {
    return run("Loading history", async () => {
      const next = await api.studioRevisionList(
        p.id,
        more ? page.nextOffset : 0,
      );
      signal.current.throwIfAborted();
      if (!more) setSelected([]);
      setPage(
        more
          ? {
              ...next,
              items: [...page.items, ...next.items],
              skipped: page.skipped + next.skipped,
            }
          : next,
      );
      setPanel("history");
    });
  }
  function compare() {
    return run("Preparing views", async () => {
      const pair = [];
      for (const id of selected) {
        const record = await api.studioRevisionRead(p.id, id);
        signal.current.throwIfAborted();
        const { model } = await rebuild(p, record, [], signal.current, true);
        pair.push({ ...record, model });
      }
      setRecords(pair);
      setPanel("compare");
    });
  }
  function openCopy(id, wholeSet = false) {
    return confirmExit(() =>
      run(wholeSet ? "Reopening six models" : "Opening copy", async () => {
        const last = await api.studioRevisionRead(p.id, id);
        signal.current.throwIfAborted();
        if (wholeSet && !last.collection)
          throw new Error("This revision has no saved collection.");
        const ids = wholeSet
          ? [...last.collection.previous, last.id]
          : [last.id];
        const copies = [];
        const source = String(p.candidates.length);
        const { threshold: contrast, inverted: negative } = last.art;
        const stamp = artworkKey(source, contrast, negative, null, {
          id: last.id,
        });
        let savedPhone, artwork;
        for (const [i, key] of ids.entries()) {
          signal.current.throwIfAborted();
          const rec =
            key === last.id ? last : await api.studioRevisionRead(p.id, key);
          signal.current.throwIfAborted();
          if (
            wholeSet &&
            (rec.art.png !== last.art.png ||
              rec.art.threshold !== contrast ||
              rec.art.inverted !== negative ||
              rec.art.mode !== last.art.mode ||
              rec.domain !== last.domain ||
              rec.brief !== last.brief)
          )
            throw new Error(
              "The set contains mismatched revisions. Open one model at a time.",
            );
          const keep = [...visiblePlans, ...copies.map((c) => c.model.id)];
          artwork = await rebuild(p, rec, keep, signal.current);
          if (rec.phone) savedPhone = rec.phone;
          copies.push({
            ...rec.concept,
            model: artwork.model,
            signature: stamp,
            revisionId: key,
            revisionLabel: rec.label,
            saved: true,
            savedBrief: rec.brief,
            savedPhone:
              rec.concept.kind === "stand"
                ? JSON.stringify(
                    rec.phone || {
                      mode: "off",
                      Width: "76",
                      Height: "155",
                      Thickness: "11",
                    },
                  )
                : null,
            preview: rec.preview,
            direction: wholeSet
              ? last.collection.directions[Math.floor(i / 2)]
              : undefined,
          });
        }
        rememberCollection();
        setPlan(null);
        setAnswer(null);
        setIndex(0);
        setConcepts(copies);
        setSelection(source);
        setExtra(artwork.candidate);
        setTrace({ ...artwork.art, signature: stamp });
        setThreshold(contrast);
        setInverted(negative);
        setPhone(
          savedPhone || {
            mode: "off",
            Width: "76",
            Height: "155",
            Thickness: "11",
          },
        );
        setDomain(last.domain);
        setBrief(last.brief);
        setEdited(true);
        setTab("Dimensions");
        setSamples(null);
        setSculpt(null);
        setReceipt(null);
        setReviews({});
        setNotice("Working copy");
        if (wholeSet) {
          setRecords(null);
          setGallery(copies);
          setFocus(0);
          setPanel("explore");
        } else closePanel();
      }),
    );
  }
  function restoreCollection() {
    setPlan(back.plan || null);
    setConcepts(back.concepts);
    setIndex(back.index);
    setPhone(back.phone);
    setSelection(back.selection);
    setExtra(back.extra);
    setDomain(back.domain);
    setThreshold(back.threshold);
    setInverted(back.inverted);
    setBrief(back.brief);
    setEdited(back.edited);
    setAnswer(back.answer);
    setReviews(back.reviews);
    setSamples(back.samples);
    setSculpt(back.sculpt);
    setTab(back.tab);
    setBack(null);
    setNotice("");
    setReceipt(null);
  }
  function applyOutline(outline, both) {
    return run("Updating outline", async () => {
      const partner = both && matched ? sibling : null;
      const next = concepts.map((item, i) =>
        i === index || i === partner ? { ...item, outline } : item,
      );
      if (
        await build(
          refreshChecks(next, (_, i) => i === index || i === partner),
          { all: false, partner },
        )
      )
        closePanel(false);
    });
  }
  function saveNamed(label, note) {
    return run("Saving revision", async () => {
      const saved = await saveDesign(
        concept,
        context,
        concept.preview || stage.current.capture(240),
        label,
        note,
      );
      setConcepts(concepts.map((item, i) => (index === i ? saved : item)));
      setNotice("Saved · " + saved.revisionLabel);
      closePanel();
    });
  }
  function change(values, kind) {
    setSamples(null);
    setNotice("");
    if (kind) {
      const d = options.designs[kind];
      values = {
        kind,
        title: d.title,
        values: Object.fromEntries(
          Object.entries(d.fields).map(([k, f]) => [k, f.value]),
        ),
        outline: undefined,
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
    const next = concepts.map((c, i) =>
      i === index
        ? { ...c, ...values, model: null, preview: null, saved: false }
        : c,
    );
    setConcepts(
      values.values ? refreshChecks(next, (_, i) => i === index) : next,
    );
    setReceipt(null);
    setSculpt(null);
  }
  function select(i) {
    setSamples(null);
    setNotice("");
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
  async function accept(result, refine) {
    if (refine) {
      const match = result.concepts.find((c) => c.kind === concept.kind);
      if (!match)
        throw new Error("The provider did not return this model family.");
      const next = concepts.map((c, i) =>
        i === index
          ? {
              ...match,
              ...(selection === "custom" ? { mark: concept.mark } : {}),
              direction: c.direction,
              revisionId: c.revisionId,
              revisionLabel: c.revisionLabel,
            }
          : c,
      );
      if (await build(next, { all: false })) setAnswer(result);
    } else if (await build(result.concepts)) setAnswer(result);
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
      await build(
        refreshChecks(updated, (_, i) => i === index),
        { all: false },
      );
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
    <>
      {header &&
        createPortal(
          <>
            {notice && (
              <p role="status" title={notice}>
                {notice}
              </p>
            )}
            <button
              className="button"
              disabled={locked || !canBuild}
              onClick={openPlan}
            >
              <Workflow size={16} /> Guided design
            </button>
            <button
              className="button"
              disabled={locked || (!canBuild && !inCollection)}
              onClick={inCollection ? showCollection : explore}
            >
              <Shapes size={16} />
              {inCollection ? "View collection" : "Explore shapes"}
            </button>
            <button
              className="button"
              disabled={locked}
              onClick={() => loadHistory()}
            >
              <History size={16} /> History
            </button>
            <button
              className="button"
              disabled={locked || !canSave}
              title={
                canSave
                  ? "Create a named revision"
                  : "Build a full preview and check measurements first"
              }
              onClick={() => {
                report("");
                setPanel("save");
              }}
            >
              <Save size={15} /> Save revision
            </button>
          </>,
          header,
        )}
      <div className="studio-workbench">
        <fieldset disabled={locked} className="studio-sidebar">
          <Evidence
            project={{ ...p, candidates }}
            chooseApp={(id) =>
              chooseApp(id, {
                plan,
                domain,
                iteration: iteration.current,
                back: back
                  ? {
                      ...back,
                      concepts: back.concepts.map(
                        ({ model, signature, ...rest }) => rest,
                      ),
                      samples: null,
                      sculpt: null,
                      reviews: {},
                    }
                  : null,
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
            setDomain={(value) => confirmExit(() => chooseDomain(value))}
            trace={traced}
            selected={selection}
            select={setSelection}
            inverted={inverted}
            invert={setInverted}
            threshold={threshold}
            setThreshold={setThreshold}
            custom={custom}
            pickArt={pickArt}
            openArtwork={importGameArt}
            openCatalog={() => {
              report("");
              setPanel("catalog");
            }}
          />
        </fieldset>
        <section className="studio-center">
          {(back || inCollection) && (
            <div className="studio-return">
              {back && (
                <button
                  className="button"
                  onClick={() => confirmExit(restoreCollection)}
                  disabled={locked}
                >
                  <ArrowLeft size={14} />
                  Back to collection
                </button>
              )}
              {back && !inCollection && (
                <span title={concept.revisionLabel}>
                  {concept.revisionLabel || "Working copy"}
                </span>
              )}
              {inCollection && (
                <select
                  aria-label="Design direction"
                  disabled={locked}
                  value={Math.floor(index / 2)}
                  onChange={(e) =>
                    select(Number(e.target.value) * 2 + (index % 2))
                  }
                >
                  {[0, 1, 2].map((d) => (
                    <option key={d} value={d}>
                      0{d + 1} · {concepts[d * 2].direction}
                    </option>
                  ))}
                </select>
              )}
              {inCollection && !back && <small>{index + 1} of 6 models</small>}
            </div>
          )}
          <div className="studio-concepts" aria-label="Generated concepts">
            {concepts.map(
              (c, i) =>
                (!inCollection ||
                  Math.floor(i / 2) === Math.floor(index / 2)) && (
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
                ),
            )}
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
              {matchedFigure && !back && !inCollection ? (
                <FigureMatch
                  figure={matchedFigure}
                  designs={options.designs}
                  open={printDesign}
                  blocked={locked || !canBuild}
                />
              ) : (
                <>
                  <div
                    className="studio-seal"
                    style={{ background: concept.color }}
                  >
                    {traced?.outline ? (
                      <img src={traced.outline} alt="Emblem proof" />
                    ) : (
                      <DraftingCompass size={62} />
                    )}
                  </div>
                  <h1>{concept.title}</h1>
                </>
              )}
              <p>
                {concept.reason ||
                  (gameSource
                    ? "Plan a standee, collectible and matching pieces from your character, pet, item or monster."
                    : "Review the raised outline, then plan a collection or build this pair locally.")}
              </p>
              {!inCollection && !back && (
                <button
                  className="button primary"
                  disabled={locked || !canBuild}
                  onClick={openPlan}
                >
                  <Workflow size={16} /> Plan six models
                </button>
              )}
              <button
                disabled={locked || !canBuild}
                className="button"
                onClick={() =>
                  run("Building previews", () =>
                    build(concepts, {
                      all: !concepts.some(upToDate),
                    }),
                  )
                }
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
                          : model.colorReference
                            ? "STL · 3MF with display colors · GLB"
                            : model.assembledGlb
                              ? "Separate STLs · Print layout and assembled GLBs"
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
              <details open={!catalog[concept.kind]}>
                <summary>Design review</summary>
                <p>{concept.reason}</p>
                <p>
                  {concept.kind === "token"
                    ? fitNote(concept.kind, concept.values, concepts)
                    : concept.critique}
                </p>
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
              current={
                model && !sculpt && !samples ? designFields(concept) : null
              }
              currentId={model?.id}
              answer={answer}
              service={service}
              setService={setService}
              blocked={!canBuild}
              review={
                model && reviewing === model.id ? reviews[model.id] : null
              }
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
              figure={matchedFigure}
              concept={concept}
              colors={p.colors}
              change={change}
              build={() =>
                run("Building preview", () => build(concepts, { all: false }))
              }
              blocked={!canBuild}
              guide={guide}
              setGuide={({ mode, Width, Height, Thickness }) =>
                setPhone({ mode, Width, Height, Thickness })
              }
              previewFit={previewFit}
              editOutline={() => {
                report("");
                setPanel("outline");
              }}
            />
          )}
          {tab === "Sculpt" && (
            <Sculpt
              key={index}
              image={
                candidate?.cropped ||
                (p.origin.artKey && candidate === p.candidates[0])
                  ? candidate?.url
                  : traced?.source
              }
              options={options}
              configure={configure}
              run={run}
              project={p}
              prompt={concept.sculpt}
              setPrompt={(sculpt) =>
                setConcepts(
                  concepts.map((c, i) =>
                    i === index ? { ...c, sculpt, saved: false } : c,
                  ),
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
      {panel && (
        <StudioPanel
          key={panel}
          size={panel}
          title={
            {
              save: "Save revision",
              unsaved: "Leave this working copy?",
              outline: "Edit outline",
              history: "Design history",
              compare: "Compare revisions",
              explore: "Shape collection",
              plan: "Guided design",
              catalog: "Print catalog",
            }[panel]
          }
          subtitle={
            {
              save: "Save dimensions, shape, artwork and brief on this computer.",
              unsaved:
                "You have changes that are not in History. Rebuild or save a revision to keep them.",
              outline:
                "Adjust the base silhouette. Width stays fixed and the center remains clear for the emblem.",
              history: p.title + " · Local revisions for this app",
              compare: "Drag either model to inspect both from the same angle.",
              plan: p.title + " · Review three pairs before building",
              catalog:
                p.title + " · Open a working copy with the current artwork.",
              explore:
                p.title +
                " · Three directions, each with a promotional and a functional design",
            }[panel]
          }
          locked={locked}
          status={
            panel === "explore"
              ? gallery.filter((i) => i.model).length + " / 6 built"
              : panel === "plan"
                ? {
                    research: "Researching references",
                    draft: "Drafting three pairs",
                    refine: "Reviewing and revising",
                  }[progress?.stage] || status
                : status
          }
          close={panel === "unsaved" ? cancelExit : closePanel}
          error={error}
          stop={panel !== "save" ? cancel : null}
        >
          {panel === "catalog" && (
            <PrintCatalog
              designs={options.designs}
              domain={domain}
              figure={matchedFigure}
              busy={locked || !canBuild}
              open={printDesign}
              project
            />
          )}
          {panel === "plan" && (
            <GuidedPlan
              state={plan}
              update={setPlan}
              project={p}
              options={options}
              trace={traced}
              service={service}
              configure={configure}
              run={run}
              report={report}
              locked={locked}
              request={(data) =>
                run("Planning designs", async () => {
                  const result = await api.studioPlan({
                    id: p.id,
                    domain,
                    seed: iteration.current++,
                    ...data,
                  });
                  signal.current.throwIfAborted();
                  const {
                    brief,
                    goal,
                    gameArt,
                    subject,
                    companion,
                    provider,
                    model,
                    search,
                    attach,
                  } = plan;
                  const prepared = {
                    brief,
                    goal,
                    gameArt,
                    subject,
                    companion,
                    provider,
                    model,
                    search,
                    attach,
                  };
                  setPlan({
                    ...plan,
                    prepared,
                    result,
                    directions: result.directions,
                    review: true,
                  });
                })
              }
              build={() =>
                confirmExit(() =>
                  run("Building six models", () =>
                    buildCollection(plan.directions, plan),
                  ),
                )
              }
            />
          )}
          {panel === "unsaved" && (
            <footer>
              <button
                className="button"
                onClick={() => {
                  cancelExit();
                  pending.resume();
                }}
              >
                Leave without saving
              </button>
              <button className="button primary" onClick={cancelExit}>
                Keep editing
              </button>
            </footer>
          )}
          {panel === "outline" && (
            <OutlineEditor
              outline={concept.outline || shield}
              color={concept.color}
              artwork={traced?.outline}
              apply={applyOutline}
              companion={matched ? companion.title : null}
              locked={locked}
              close={closePanel}
            />
          )}
          {panel === "save" && (
            <SaveForm
              item={concept}
              save={saveNamed}
              locked={locked}
              close={closePanel}
            />
          )}
          {panel === "explore" && (
            <Collection
              items={gallery}
              canBuild={canBuild}
              focus={focus}
              pick={setFocus}
              locked={locked}
              open={(i) => {
                select(i);
                setTab("Dimensions");
                closePanel();
              }}
              more={currentPlan && plan.result ? openPlan : explore}
              planned={currentPlan && !!plan.result}
              options={options}
              defaults={() =>
                confirmExit(() =>
                  run("Building previews", async () => {
                    if (await build(localPair(options, p, domain))) {
                      setAnswer(null);
                      closePanel(false);
                    }
                  }),
                )
              }
            />
          )}
          {panel === "history" && (
            <HistoryList
              page={page}
              current={concept.revisionId}
              more={() => loadHistory(true)}
              open={openCopy}
              compare={compare}
              selected={selected}
              select={setSelected}
              options={options}
              locked={locked}
            />
          )}
          {panel === "compare" && (
            <Compare
              records={records}
              options={options}
              back={() => {
                setPanel("history");
                setRecords(null);
                report("");
              }}
              open={openCopy}
              locked={locked}
            />
          )}
        </StudioPanel>
      )}
    </>
  );
}

export function Studio({ onClose }) {
  const drafts = useRef(new Map());
  const controller = useRef(),
    signal = useRef(),
    [header, setHeader] = useState(null);
  function cancel() {
    controller.current?.abort();
    api.studioStop();
  }
  const ref = useRef(),
    [project, setProject] = useState(null),
    [options, setOptions] = useState(null);
  const [busy, setBusy] = useState(""),
    [showCatalog, setShowCatalog] = useState(false),
    [artDialog, setArtDialog] = useState(null),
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
    controller.current = new AbortController();
    signal.current = controller.current.signal;
    setBusy(label);
    setError("");
    setProgress(null);
    try {
      return await action();
    } catch (e) {
      report(e.message);
    } finally {
      setBusy("");
    }
  }
  const stopAllowed =
    busy &&
    ![
      "Verifying export",
      "Submitting sculpture",
      "Saving key",
      "Saving revision",
    ].includes(busy);
  function leave(close) {
    if (!project) return onClose();
    return run("Closing project", async () => {
      await api.studioClose(project.id);
      drafts.current.clear();
      if (close) onClose();
      else setProject(null);
    });
  }
  function openArtwork(initial, accept) {
    report("");
    setArtDialog({ initial, accept });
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
        {project && (
          <nav
            aria-label="Design actions"
            className="studio-actions"
            ref={setHeader}
          />
        )}
        <div>
          {busy && (
            <>
              <span role="status">
                <LoaderCircle size={17} className="spin" /> {busy}…
              </span>
              {stopAllowed && (
                <button className="button" onClick={cancel}>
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
            header={header}
            error={error}
            status={busy}
            cancel={cancel}
            signal={signal}
            project={project}
            draft={drafts.current.get(project.appId)}
            openArtwork={openArtwork}
            progress={progress}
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
          <Start
            run={run}
            load={setProject}
            progress={progress}
            busy={busy}
            openArtwork={() => openArtwork()}
            openCatalog={() => {
              report("");
              setShowCatalog(true);
            }}
          />
        ))}
      {showCatalog && options && (
        <StudioPanel
          title="Print catalog"
          subtitle="Choose a design and starting size. Adjust every dimension in Studio."
          size="catalog"
          locked={!!busy}
          status={busy}
          error={error}
          close={() => {
            report("");
            setShowCatalog(false);
          }}
        >
          <PrintCatalog
            designs={options.designs}
            busy={!!busy}
            open={(kind, size) =>
              run("Opening print", async () => {
                const next = await api.studioCatalog(kind, size);
                setShowCatalog(false);
                setProject(next);
              })
            }
          />
        </StudioPanel>
      )}
      {artDialog && (
        <StudioPanel
          size="artwork"
          title="Game artwork"
          subtitle={
            project
              ? "Choose a character, monster, pet or item for this project."
              : "Open a public Guidlands or Cache Pal portrait, or crop your own image."
          }
          locked={!!busy}
          error={error}
          close={() => {
            report("");
            setArtDialog(null);
          }}
          status={busy}
          stop={cancel}
        >
          <GameArtwork
            initial={artDialog.initial}
            locked={!!busy}
            files={project?.gameFiles}
            read={(url) =>
              run(
                typeof url === "object"
                  ? "Loading project artwork"
                  : url
                    ? "Reading public profile"
                    : "Choosing artwork",
                () =>
                  api.studioGameArtwork(
                    typeof url === "object"
                      ? { project: project.id, ...url }
                      : url,
                  ),
              )
            }
            apply={(data) =>
              run("Preparing artwork", async () => {
                if (artDialog.accept) artDialog.accept(data);
                else
                  setProject(
                    await api.studioArtworkProject({
                      ticket: data.ticket,
                      url: data.url,
                      subject: data.subject,
                    }),
                  );
                setArtDialog(null);
              })
            }
          />
        </StudioPanel>
      )}
    </dialog>
  );
}
