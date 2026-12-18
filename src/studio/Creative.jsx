import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  History,
  Layers3,
  Link2,
  RotateCw,
  Save,
  SplitSquareHorizontal,
  X,
  LoaderCircle,
} from "lucide-react";
import { Stage } from "./Stage";
import { changes } from "./revision-tools";
import "./creative.css";

export function StudioPanel({
  title,
  subtitle,
  size,
  locked,
  close,
  error,
  children,
  status,
  stop,
}) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      className={"studio-panel " + size}
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!locked) close();
      }}
    >
      <header>
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {locked && (
          <span role="status">
            <LoaderCircle size={16} className="spin" />
            {status || "Working…"}
          </span>
        )}
        {locked && stop && (
          <button className="button" onClick={stop}>
            Stop
          </button>
        )}
        <button
          className="icon-button"
          disabled={locked}
          onClick={close}
          aria-label={"Close " + title}
        >
          <X size={19} />
        </button>
      </header>
      {error && (
        <div role="alert" className="studio-error">
          {error}
        </div>
      )}
      {children}
    </dialog>
  );
}

export function Collection({
  items,
  canBuild,
  focus,
  pick,
  open,
  more,
  planned,
  defaults,
  locked,
  options,
}) {
  const active = items[focus];
  return (
    <>
      <div className="scout-collection">
        <div className="scout-pairs">
          {[0, 2, 4].map((start, i) => {
            const item = items[start];
            return (
              <section key={i}>
                <h3>
                  <span>0{i + 1}</span>
                  {item?.direction || "Generating…"}
                </h3>
                <div>
                  {[start, start + 1].map((j) => {
                    const c = items[j];
                    const built = !!c?.model;
                    return (
                      <button
                        key={j}
                        aria-pressed={focus === j}
                        disabled={!built}
                        onClick={() => pick(j)}
                        title={c?.title}
                      >
                        {c?.preview && built ? (
                          <img alt="" src={c.preview} />
                        ) : built ? (
                          <Layers3 size={22} />
                        ) : locked && !c?.failed ? (
                          <LoaderCircle size={20} className="spin" />
                        ) : (
                          <X size={18} />
                        )}
                        <span>
                          {c ? options.designs[c.kind].goal : "Preparing"}
                          <strong>
                            {built
                              ? c.title || options.designs[c.kind].title
                              : c?.failed
                                ? "Build failed"
                                : locked
                                  ? "Building…"
                                  : "Rebuild needed"}
                          </strong>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <div className="scout-proof">
          {active?.model ? (
            <Stage model={active.model} />
          ) : (
            <div className="scout-placeholder">
              <Layers3 size={28} />
              {locked
                ? "Building the first models…"
                : "Choose a completed model."}
            </div>
          )}
          {active && (
            <footer>
              <div>
                <h3>{active.title}</h3>
                <p>{active.reason || active.description}</p>
              </div>
              <button
                className="button primary"
                disabled={locked || !active.model}
                onClick={() => open(focus)}
              >
                Edit model
              </button>
            </footer>
          )}
        </div>
      </div>
      <footer>
        <button
          className="button"
          disabled={locked || !canBuild}
          onClick={defaults}
        >
          Project pair
        </button>
        <small>
          {items.filter((c) => c.saved && c.model).length} of 6 saved in History
        </small>
        <button
          className="button"
          disabled={locked || !canBuild}
          onClick={more}
        >
          <RotateCw size={15} /> {planned ? "Review plan" : "Generate six more"}
        </button>
      </footer>
    </>
  );
}

export function SaveForm({ item, save, locked, close }) {
  const [label, setLabel] = useState(""),
    [note, setNote] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!locked && label.trim()) save(label.trim(), note.trim());
      }}
    >
      <div className="scout-form">
        <label>
          Revision name
          <input
            autoFocus
            value={label}
            placeholder={item.title}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={100}
            required
          />
        </label>
        <label>
          Notes (optional)
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="What changed, print settings or fit observations"
          />
        </label>
        <p>
          {item.revisionId
            ? "Based on “" +
              item.revisionLabel +
              "”. Earlier versions stay in History."
            : "Save this design to the current app’s local history."}
        </p>
      </div>
      <footer>
        <button
          type="button"
          className="button"
          onClick={close}
          disabled={locked}
        >
          Cancel
        </button>
        <button className="button primary" disabled={!label.trim() || locked}>
          <Save size={15} /> Save new revision
        </button>
      </footer>
    </form>
  );
}
const when = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export function HistoryList({
  page,
  more,
  open,
  compare,
  locked,
  selected,
  select,
  options,
  current,
}) {
  const [search, setSearch] = useState("");
  const [setsOnly, setSetsOnly] = useState(false);
  const rows = page.items.filter(
    (r) =>
      (!setsOnly || r.collection) &&
      [
        r.label,
        r.title,
        r.note,
        options.designs[r.kind]?.title,
        ...(r.collection?.directions || []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const byId = new Map(page.items.map((r) => [r.id, r.label]));
  return (
    <>
      <div className="scout-history-filter">
        <input
          aria-label="Filter loaded revisions"
          type="search"
          placeholder="Filter loaded revisions by name, family or note"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span>{rows.length} shown</span>
        <label className="studio-check">
          <input
            type="checkbox"
            checked={setsOnly}
            onChange={(e) => setSetsOnly(e.target.checked)}
          />
          Sets only
        </label>
        <button
          className="button primary"
          disabled={selected.length !== 2 || locked}
          onClick={compare}
        >
          <SplitSquareHorizontal size={16} /> Compare ({selected.length}/2)
        </button>
      </div>
      <div className="scout-history">
        {!!page.skipped && (
          <p role="alert">
            Skipped {page.skipped} unreadable revisions. The original records
            are unchanged.
          </p>
        )}
        {!rows.length && (
          <div className="scout-placeholder">
            <History size={32} />
            {search || setsOnly
              ? "No match in loaded revisions."
              : "Build a design to start its history."}
          </div>
        )}
        {rows.map((r) => {
          const position = selected.indexOf(r.id);
          return (
            <article key={r.id} className={position >= 0 ? "is-selected" : ""}>
              <label className="scout-select">
                <input
                  type="checkbox"
                  checked={position >= 0}
                  disabled={
                    locked || (selected.length === 2 && position === -1)
                  }
                  aria-label={"Compare " + r.label}
                  onChange={() =>
                    select(
                      position < 0
                        ? [...selected, r.id]
                        : selected.filter((id) => id !== r.id),
                    )
                  }
                />
                {position >= 0 && <b>{"AB"[position]}</b>}
              </label>
              <img src={r.preview} alt="" />
              <div>
                <h3>
                  {r.label}{" "}
                  {r.id === current && (
                    <small>
                      <Check size={12} /> Current base
                    </small>
                  )}
                </h3>
                <p>
                  {options.designs[r.kind]?.title} · {when(r.createdAt)}
                  {r.parent &&
                    " · From " + (byId.get(r.parent) || r.parent.slice(0, 8))}
                </p>
                {r.note && <p className="scout-note">{r.note}</p>}
                {r.collection && (
                  <p className="scout-members">
                    {r.collection.directions.join(" · ")}
                  </p>
                )}
              </div>
              <div className="scout-history-actions">
                {r.collection && (
                  <button
                    className="button"
                    disabled={locked}
                    onClick={() => open(r.id, true)}
                  >
                    <Layers3 size={15} />
                    Reopen set
                  </button>
                )}
                <button
                  className="button"
                  disabled={locked}
                  onClick={() => open(r.id)}
                >
                  Open copy
                </button>
              </div>
            </article>
          );
        })}
        {page.nextOffset != null && (
          <button className="button" disabled={locked} onClick={more}>
            Load older revisions
          </button>
        )}
      </div>
      <footer>
        <small>Choose two to link their cameras. Select A first, then B.</small>
        <button
          className="button"
          disabled={locked || !selected.length}
          onClick={() => select([])}
        >
          Clear selection
        </button>
      </footer>
    </>
  );
}
export function Compare({ records, options, back, open, locked }) {
  const link = useMemo(() => ({ peers: new Set() }), []);
  const rows = changes(records, options.designs);
  return (
    <>
      <div className="scout-compare">
        {records.map((r, i) => (
          <section key={r.id}>
            <header>
              <b>{"AB"[i]}</b>
              <div>
                <h3>{r.label}</h3>
                <p>
                  {when(r.createdAt)} · {options.designs[r.concept.kind].title}
                </p>
              </div>
              <button
                className="button"
                disabled={locked}
                onClick={() => open(r.id)}
              >
                Open copy
              </button>
            </header>
            <Stage
              model={r.model}
              link={link}
              guide={r.phone?.mode && r.phone.mode !== "off" ? r.phone : null}
            />
          </section>
        ))}
      </div>
      <div className="scout-changes">
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>Changes · {rows.length}</th>
                <th>A</th>
                <th>B</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, ...values], i) => (
                <tr key={i}>
                  <th>{name}</th>
                  {values.map((value, j) => (
                    <td key={j}>
                      {name === "Base color" && (
                        <i style={{ background: value }} />
                      )}
                      {name === "Silhouette" && records[j].concept.outline && (
                        <svg viewBox="0 0 100 100" width="28" height="28">
                          <polygon
                            points={records[j].concept.outline.join(" ")}
                            fill={records[j].concept.color}
                          />
                        </svg>
                      )}
                      {name === "Artwork" && (
                        <img alt="" src={records[j].art.png} />
                      )}
                      {name === "Design brief" ? (
                        <details>
                          <summary>Read brief</summary>
                          <p>{value}</p>
                        </details>
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Shape, color, measurements, artwork and brief match.</p>
        )}
      </div>
      <footer>
        <button className="button" disabled={locked} onClick={back}>
          <ArrowLeft size={15} /> Back to history
        </button>
        <span>
          <Link2 size={15} /> Linked rotation and zoom · Each model fits its own
          view
        </span>
      </footer>
    </>
  );
}
