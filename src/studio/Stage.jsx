import React, {
  useRef,
  useEffect,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RotateCcw, Ruler, Move3D } from "lucide-react";
import "./stage.css";

function clear(object) {
  const resources = new Set();
  object?.traverse((o) => {
    if (o.geometry) resources.add(o.geometry);
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!mat) continue;
      for (const item of Object.values(mat)) {
        if (!item?.isTexture) continue;
        resources.add(item);
        if (item.image?.close) resources.add(item.image);
      }
      resources.add(mat);
    }
  });
  for (const resource of resources) {
    if (resource.dispose) resource.dispose();
    else resource.close();
  }
}

const directions = {
  Front: [0, 0, 1],
  Side: [1, 0, 0],
  Rear: [0, 0, -1],
  Top: [0, 1, 0.000001],
};
function defaultDirection(kind) {
  if (kind === "arcanist" || kind === "pal") return [1.95, 1.15, 6];
  if (kind === "counter") return [0.3, 6, 2.6];
  if (kind === "wraps") return [2, 5.2, 4.4];
  if (kind === "stand") return [3.9, 2.9, 4.3];
  if (kind.endsWith("-fit")) return [0, 5.5, 1.8];
  if (kind === "figurine") return [1.6, 1.5, 5];
  if (kind === "fieldkit") return [1.1, 5, 3.6];
  if (
    ["plate", "tag", "token", "tray", "dock", "spool", "crest"].includes(kind)
  )
    return [0.8, 4.6, 2.7];
  return [2.15, 3.3, 4.5];
}
// Project the eight corners of the centered, normalized scene onto the
// camera axes. Each corner needs enough horizontal and vertical field of view.
function frame(camera, halfSize, direction) {
  const normal = new T.Vector3(...direction).normalize();
  const right = new T.Vector3().crossVectors(camera.up, normal).normalize();
  const up = new T.Vector3().crossVectors(normal, right);
  const slope =
    0.9 * Math.tan(T.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  let distance = 0;
  for (const x of [-halfSize.x, halfSize.x])
    for (const y of [-halfSize.y, halfSize.y])
      for (const z of [-halfSize.z, halfSize.z]) {
        const point = new T.Vector3(x, y, z);
        const required =
          Math.max(
            Math.abs(point.dot(right)) / camera.aspect,
            Math.abs(point.dot(up)),
          ) / slope;
        distance = Math.max(distance, point.dot(normal) + required);
      }
  camera.position.copy(normal).multiplyScalar(distance);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}
function sheet({ renderer, scene, camera, halfSize }, limit = 960) {
  const size = Math.max(128, Math.min(960, Math.floor(limit / 2)));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * 2;
  const context = canvas.getContext("2d");
  context.fillStyle = "#d6e0e8";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const font = Math.round(size * 0.049);
  const bar = font * 2;
  const tile = size - 2;
  const source = renderer.getSize(new T.Vector2());
  const scale = renderer.getPixelRatio();
  const temp = camera.clone();
  temp.aspect = tile / (tile - bar);
  try {
    // Keep the DOM size, active orbit camera and zoom unchanged.
    renderer.setSize(tile / scale, (tile - bar) / scale, false);
    Object.entries(directions).forEach(([name, dir], i) => {
      const x = (i % 2) * size + 1,
        y = Math.floor(i / 2) * size + 1;
      frame(temp, halfSize, dir);
      renderer.render(scene, temp);
      context.fillStyle = "#f5f7fa";
      context.fillRect(x, y, tile, tile);
      context.fillStyle = "#173f52";
      context.font = "600 " + font + "px Segoe UI, sans-serif";
      context.fillText(name, x + font * 0.75, y + font * 1.45);
      context.drawImage(renderer.domElement, x, y + bar, tile, tile - bar);
    });
    return canvas.toDataURL("image/png");
  } finally {
    renderer.setSize(source.x, source.y, false);
    renderer.render(scene, camera);
  }
}
function addPhone(group, guide, slot) {
  const cradle = group.getObjectByName("phone-cradle");
  if (!cradle) throw new Error("The phone cradle could not be located.");
  const landscape = guide.mode === "landscape";
  const w = Number(landscape ? guide.Height : guide.Width),
    h = Number(landscape ? guide.Width : guide.Height),
    d = Number(guide.Thickness);
  // In the print coordinate system the cradle back ends at z=6 and the seat at y=26.
  const device = new T.Mesh(
    new RoundedBoxGeometry(w, h, d, 4, Math.min(4, d / 2)),
    new T.MeshStandardMaterial({
      color: d >= slot ? 0xb44837 : 0x354558,
      metalness: 0.28,
      roughness: 0.4,
    }),
  );
  device.position.set(0, 26 + h / 2, 6 + d / 2);
  const glass = new T.Mesh(
    new RoundedBoxGeometry(w - 6, h - 6, 0.35, 2, 0.15),
    new T.MeshStandardMaterial({ color: 0x10202e, roughness: 0.21 }),
  );
  glass.position.z = d / 2;
  device.add(glass);
  cradle.add(device);
}
async function prepareScene(model, guide, assembled = false) {
  const manager = new T.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith("blob:") || url.startsWith("data:")) return url;
    throw new Error("External textures are blocked.");
  });
  const buffer = assembled ? model.assembledGlb : model.glb;
  const { scene: group } = await new GLTFLoader(manager).parseAsync(
    buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ),
    "",
  );
  const scene = new T.Scene();
  const wrap = new T.Group();
  wrap.add(group);
  scene.add(wrap);
  const local = model.kind !== "sculpture";
  const box = new T.Box3().setFromObject(group, local);
  const bounds = box.getSize(new T.Vector3());
  const dimensions = local
    ? [bounds.x, bounds.z, bounds.y]
        .map((n) => +(n * 1000).toFixed(2))
        .join(" × ") + " mm"
    : "Unverified scale";
  if (guide) {
    addPhone(group, guide, model.values.slot);
    box.setFromObject(group, true);
  }
  const center = box.getCenter(new T.Vector3());
  const size = box.getSize(new T.Vector3());
  const extent = Math.max(...size.toArray());
  if (!Number.isFinite(extent) || extent <= 0) {
    clear(scene);
    throw new Error("Model bounds are empty.");
  }
  group.position.sub(center);
  wrap.scale.setScalar(2 / extent);
  const halfSize = size.divideScalar(extent);
  scene.add(new T.HemisphereLight(0xfff7e9, 0xb5c8e5, 1.75));
  for (const [x, y, z, light, power] of [
    [-4, 6, 2, 0xfffcf1, 2.8],
    [1, 1, -3, 0xb6e1ff, 2],
    [4, 2, 3, 0xe1edff, 1],
  ]) {
    const d = new T.DirectionalLight(light, power);
    d.position.set(x, y, z);
    scene.add(d);
  }

  return { scene, halfSize, dimensions };
}

// Render each generated part with the same lighting and orientation as Studio.
// Reuse one context for the entire batch, then release it even on cancellation.
export function thumbnailRenderer() {
  let renderer;
  return {
    async capture(model) {
      renderer ??= new T.WebGLRenderer({ antialias: true });
      renderer.setSize(240, 240, false);
      renderer.setClearColor(0xf3f6fa);
      const { scene, halfSize } = await prepareScene(model);
      try {
        const camera = new T.PerspectiveCamera(30, 1, 0.01, 100);
        frame(camera, halfSize, defaultDirection(model.kind));
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png");
      } finally {
        clear(scene);
      }
    },
    close() {
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}

export const Stage = forwardRef(function Stage(
  { model, guide, ready, fail, link },
  ref,
) {
  const host = useRef(),
    viewer = useRef();
  const [message, setMessage] = useState("Opening preview…");
  const [active, setActive] = useState("Reset");
  const [dimensions, setDimensions] = useState("");
  const [assemblyId, setAssemblyId] = useState(null);
  const assembled = !!model.assembledGlb && assemblyId === model.id;
  useImperativeHandle(
    ref,
    () => ({
      captureViews: (limit = 960) => {
        if (!viewer.current)
          throw new Error("Wait for the current model to load.");
        return sheet(viewer.current, limit);
      },
      capture: (limit) => {
        const v = viewer.current;
        if (!v) throw new Error("Wait for the current model to load.");
        const { renderer, scene, camera } = v;
        renderer.render(scene, camera);
        if (limit) {
          const frame = document.createElement("canvas"),
            source = renderer.domElement;
          const ratio = Math.min(
            1,
            limit / Math.max(source.width, source.height),
          );
          frame.width = Math.max(1, Math.round(source.width * ratio));
          frame.height = Math.max(1, Math.round(source.height * ratio));
          const context = frame.getContext("2d");
          context.fillStyle = "#f5f7fa";
          context.fillRect(0, 0, frame.width, frame.height);
          context.drawImage(source, 0, 0, frame.width, frame.height);
          return frame.toDataURL("image/png");
        }
        return renderer.domElement.toDataURL("image/png");
      },
    }),
    [],
  );
  useEffect(() => {
    // React can detach the host before a queued size notification arrives
    // or before GLB parsing finishes. Only attach to this live mount.
    const container = host.current;
    if (!container) return;
    let closed = false,
      controls,
      renderer,
      observer,
      peer,
      scene;
    ready?.(null);
    setMessage("Opening preview…");
    (async () => {
      const built = await prepareScene(model, guide, assembled);
      if (closed || host.current !== container || !container.isConnected) {
        clear(built.scene);
        return;
      }
      scene = built.scene;
      const { halfSize } = built;
      setDimensions(built.dimensions);
      const cam = new T.PerspectiveCamera(30, 1, 0.01, 100);
      renderer = new T.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 2));
      container.appendChild(renderer.domElement);
      controls = new OrbitControls(cam, renderer.domElement);
      controls.enableDamping = false;
      controls.minDistance = 0.9;
      controls.maxDistance = 60;
      controls.enablePan = false;
      const draw = () => renderer.render(scene, cam);
      let syncing = false;
      const broadcast = (name) => {
        if (!link || syncing) return;
        const dir = cam.position.clone().normalize().toArray();
        const fit = cam.clone();
        frame(fit, halfSize, dir);
        const zoom = cam.position.length() / fit.position.length();
        link.current = { dir, zoom, name };
        for (const other of link.peers) if (other !== peer) other(link.current);
      };
      peer = ({ dir, zoom, name }) => {
        syncing = true;
        frame(cam, halfSize, dir);
        cam.position.multiplyScalar(zoom);
        controls.update();
        draw();
        setActive(name === "Tilt" ? null : name);
        syncing = false;
      };
      controls.addEventListener("change", () => {
        draw();
        if (!syncing) {
          setActive(null);
          broadcast(null);
        }
      });
      const view = (name) => {
        const tilt = T.MathUtils.degToRad(model.values?.angle ?? 0);
        const dir =
          name === "Tilt"
            ? [0, Math.sin(tilt), Math.cos(tilt)]
            : directions[name] || defaultDirection(model.kind);
        syncing = true;
        frame(cam, halfSize, dir);
        controls.update();
        draw();
        syncing = false;
        setActive(name);
        broadcast(name);
      };
      function resize() {
        if (closed || host.current !== container || !container.isConnected)
          return;
        const { clientWidth: w, clientHeight: h } = container;
        if (!w || !h) return;
        cam.aspect = w / h;
        renderer.setSize(w, h);
        if (link?.current) return peer(link.current);
        syncing = true;
        frame(cam, halfSize, cam.position.toArray());
        controls.update();
        draw();
        syncing = false;
      }
      cam.position.set(0, 0, 1);
      resize();
      link?.peers.add(peer);
      if (link?.current) peer(link.current);
      else view("Reset");
      observer = new ResizeObserver(resize);
      observer.observe(container);
      viewer.current = { renderer, scene, camera: cam, view, halfSize };
      setMessage("");
      ready?.(model.id);
    })().catch((e) => {
      if (!closed) {
        dispose();
        setMessage("Could not open this preview. " + e.message);
        fail?.();
      }
    });
    function dispose() {
      if (closed) return;
      closed = true;
      viewer.current = null;
      link?.peers.delete(peer);
      observer?.disconnect();
      controls?.dispose();
      clear(scene);
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
    }
    return dispose;
  }, [model.id, guide, link, assembled]);
  function moveFocus(e) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll("button")];
    const current = buttons.indexOf(e.target);
    const index =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? buttons.length - 1
          : (current + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) %
            buttons.length;
    buttons[index].focus();
    buttons[index].click();
  }
  return (
    <div className="studio-stage" data-model={model.kind}>
      <div ref={host} className="studio-canvas" aria-label="3D model preview" />
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <>
          <div className="stage-info">
            <span
              title={
                model.kind === "sculpture"
                  ? "Check dimensions in a slicer before printing."
                  : "Width × depth × height of the visible model layout, excluding the phone guide"
              }
            >
              <Ruler size={15} />
              {guide
                ? "Stand only · "
                : assembled
                  ? "Assembled · "
                  : model.parts?.length > 1 && model.kind !== "stand"
                    ? "Layout · "
                    : ""}
              {dimensions}
            </span>
            {model.assembledGlb ? (
              <button
                className="stage-assembly"
                aria-pressed={assembled}
                onClick={() => setAssemblyId(assembled ? null : model.id)}
              >
                {assembled ? "Print layout" : "Show assembled"}
              </button>
            ) : (
              <span className="stage-gesture">
                <Move3D size={15} /> Drag to rotate · Scroll to zoom
              </span>
            )}
          </div>
          <div
            className="stage-actions"
            role="group"
            aria-label="Camera views"
            onKeyDown={moveFocus}
          >
            {Object.keys(directions).map((name) => (
              <button
                key={name}
                aria-label={name === "Top" ? "View from above" : name + " view"}
                aria-pressed={active === name}
                onClick={() => viewer.current?.view(name)}
              >
                {name}
              </button>
            ))}
            {model.kind === "stand" && (
              <button
                aria-label={"Align to " + model.values.angle + "°"}
                title="Look straight at the phone plane"
                aria-pressed={active === "Tilt"}
                onClick={() => viewer.current?.view("Tilt")}
              >
                Align {model.values.angle}°
              </button>
            )}
            <button
              title="Reset camera"
              aria-label="Reset camera"
              onClick={() => viewer.current?.view("Reset")}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </>
      )}
    </div>
  );
});
