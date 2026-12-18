import React, { useState } from "react";
import { ArrowLeft, Check, Ruler, FolderOpen } from "lucide-react";

export function FitTest({
  model,
  kind,
  onBuild,
  onApply,
  onReturn,
  disabled,
  onSetup,
}) {
  const [choice, setChoice] = useState(null);
  const stand = kind === "stand";
  const kit = kind === "fieldkit";
  const thread = kind.endsWith("cache");
  if (!model)
    return (
      <div className="studio-calibration">
        <h3>
          <Ruler size={16} /> Test the fit first
        </h3>
        <p>
          Compare three clearances with one small{" "}
          {stand
            ? "tab and three angled sockets"
            : kit
              ? "tray gauge and three lids"
              : thread
                ? "threaded plug and three sockets"
                : "body gauge and three rings"}{" "}
          before printing the full{" "}
          {stand ? "stand" : kit ? "field kit" : thread ? "cache" : "capsule"}.
        </p>
        <button className="button full" onClick={() => onBuild(false)}>
          Preview fit test
        </button>
        <button className="button full" onClick={() => onBuild(true)}>
          <FolderOpen size={15} /> Open fit test
        </button>
      </div>
    );
  return (
    <section className="studio-section studio-samples">
      <button className="button" onClick={onReturn}>
        <ArrowLeft size={15} />
        Back to full model
      </button>
      <div>
        <h2>
          {stand
            ? "Stand socket test"
            : kit
              ? "Field kit lid test"
              : thread
                ? "Cache thread test"
                : "Capsule ring test"}
        </h2>
        <p className="studio-small">
          {stand
            ? model.values.angle + "° from vertical · 13 mm engagement"
            : kit
              ? model.values.wall + " mm wall · 7 mm engagement"
              : model.values.bore +
                (thread
                  ? " mm bore · 5 mm pitch"
                  : " mm bore · 10 mm engagement")}
        </p>
      </div>
      {model.reopened && (
        <div className="studio-calibration">
          <h3>Saved measurements</h3>
          <p>
            {stand
              ? model.values.width +
                " mm wide · " +
                model.values.slot +
                " mm case slot · " +
                model.values.back +
                " mm support"
              : kit
                ? model.values.logLength +
                  " × " +
                  model.values.logDiameter +
                  " mm log · " +
                  model.values.pencilLength +
                  " × " +
                  model.values.pencilDiameter +
                  " mm pencil · " +
                  model.values.allowance +
                  " mm allowance"
                : model.values.depth +
                  " mm deep · " +
                  model.values.wall +
                  " mm wall"}{" "}
            · {model.values.relief} mm raised detail
          </p>
          <p>
            Apply to restore these dimensions with your chosen clearance. The
            current artwork and colors stay in place.
          </p>
        </div>
      )}
      <details
        className="studio-calibration"
        open={!!model.reopened && !!model.hasSetup}
      >
        <summary>Print setup · optional</summary>
        <label>
          Printer
          <input
            maxLength={100}
            value={model.setup?.printer ?? ""}
            onChange={(e) => onSetup("printer", e.target.value)}
          />
        </label>
        <label>
          Material
          <input
            maxLength={100}
            value={model.setup?.material ?? ""}
            onChange={(e) => onSetup("material", e.target.value)}
          />
        </label>
        <label>
          Settings notes
          <textarea
            rows={3}
            maxLength={500}
            value={model.setup?.notes ?? ""}
            onChange={(e) => onSetup("notes", e.target.value)}
          />
        </label>
        <p>
          Saved only in the fit test’s design.json when you export this set.
        </p>
      </details>
      <div className="studio-calibration">
        <h3>Print all four pieces</h3>
        <p>
          Use the same material, orientation and slicer settings as the final
          print.
        </p>
        <p>
          {stand
            ? "Insert the tab into each numbered socket at its printed angle."
            : kit
              ? "Slide each labeled lid over the tray gauge until the rim seats."
              : thread
                ? "Turn the plug clockwise into each numbered socket by hand. Back it out after seating."
                : "Insert the narrow end of the gauge into each numbered ring until its flange touches the rim."}{" "}
          {thread
            ? "Choose the smallest clearance that turns freely without binding."
            : "Pick the snug fit that slides freely."}
        </p>
      </div>
      <div
        role="group"
        aria-label="Test clearances"
        className="studio-fit-options"
      >
        <h3>{stand || kit ? "Clearance per side" : "Radial clearance"}</h3>
        {model.gaps.map((gap, i) => (
          <button
            key={gap}
            aria-pressed={choice === gap}
            onClick={() => setChoice(gap)}
          >
            <span>{String.fromCharCode(65 + i)}</span>
            <strong>
              {gap.toFixed(Math.round(gap * 1000) % 10 ? 3 : 2)} mm
            </strong>
            {gap === model.values.gap && <small>Current</small>}
            {choice === gap && <Check size={15} />}
          </button>
        ))}
      </div>
      <button
        className="button primary"
        disabled={choice === null || disabled}
        onClick={() => onApply(choice)}
      >
        Apply to full model
      </button>
      <p className="studio-small">
        {disabled
          ? "Review the artwork before rebuilding."
          : "Applying a clearance rebuilds the full model locally. Check the finished fit before use."}
      </p>
    </section>
  );
}
