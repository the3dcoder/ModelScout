import React, { useState } from "react";
import { ArrowRight, Check, Layers3 } from "lucide-react";
import { catalog, catalogModel, sizes } from "../../app/studio/catalog.mjs";
import { fitNote } from "../../app/studio/fit-notes.mjs";
import "./print-catalog.css";
const renders = import.meta.glob("./renders/*.webp", {
  eager: true,
  import: "default",
});
const groups = [...new Set(Object.values(catalog).map((entry) => entry.group))];
const picture = (kind) => renders["./renders/" + kind + ".webp"];

function dimensions(values) {
  if (values.bore) return "Ø" + values.bore + " × " + values.depth + " mm";
  if (values.diameter) return "Ø" + values.diameter + " mm";
  if (values.wrapWidth) return values.wrapWidth + " mm cloth";
  return values.height + " mm tall";
}
export function PrintCatalog({ designs, domain, figure, busy, open, project }) {
  const [kind, choose] = useState(
    figure?.kind ||
      Object.keys(catalog).find((k) => catalog[k].domain === domain) ||
      "pal",
  );
  const [size, resize] = useState("standard");
  const design = catalogModel(designs, kind, size);
  const item = catalog[kind];
  const selectedFigure = figure?.kind === kind;
  return (
    <div className="print-catalog">
      <nav aria-label="Print designs">
        {groups.map((group) => (
          <section key={group}>
            <h3>{group}</h3>
            {Object.entries(catalog)
              .filter(([, m]) => m.group === group)
              .map(([key, model]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={kind === key}
                  aria-label={designs[key].title}
                  disabled={busy}
                  onClick={() => {
                    choose(key);
                    resize("standard");
                  }}
                >
                  <img src={picture(key)} alt="" />
                  <span>
                    <strong>{designs[key].title}</strong>
                    <small>{model.caption}</small>
                  </span>
                  {key === kind && <Check size={16} />}
                </button>
              ))}
          </section>
        ))}
      </nav>
      <div className="print-detail">
        <div className="print-scene">
          <span>
            <Layers3 size={15} />
            {item.parts} {item.parts === 1 ? "solid" : "parts · assembled"}
          </span>
          <img alt={design.title + " at standard size"} src={picture(kind)} />
          <small>Standard size</small>
        </div>
        <div className="print-spec">
          <h2>{design.title}</h2>
          <p>{item.summary}</p>
          <div className="print-sizes" role="group" aria-label="Starting size">
            {sizes.map((key) => (
              <button
                key={key}
                type="button"
                disabled={busy}
                aria-pressed={key === size}
                onClick={() => resize(key)}
              >
                <strong>{key}</strong>
                <small>
                  {dimensions(catalogModel(designs, kind, key).values)}
                </small>
              </button>
            ))}
          </div>
          <p>{fitNote(kind, design.values)}</p>
          <div className="print-next">
            <small>
              {item.parts === 1
                ? selectedFigure
                  ? "Uses the colors sampled from this crop."
                  : "Uses the sculpt’s original palette."
                : project
                  ? "Uses the current emblem."
                  : "Starts with initials. Choose an emblem after opening."}
            </small>
            <button
              className="button primary"
              disabled={busy}
              onClick={() => open(kind, size)}
            >
              Build in Studio <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FigureMatch({ figure, designs, open, blocked }) {
  return (
    <section className="figure-match">
      <img src={picture(figure.kind)} alt="" />
      <div>
        <h3>{designs[figure.kind].title}</h3>
        <p>Use this sculpt with colors from your crop.</p>
        <div className="figure-swatches" aria-label="Sampled colors">
          {Object.entries(figure.tones).map(([label, color]) => (
            <span
              title={label + " " + color}
              key={label}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <button
          disabled={blocked}
          onClick={() => open(figure.kind, "standard")}
          className="button primary"
        >
          Build 3D figure <ArrowRight size={15} />
        </button>
      </div>
    </section>
  );
}
