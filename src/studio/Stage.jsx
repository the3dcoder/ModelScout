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
import { RotateCcw, Scan, Move3D } from "lucide-react";

function clear(object) {
  object?.traverse((o) => {
    o.geometry?.dispose();
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!mat) continue;
      for (const item of Object.values(mat))
        if (item?.isTexture) item.dispose();
      mat.dispose();
    }
  });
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
export const Stage = forwardRef(function Stage(
  { model, guide, ready, fail },
  ref,
) {
  const host = useRef(),
    viewer = useRef();
  const [message, setMessage] = useState("");
  useImperativeHandle(
    ref,
    () => ({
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
    let closed = false,
      controls,
      renderer,
      observer,
      scene;
    ready(null);
    setMessage("Opening preview…");
    (async () => {
      const manager = new T.LoadingManager();
      manager.setURLModifier((url) => {
        if (url.startsWith("blob:") || url.startsWith("data:")) return url;
        throw new Error("External textures are blocked.");
      });
      const { scene: group } = await new GLTFLoader(manager).parseAsync(
        model.glb.buffer.slice(
          model.glb.byteOffset,
          model.glb.byteOffset + model.glb.byteLength,
        ),
        "",
      );
      if (closed) {
        clear(group);
        return;
      }
      if (guide) addPhone(group, guide, model.values.slot);
      scene = new T.Scene();
      const box = new T.Box3().setFromObject(group);
      const center = box.getCenter(new T.Vector3());
      const size = box.getSize(new T.Vector3());
      const extent = Math.max(...size.toArray());
      if (!Number.isFinite(extent) || extent <= 0)
        throw new Error("Model bounds are empty.");
      const wrap = new T.Group();
      wrap.add(group);
      group.position.sub(center);
      wrap.scale.setScalar(2 / extent);
      scene.add(wrap);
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
      const cam = new T.PerspectiveCamera(30, 1, 0.01, 100);
      renderer = new T.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 2));
      host.current.appendChild(renderer.domElement);
      controls = new OrbitControls(cam, renderer.domElement);
      controls.enableDamping = false;
      controls.minDistance = 0.9;
      controls.maxDistance = 16;
      controls.enablePan = false;
      const draw = () => renderer.render(scene, cam);
      controls.addEventListener("change", draw);
      const view = (top) => {
        const angle = [
          "plate",
          "tag",
          "token",
          "tray",
          "dock",
          "spool",
        ].includes(model.kind);
        const stand = model.kind === "stand";
        const distance = angle ? 4.9 : guide ? 6 : stand ? 6.2 : 5.6;
        cam.position
          .set(
            ...(top
              ? [0, 10, 0.001]
              : angle
                ? [0.8, 4.6, 2.7]
                : stand
                  ? [3.9, 2.9, 4.3]
                  : [2.15, 3.3, 4.5]),
          )
          .setLength(distance / Math.min(cam.aspect, 1));
        controls.update();
        draw();
      };
      function resize() {
        if (closed) return;
        const { clientWidth: w, clientHeight: h } = host.current;
        if (!w || !h) return;
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        renderer.setSize(w, h);
        draw();
      }
      resize();
      view(false);
      observer = new ResizeObserver(resize);
      observer.observe(host.current);
      viewer.current = { renderer, scene, camera: cam, view };
      setMessage("");
      ready(model.id);
    })().catch((e) => {
      if (!closed) {
        setMessage("Could not open this preview. " + e.message);
        fail();
      }
    });
    return () => {
      closed = true;
      viewer.current = null;
      observer?.disconnect();
      controls?.dispose();
      clear(scene);
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
    };
  }, [model.id, guide]);
  return (
    <div className="studio-stage" data-model={model.kind}>
      <div ref={host} className="studio-canvas" aria-label="3D model preview" />
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <div className="stage-actions">
          <span>
            <Move3D size={16} /> Drag to rotate · Scroll to zoom
          </span>
          <button
            title="View from above"
            aria-label="View from above"
            onClick={() => viewer.current?.view(true)}
          >
            <Scan size={16} />
          </button>
          <button
            title="Reset camera"
            aria-label="Reset camera"
            onClick={() => viewer.current?.view(false)}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      )}
    </div>
  );
});
