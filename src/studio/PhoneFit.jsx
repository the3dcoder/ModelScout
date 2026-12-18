import React, { useState } from "react";
import { phoneFit, phoneMeasurements } from "../../app/studio/phone-fit.mjs";

const mm = (value) =>
  (value > 0 && value < 0.1 ? "<0.1" : Math.round(value * 10) / 10) + " mm";

function Suggestion({ fit, values, apply }) {
  if (fit.error)
    return (
      <p className="studio-warning" role="alert">
        {fit.error}
      </p>
    );
  const { width, slot, back, angle } = fit.values;
  const { baseDepth, rowFromFront, edge, margin } = fit.projection;
  const matches =
    values.width === width && values.slot === slot && values.back === back;
  return (
    <>
      <div className="studio-small" aria-live="polite">
        <strong>{matches ? "Current fit" : "Suggested fit"}</strong>
        <p>
          {mm(slot)} slot · {mm(width)} stand width · {mm(back)} support
        </p>
        <p>
          {mm(fit.shelf)} shelf with a {mm(fit.notch)} charging notch.{" "}
          {mm(fit.overhang)} overhang per side.
        </p>
      </div>
      {margin <= 0 && (
        <p className="studio-warning" role="alert">
          The phone center projects{" "}
          {margin === 0 ? "onto" : mm(-margin) + " beyond"} the {edge} edge. Try
          a lower tilt and recheck.
        </p>
      )}
      <button
        type="button"
        className="button full"
        disabled={matches}
        onClick={() => apply(fit.values)}
      >
        Apply phone fit
      </button>
      <p className="studio-small">
        Choose Update 3D preview to rebuild after editing.
      </p>
      <details>
        <summary>Repeat this setup</summary>
        <p>
          Center the phone. Each side of the suggested shelf sits under{" "}
          {mm(fit.contact)} of the case. Check plug clearance and cable bend.
        </p>
        <p>
          Seat both tabs in the {angle}° row, {mm(rowFromFront)} from the front.
          Mark the base position and repeat the same phone orientation.
        </p>
        <p>
          {margin > 0 && (
            <>
              The phone center projects {mm(margin)} inside the {edge}{" "}
              edge.{" "}
            </>
          )}
          This estimate uses only the centered phone over a {mm(baseDepth)}{" "}
          base. It ignores case bumps, stand weight and other forces. Test
          stability before filming.
        </p>
      </details>
    </>
  );
}

export function PhoneFit({ guide, setGuide, values, apply }) {
  const [spare, setSpare] = useState("1");
  const fit = phoneFit(guide, values, spare);
  return (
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
      {fit && (
        <>
          <p className="studio-small">
            Enter your phone size with its case in mm. This illustration ignores
            camera bumps, buttons and lens positions.
          </p>
          <div className="studio-device">
            {phoneMeasurements.map(([key, min, max]) => (
              <label key={key}>
                {key}
                <input
                  type="number"
                  step="any"
                  min={min}
                  max={max}
                  aria-label={"Phone " + key.toLowerCase()}
                  value={guide[key]}
                  onChange={(e) =>
                    setGuide({ ...guide, [key]: e.target.value })
                  }
                />
              </label>
            ))}
          </div>
          {guide.valid && (
            <>
              <p className="studio-small">
                {guide.clearance > 0
                  ? guide.clearance +
                    " mm spare depth. Allow for print tolerances."
                  : "Case fills or exceeds the slot. Increase the case slot."}{" "}
                Check the actual camera view on your device.
              </p>
              <label className="studio-number">
                <span>Spare space (mm)</span>
                <input
                  type="number"
                  aria-label="Spare space (mm)"
                  min={0.1}
                  step={0.1}
                  value={spare}
                  onChange={(e) => setSpare(e.target.value)}
                />
              </label>
            </>
          )}
          <Suggestion fit={fit} values={values} apply={apply} />
        </>
      )}
    </div>
  );
}
