import React, { useState } from "react";
import { ArrowLeft, Check, Ruler } from "lucide-react";

export function FitTest({ model, kind, onBuild, onApply, onReturn, disabled }) {
  const [choice, setChoice] = useState(null);
  const stand = kind === "stand";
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
            : "body gauge and three rings"}{" "}
          before printing the full {stand ? "stand" : "capsule"}.
        </p>
        <button className="button full" onClick={onBuild}>
          Preview fit test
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
        <h2>{stand ? "Stand socket test" : "Capsule ring test"}</h2>
        <p className="studio-small">
          {stand
            ? model.values.angle + "° from vertical · 13 mm engagement"
            : model.values.bore + " mm bore · 10 mm engagement"}
        </p>
      </div>
      <div className="studio-calibration">
        <h3>Print all four pieces</h3>
        <p>
          Use the same material, orientation and slicer settings as the final
          print.
        </p>
        <p>
          {stand
            ? "Insert the tab into each numbered socket at its printed angle."
            : "Insert the narrow end of the gauge into each numbered ring until its flange touches the rim."}{" "}
          Pick the snug fit that slides freely.
        </p>
      </div>
      <div
        role="group"
        aria-label="Test clearances"
        className="studio-fit-options"
      >
        <h3>Clearance {stand ? "per side" : "at the radius"}</h3>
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
