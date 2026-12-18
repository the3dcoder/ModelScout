import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  Link2,
  Move,
  RotateCcw,
  ScanLine,
  ZoomIn,
} from "lucide-react";
import "./game-artwork.css";

const size = 768;
const clamp = (v, limit) => Math.min(limit, Math.max(0, v));
const center = (image) => ({
  x: image.naturalWidth / 2,
  y: image.naturalHeight / 2,
  zoom: 100,
  remove: false,
  corner: 0,
  tolerance: 24,
});

// Sample the visible image, excluding any margin introduced by the crop.
// Only remove matching regions connected to an edge, preserving interior
// details even when they share the background color.
function clearBackground(data, [left, top, right, bottom], corner, tolerance) {
  const start =
    ((corner > 1 ? bottom : top) * size + (corner % 2 ? right : left)) * 4;
  const [r, g, b, a] = data.subarray(start, start + 4);
  if (!a) return false;
  const queue = new Uint32Array(size * size);
  let end = 0;
  function visit(i) {
    const p = i * 4;
    if (
      !data[p + 3] ||
      Math.abs(data[p] - r) > tolerance ||
      Math.abs(data[p + 1] - g) > tolerance ||
      Math.abs(data[p + 2] - b) > tolerance
    )
      return;
    data[p + 3] = 0;
    queue[end++] = i;
  }
  for (let x = left; x <= right; x++) {
    visit(top * size + x);
    visit(bottom * size + x);
  }
  for (let y = top; y <= bottom; y++) {
    visit(y * size + left);
    visit(y * size + right);
  }
  for (let k = 0; k < end; k++) {
    const i = queue[k];
    if (i % size) visit(i - 1);
    if (i % size < size - 1) visit(i + 1);
    if (i >= size) visit(i - size);
    if (i < size * (size - 1)) visit(i + size);
  }
  return true;
}

function paint(canvas, image, crop, scale) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, size, size);
  const w = image.naturalWidth * scale,
    h = image.naturalHeight * scale;
  const x = size / 2 - crop.x * scale,
    y = size / 2 - crop.y * scale;
  ctx.imageSmoothingEnabled =
    Math.max(image.naturalWidth, image.naturalHeight) > 192;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x, y, w, h);
  const pixels = ctx.getImageData(0, 0, size, size);
  let hint = "";
  if (crop.remove) {
    const bounds = [
      Math.ceil(x),
      Math.ceil(y),
      Math.floor(x + w - 1),
      Math.floor(y + h - 1),
    ].map((n) => clamp(n, size - 1));
    if (clearBackground(pixels.data, bounds, crop.corner, crop.tolerance))
      ctx.putImageData(pixels, 0, 0);
    else hint = "That corner is already transparent. Try another corner.";
  }
  for (let i = 3; i < pixels.data.length; i += 4)
    if (pixels.data[i] >= 32) return { hint };
  return {
    error: "The frame is empty. Reset the crop or reduce background removal.",
  };
}

const moves = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

export function GameArtwork({ read, apply, locked, initial, files = [] }) {
  const [search, setSearch] = useState("");
  const [file, setFile] = useState("");
  const [page, setPage] = useState(0);
  const matches = React.useMemo(() => {
    const words = search.toLowerCase().trim().split(/\s+/);
    return files.filter((name) =>
      words.every((word) => name.toLowerCase().includes(word)),
    );
  }, [files, search]);
  const slice = matches.slice(page * 100, page * 100 + 100);
  const [profile, setProfile] = useState("");
  const [source, setSource] = useState(initial);
  const [subject, setSubject] = useState(initial?.subject || "");
  const [image, setImage] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0, zoom: 100, remove: false });
  const [busy, setBusy] = useState(false);
  const [decodeError, setDecodeError] = useState("");
  const [proof, setProof] = useState({});
  const canvas = useRef(null),
    drag = useRef(null);
  const width = image?.naturalWidth,
    height = image?.naturalHeight;
  const scale = (size / Math.max(width, height)) * (crop.zoom / 100);
  const loading = !!source && !image && !decodeError;
  const disabled = locked || busy || loading;
  const valid =
    crop.x !== "" &&
    crop.y !== "" &&
    crop.x >= 0 &&
    crop.x <= width &&
    crop.y >= 0 &&
    crop.y <= height &&
    crop.zoom >= 25 &&
    crop.zoom <= 1600;

  useEffect(() => {
    if (!source) return;
    let active = true;
    const img = new Image();
    async function decode() {
      if (!/^data:image\//i.test(source.url)) throw new Error();
      img.src = source.url;
      await img.decode();
      if (!active) return;
      if (!img.naturalWidth || !img.naturalHeight) throw new Error();
      setImage(img);
      setCrop(center(img));
    }
    decode().catch(() => {
      if (active)
        setDecodeError(
          "This image could not be opened. Choose a different screenshot or profile.",
        );
    });
    return () => {
      active = false;
    };
  }, [source]);

  useLayoutEffect(() => {
    if (!image || !valid) return;
    try {
      setProof(paint(canvas.current, image, crop, scale));
    } catch {
      setProof({
        error: "Unable to preview this crop. Try a smaller source image.",
      });
    }
  }, [image, crop, scale, valid]);

  async function choose(url) {
    if (disabled) return;
    setBusy(true);
    try {
      const next = await read(url);
      if (!next) return;
      setProfile(typeof url === "string" ? url.trim() : "");
      setImage(null);
      setDecodeError("");
      setProof({});
      setSubject(next.subject || "");
      setSource({ ...next });
    } finally {
      setBusy(false);
    }
  }
  async function accept() {
    if (!image || disabled || !valid || proof.error) return;
    setBusy(true);
    try {
      const url = canvas.current.toDataURL("image/png");
      await apply({
        ticket: source.ticket,
        url,
        game: source.game,
        path: source.path?.split(/[\\/]/).at(-1),
        subject: subject.trim(),
      });
    } finally {
      setBusy(false);
    }
  }
  function edit(values) {
    if (!disabled) setCrop((current) => ({ ...current, ...values }));
  }
  function move(x, y) {
    edit({
      x: clamp(Math.round(x * 10) / 10, width),
      y: clamp(Math.round(y * 10) / 10, height),
    });
  }
  function startDrag(e) {
    if (disabled || !valid || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      pointer: e.pointerId,
      left: e.clientX,
      top: e.clientY,
      x: crop.x,
      y: crop.y,
      factor: size / (e.currentTarget.getBoundingClientRect().width * scale),
    };
  }
  function dragImage(e) {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    move(
      d.x - (e.clientX - d.left) * d.factor,
      d.y - (e.clientY - d.top) * d.factor,
    );
  }
  function nudge(e) {
    if (!valid || disabled || !Object.hasOwn(moves, e.key)) return;
    e.preventDefault();
    const [dx, dy] = moves[e.key],
      amount = e.shiftKey ? 10 : 1;
    move(Number(crop.x) + dx * amount, Number(crop.y) + dy * amount);
  }
  const error =
    decodeError ||
    (image &&
      (!valid
        ? "Keep the center inside the image and zoom between 25% and 1600%."
        : proof.error));
  return (
    <>
      <div className="game-artwork">
        {files.length > 0 && (
          <div className="game-file-choice">
            <label>
              Project artwork · {matches.length.toLocaleString()}
              <input
                aria-label="Find project artwork"
                type="search"
                maxLength={100}
                value={search}
                disabled={disabled}
                placeholder="Search sprites, items, pets…"
                onChange={(e) => {
                  setSearch(e.target.value);
                  setFile("");
                  setPage(0);
                }}
              />
            </label>
            <label>
              Images across this project
              <select
                aria-label="Project image"
                disabled={disabled || !matches.length}
                value={file}
                onChange={(e) => setFile(e.target.value)}
              >
                <option value="">
                  {matches.length ? "Select a file" : "No matching files"}
                </option>
                {slice.map((p) => (
                  <option value={p} key={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            {matches.length > 100 && (
              <label>
                Page
                <select
                  value={page}
                  disabled={disabled}
                  onChange={(e) => {
                    setPage(+e.target.value);
                    setFile("");
                  }}
                >
                  {Array.from(
                    { length: Math.ceil(matches.length / 100) },
                    (_, i) => (
                      <option key={i} value={i}>
                        {i + 1}
                      </option>
                    ),
                  )}
                </select>
              </label>
            )}
            <button
              type="button"
              className="button"
              disabled={disabled || !file}
              onClick={() => choose({ file })}
            >
              Load project image
            </button>
          </div>
        )}
        <form
          className="game-art-source"
          onSubmit={(e) => {
            e.preventDefault();
            if (profile.trim()) choose(profile.trim());
          }}
        >
          <label>
            Public profile URL
            <input
              type="url"
              value={profile}
              maxLength={1000}
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste a Guidlands or Cache Pal profile link"
              disabled={disabled}
              onChange={(e) => setProfile(e.target.value)}
            />
          </label>
          <button
            className="button"
            type="submit"
            disabled={disabled || !profile.trim()}
          >
            <Link2 size={16} /> Load public profile
          </button>
          <span>or</span>
          <button
            className="button"
            type="button"
            disabled={disabled}
            onClick={() => choose("")}
          >
            <ImagePlus size={16} /> Choose image
          </button>
        </form>

        <div className="game-art-stage">
          <div className="game-art-fit">
            <div className="game-art-frame">
              {image ? (
                <canvas
                  ref={canvas}
                  width={size}
                  height={size}
                  tabIndex={disabled ? -1 : 0}
                  role="group"
                  aria-label="Artwork crop"
                  aria-describedby="game-art-help"
                  aria-disabled={disabled}
                  onPointerDown={startDrag}
                  onPointerMove={dragImage}
                  onLostPointerCapture={() => {
                    drag.current = null;
                  }}
                  onKeyDown={nudge}
                />
              ) : (
                <div className="game-art-empty">
                  <ScanLine size={42} strokeWidth={1.4} />
                  <h3>
                    {loading ? "Opening image…" : "Frame one character or pet"}
                  </h3>
                  <p>
                    Start with a portrait or zoom in on one subject in a
                    screenshot.
                  </p>
                </div>
              )}
            </div>
          </div>
          <p id="game-art-help">
            <Move size={14} /> Drag or use the arrow keys to position the
            artwork.
          </p>
        </div>

        <fieldset className="game-art-tools" disabled={!image || disabled}>
          <label>
            Subject name
            <input
              type="text"
              placeholder="Optional character or item name"
              maxLength={80}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <div className="game-art-zoom">
            <label htmlFor="game-art-zoom">
              <ZoomIn size={16} /> Zoom
            </label>
            <input
              id="game-art-zoom"
              type="range"
              min="25"
              max="1600"
              value={crop.zoom || 100}
              aria-valuetext={crop.zoom + "%"}
              onChange={(e) => edit({ zoom: Number(e.target.value) })}
            />
            <input
              type="number"
              aria-label="Zoom percent"
              min="25"
              max="1600"
              value={crop.zoom}
              onChange={(e) => edit({ zoom: e.target.value })}
            />
            %
          </div>
          <div className="game-art-fields">
            {["x", "y"].map((key) => (
              <label key={key}>
                Center {key.toUpperCase()}
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  max={key === "x" ? width : height}
                  value={crop[key]}
                  onChange={(e) => edit({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <p>
            {image
              ? "Center in source pixels (" + width + " × " + height + ")."
              : "Center values use original pixels."}
          </p>
          <label className="studio-check">
            <input
              type="checkbox"
              checked={crop.remove}
              onChange={(e) => edit({ remove: e.target.checked })}
            />
            Remove background
          </label>
          <p>
            Clear colors connected to the edges. The checkerboard shows
            transparency.
          </p>
          {crop.remove && (
            <>
              <div className="game-art-fields">
                <label>
                  Sample corner
                  <select
                    value={crop.corner}
                    onChange={(e) => edit({ corner: Number(e.target.value) })}
                  >
                    {[
                      "Top left",
                      "Top right",
                      "Bottom left",
                      "Bottom right",
                    ].map((name, i) => (
                      <option key={name} value={i}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>
                    Color tolerance <b>{crop.tolerance}</b>
                  </span>
                  <input
                    type="range"
                    aria-label="Color tolerance"
                    min="0"
                    max="120"
                    value={crop.tolerance}
                    onChange={(e) =>
                      edit({ tolerance: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              {proof.hint && <p role="status">{proof.hint}</p>}
            </>
          )}
        </fieldset>
      </div>
      <footer className="game-art-footer">
        <button
          type="button"
          className="button"
          disabled={!image || disabled}
          onClick={() => setCrop(center(image))}
        >
          <RotateCcw size={15} /> Reset crop
        </button>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p>768 × 768 PNG crop. The original image stays unchanged.</p>
        )}
        <button
          type="button"
          className="button primary"
          onClick={accept}
          disabled={!image || disabled || !!error}
        >
          <Check size={17} /> Use artwork
        </button>
      </footer>
    </>
  );
}
