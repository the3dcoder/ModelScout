import React, { useId, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { normalizeOutline } from "../../app/studio/outline.mjs";
import "./outline.css";

const axes = ["X", "Y"];
const ticks = [0, 25, 50, 75, 100];
const clamp = (n) => Math.max(0, Math.min(100, n));
const nudge = (n) => clamp(Math.round(n * 100) / 100);
const coordinates = (points) => points.map((p) => p.join(",")).join(" ");
const arrows = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [1, -1],
  ArrowDown: [1, 1],
};

function pointerLocation(e) {
  const transform = e.currentTarget.ownerSVGElement.getScreenCTM();
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(
    transform.inverse(),
  );
}

export function OutlineEditor({
  outline,
  color,
  artwork,
  apply,
  companion,
  locked,
  close,
}) {
  const [initial] = useState(() => normalizeOutline(outline));
  const [points, setPoints] = useState(initial);
  const [index, select] = useState(0);
  const [both, setBoth] = useState(false);
  const drag = useRef(null);
  const id = useId();
  const count = points.length;
  // Preserve partially typed decimals in the fields. Keep a visible handle
  // on the grid even when the entered value is blank or out of bounds.
  const numeric = points.map((point) =>
    point.map((v) => (v === "" ? NaN : Number(v))),
  );
  const display = numeric.map((p, i) =>
    p.map((n, j) => (Number.isFinite(n) ? clamp(n) : initial[i][j])),
  );
  const [x, y] = display[index];
  const changed = numeric.map((p, i) => p.some((v, j) => v !== initial[i][j]));
  const edited = changed.some(Boolean);
  let valid, error;
  try {
    valid = normalizeOutline(numeric);
  } catch (e) {
    error = e.message;
  }

  function move(i, point) {
    if (!locked)
      setPoints((previous) =>
        previous.map((old, k) => (k === i ? point : old)),
      );
  }
  function startDrag(e, i) {
    if (locked || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    select(i);
    const p = pointerLocation(e);
    drag.current = {
      pointer: e.pointerId,
      i,
      dx: display[i][0] - p.x,
      dy: display[i][1] - p.y,
      original: points[i],
    };
  }
  function updateDrag(e) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const p = pointerLocation(e);
    move(d.i, [nudge(p.x + d.dx), nudge(p.y + d.dy)]);
  }
  function endDrag(e) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (e.type === "pointercancel") move(d.i, d.original);
    drag.current = null;
  }
  function handleKey(e, i) {
    if (locked || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(i);
    } else if (Object.hasOwn(arrows, e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const [axis, step] = arrows[e.key];
      const point = display[i].slice();
      point[axis] = nudge(point[axis] + step * (e.shiftKey ? 0.1 : 1));
      move(i, point);
    }
  }
  return (
    <>
      <div className="outline-editor" data-testid="outline-editor">
        <div className="outline-grid">
          <svg
            viewBox="-11 -10 122 118"
            data-testid="outline-canvas"
            role="group"
            aria-label="Outline points"
          >
            <defs>
              <pattern
                id={id + "-grid"}
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M5 0H0V5"
                  stroke="#d6e1ea"
                  strokeWidth=".25"
                  fill="none"
                />
              </pattern>
            </defs>
            <rect
              width="100"
              height="100"
              fill={"url(#" + id + "-grid)"}
              stroke="#b2c7d6"
              strokeWidth=".35"
            />
            {ticks.map((n) => (
              <g key={n} className="outline-ticks" aria-hidden="true">
                <text x={n} y="-4">
                  {n}
                </text>
                <text x="-6" y={n + 1}>
                  {n}
                </text>
              </g>
            ))}
            <path d="M0 50H100M50 0V100" stroke="#b2c7d6" strokeWidth=".35" />
            {edited && (
              <polygon
                points={coordinates(initial)}
                fill="none"
                stroke="#617e94"
                strokeDasharray="1 1"
                strokeWidth=".45"
              />
            )}
            <polygon
              points={coordinates(display)}
              fill={color}
              fillOpacity=".21"
              stroke={error ? "#b33f30" : "#176866"}
              strokeWidth=".8"
              strokeLinejoin="round"
            />
            <circle
              cx="50"
              cy="50"
              r="24"
              fill="#fff"
              fillOpacity=".6"
              stroke="#607983"
              strokeDasharray="1.2 1.1"
              strokeWidth=".4"
            />
            {artwork && (
              <image
                href={artwork}
                x="34"
                y="34"
                width="32"
                height="32"
                opacity=".8"
                aria-hidden="true"
              />
            )}
            <path
              d={"M0 " + y + "H" + x + "V0"}
              stroke="#13635f"
              strokeWidth=".4"
              strokeDasharray="1 1"
              fill="none"
            />
            {display.map(([px, py], i) => (
              <g
                key={i}
                className="outline-handle"
                transform={"translate(" + px + " " + py + ")"}
                role="button"
                aria-label={"Outline point " + (i + 1)}
                aria-pressed={i === index}
                aria-describedby={id + "-help"}
                aria-disabled={locked}
                tabIndex={i === index && !locked ? 0 : -1}
                onFocus={() => select(i)}
                onClick={() => !locked && select(i)}
                onKeyDown={(e) => handleKey(e, i)}
                onPointerDown={(e) => startDrag(e, i)}
                onPointerMove={updateDrag}
                onPointerUp={endDrag}
                onLostPointerCapture={endDrag}
                onPointerCancel={endDrag}
              >
                <circle r="3.3" fill="transparent" />
                <circle className="outline-node" r="1.4" />
              </g>
            ))}
            <circle
              cx={x}
              cy={y}
              r="2.1"
              fill={error ? "#ad392a" : "#0c655f"}
              stroke="white"
              strokeWidth=".6"
              pointerEvents="none"
            />
          </svg>
        </div>
        <div className="outline-controls">
          <div className="outline-switch">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous point"
              disabled={locked}
              onClick={() => select((index + count - 1) % count)}
            >
              <ChevronLeft size={18} />
            </button>
            <select
              aria-label="Selected point"
              value={index}
              disabled={locked}
              onChange={(e) => select(Number(e.target.value))}
            >
              {points.map((_, i) => (
                <option key={i} value={i}>
                  Point {i + 1} of {count}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="icon-button"
              aria-label="Next point"
              disabled={locked}
              onClick={() => select((index + 1) % count)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="outline-fields">
            {axes.map((axis, j) => (
              <label key={axis}>
                {axis}
                <input
                  type="number"
                  aria-label={"Point " + axis}
                  value={points[index][j]}
                  disabled={locked}
                  min={0}
                  max={100}
                  step="any"
                  aria-invalid={
                    !(numeric[index][j] >= 0 && numeric[index][j] <= 100)
                  }
                  onChange={(e) =>
                    move(
                      index,
                      points[index].map((v, k) =>
                        j === k ? e.target.value : v,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </div>
          <p>
            Use 0 to 100 on each axis. X increases to the right and Y increases
            downward.
          </p>
          <button
            type="button"
            className="outline-restore"
            disabled={locked || !changed[index]}
            onClick={() => move(index, initial[index])}
          >
            <RotateCcw size={14} /> Reset point
          </button>
          <div className="outline-help">
            <h3>Adjust the silhouette</h3>
            <p id={id + "-help"}>
              Drag a point or focus it and press the arrow keys. Hold Shift for
              steps of 0.1.
            </p>
            <p>
              Keep the dashed circle clear for the mark. Leave at least 4 units
              between neighboring points.
            </p>
          </div>
          {error ? (
            <div
              role="alert"
              className="outline-check invalid"
              data-testid="outline-error"
            >
              <TriangleAlert size={17} />
              {error}
            </div>
          ) : (
            <div className="outline-check" role="status">
              <CircleCheck size={17} />
              {edited ? "Outline ready to apply" : "Outline meets shape limits"}
            </div>
          )}
        </div>
      </div>
      <footer className="outline-footer">
        <button
          type="button"
          className="button"
          disabled={locked || !edited}
          onClick={() => setPoints(initial)}
        >
          <RotateCcw size={15} />
          Reset outline
        </button>
        {companion && (
          <label className="studio-check" title={"Also rebuild " + companion}>
            <input
              type="checkbox"
              checked={both}
              disabled={locked}
              onChange={(e) => setBoth(e.target.checked)}
            />
            Apply to both
          </label>
        )}
        <button
          type="button"
          className="button"
          disabled={locked}
          onClick={close}
        >
          Cancel
        </button>
        <button
          type="button"
          className="button primary"
          disabled={locked || !valid || !edited}
          onClick={() => apply(valid, both)}
        >
          <Check size={16} />
          Apply outline
        </button>
      </footer>
    </>
  );
}
