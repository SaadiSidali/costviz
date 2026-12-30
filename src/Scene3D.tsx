import { useEffect, useRef, useState } from "react";
import type { Edge } from "@xyflow/react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Box } from "lucide-react";
import { money, services } from "./model";
import { nodeLabel } from "./billing";
import type { Kind, StackNode } from "./model";
import { ServiceIcon } from "./ServiceIcon";
import ManagementBadge from "./ManagementBadge";
import DatabaseBadge from "./DatabaseBadge";
import type { RouteEstimate } from "./network";
import {
  ingressColors,
  connectionAppearance,
  activityPattern,
  activitySegments,
} from "./route-appearance";
import type { ActivityPattern, BidirectionalPattern } from "./route-appearance";

export default function Scene3D({
  nodes,
  edges,
  resetKey,
  onSelect,
  animateTraffic,
  twoWayPattern,
}: {
  nodes: StackNode[];
  edges: Edge[];
  resetKey: number;
  onSelect: (id: string) => void;
  animateTraffic: boolean;
  twoWayPattern: BidirectionalPattern;
}) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Cost changes only update HTML labels; rebuild geometry when the architecture changes.
  const structure = JSON.stringify({
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: n.data.kind,
      x: n.position.x,
      y: n.position.y,
    })),
    edges: edges.map((e) => {
      const traffic = e.data?.traffic as RouteEstimate | undefined;
      return {
        source: e.source,
        target: e.target,
        internet: traffic?.internet ?? false,
        ready: !!traffic,
        status: connectionAppearance(traffic).status,
        pattern: activityPattern(traffic, twoWayPattern),
      };
    }),
  });
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      setFailed(true);
      return;
    }
    setFailed(false);
    const architecture = JSON.parse(structure) as {
      nodes: { id: string; kind: Kind; x: number; y: number }[];
      edges: {
        source: string;
        target: string;
        internet: boolean;
        ready: boolean;
        status: keyof typeof ingressColors;
        pattern: ActivityPattern;
      }[];
    };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor("#fcfbfd", 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.prepend(renderer.domElement);
    const ambient = new THREE.AmbientLight(0xffffff, 1.6);
    scene.add(ambient);
    const light = new THREE.DirectionalLight("#fff9ff", 1.8);
    light.position.set(5, 14, 8);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, {
      left: -20,
      right: 20,
      top: 20,
      bottom: -20,
    });
    scene.add(light);
    const grid = new THREE.GridHelper(70, 70, "#dfd5eb", "#eee7f4");
    grid.position.y = -0.02;
    scene.add(grid);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 300),
      new THREE.ShadowMaterial({ opacity: 0.08 }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.01;
    plane.receiveShadow = true;
    scene.add(plane);
    const xMid =
      architecture.nodes.reduce((s, n) => s + n.x, 0) /
      architecture.nodes.length;
    const yMid =
      architecture.nodes.reduce((s, n) => s + n.y, 0) /
      architecture.nodes.length;
    const anchors = new Map<string, THREE.Vector3>();
    const meshes: THREE.Mesh[] = [];
    const labelAnchors: THREE.Vector3[] = [];
    for (const n of architecture.nodes) {
      const position = new THREE.Vector3(
        (n.x - xMid) / 65,
        0,
        (n.y - yMid) / 65,
      );
      const s = services[n.kind];
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(2.75, 0.22, 1.9),
        new THREE.MeshStandardMaterial({ color: "#e4dced", roughness: 0.7 }),
      );
      base.position.copy(position).add(new THREE.Vector3(0, 0.12, 0));
      base.castShadow = true;
      base.receiveShadow = true;
      scene.add(base);
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.65, 1.55),
        new THREE.MeshStandardMaterial({
          color: s.tint,
          roughness: 0.4,
          metalness: 0.04,
        }),
      );
      cube.position.copy(position).add(new THREE.Vector3(0, 0.55, 0));
      cube.castShadow = true;
      cube.receiveShadow = true;
      cube.userData.id = n.id;
      scene.add(cube);
      meshes.push(cube);
      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(cube.geometry),
        new THREE.LineBasicMaterial({
          color: s.color,
          transparent: true,
          opacity: 0.3,
        }),
      );
      border.position.copy(cube.position);
      scene.add(border);
      const marker = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.025, 24),
        new THREE.MeshStandardMaterial({ color: s.color }),
      );
      marker.position.copy(position).add(new THREE.Vector3(-0.85, 0.89, -0.42));
      scene.add(marker);
      anchors.set(n.id, position);
      labelAnchors.push(position.clone().add(new THREE.Vector3(0, 1.45, 0)));
    }
    const packets: {
      mesh: THREE.Mesh;
      curve: THREE.CatmullRomCurve3;
      phase: number;
      from: number;
      to: number;
    }[] = [];
    for (const edge of architecture.edges) {
      const from = anchors.get(edge.source),
        to = anchors.get(edge.target);
      if (!from || !to) continue;
      const start = from.clone().add(new THREE.Vector3(1.35, 0.17, 0));
      const end = to.clone().add(new THREE.Vector3(-1.35, 0.17, 0));
      const mid = (start.x + end.x) / 2;
      const points = [
        start,
        new THREE.Vector3(mid, 0.17, start.z),
        new THREE.Vector3(mid, 0.17, end.z),
        end,
      ];
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal"),
        color = ingressColors[edge.status];
      if (edge.status === "paid") {
        scene.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, 36, 0.028, 6, false),
            new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
          ),
        );
      } else {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(curve.getPoints(120)),
          new THREE.LineDashedMaterial({
            color,
            dashSize: 0.1,
            gapSize: 0.11,
          }),
        );
        line.computeLineDistances();
        scene.add(line);
      }
      const tips =
        edge.pattern === "forward"
          ? [1]
          : edge.pattern === "return"
            ? [0]
            : [0, 1];
      for (const end of tips) {
        const tip = curve.getPointAt(end),
          tangent = curve.getTangentAt(end).multiplyScalar(end === 0 ? -1 : 1);
        const arrow = new THREE.ArrowHelper(
          tangent,
          tip.clone().sub(tangent.clone().multiplyScalar(0.25)),
          0.25,
          color,
          0.13,
          0.09,
        );
        arrow.cone.renderOrder = 1;
        const material = arrow.cone.material as THREE.Material;
        material.depthTest = false;
        material.depthWrite = false;
        scene.add(arrow);
      }
      if (edge.ready)
        for (const [from, to] of activitySegments(edge.pattern))
          for (let index = 0; index < 3; index++) {
            const mesh = new THREE.Mesh(
              new THREE.SphereGeometry(0.065, 10, 8),
              new THREE.MeshBasicMaterial({
                color: edge.internet ? "white" : "#bcebdc",
              }),
            );
            scene.add(mesh);
            packets.push({ mesh, curve, phase: index / 3, from, to });
          }
    }
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.minDistance = 5;
    controls.maxDistance = 70;
    controls.target.set(0, 0, 0);
    const bounds = new THREE.Box3().setFromPoints(Array.from(anchors.values()));
    const span = Math.max(10, bounds.getSize(new THREE.Vector3()).length());
    function render() {
      renderer.render(scene, camera);
      labelAnchors.forEach((point, i) => {
        const label = labels.current[i];
        if (!label) return;
        const p = point.clone().project(camera);
        label.style.left = `${(p.x * 0.5 + 0.5) * element!.clientWidth}px`;
        label.style.top = `${(-p.y * 0.5 + 0.5) * element!.clientHeight}px`;
        label.style.display = p.z > 1 || p.z < -1 ? "none" : "grid";
      });
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function tick(time: number) {
      packets.forEach((packet) =>
        packet.mesh.position.copy(
          packet.curve.getPointAt(
            packet.from +
              (packet.to - packet.from) *
                ((time / (7000 * Math.abs(packet.to - packet.from)) +
                  packet.phase) %
                  1),
          ),
        ),
      );
      render();
      frame = requestAnimationFrame(tick);
    }
    function activity() {
      cancelAnimationFrame(frame);
      frame = 0;
      const active =
        animateTraffic && !reducedMotion.matches && packets.length > 0;
      packets.forEach((packet) => {
        packet.mesh.visible = active;
      });
      if (active) frame = requestAnimationFrame(tick);
      render();
    }
    reducedMotion.addEventListener("change", activity);
    function resize() {
      if (!element) return;
      const width = element.clientWidth,
        height = element.clientHeight;
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(1, height);
      const distance = (span / Math.min(1, camera.aspect)) * 1.1;
      camera.position.set(distance * 0.65, distance * 1.2, distance * 1.15);
      camera.lookAt(0, 0, 0);
      controls.update();
      render();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    controls.addEventListener("change", render);
    const raycaster = new THREE.Raycaster();
    let down = { x: 0, y: 0 };
    function pointerDown(e: PointerEvent) {
      down = { x: e.clientX, y: e.clientY };
    }
    function pointerUp(e: PointerEvent) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      const hit = raycaster.intersectObjects(meshes)[0];
      if (hit && hit.object.userData.id !== "users")
        select.current(hit.object.userData.id as string);
    }
    function lost(e: Event) {
      e.preventDefault();
      cancelAnimationFrame(frame);
      renderer.domElement.style.display = "none";
      setFailed(true);
    }
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    renderer.domElement.setAttribute(
      "aria-label",
      "3D architecture visualization. Use the 2D view for keyboard editing.",
    );
    renderer.domElement.setAttribute("role", "img");
    resize();
    activity();
    return () => {
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", activity);
      observer.disconnect();
      controls.removeEventListener("change", render);
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      scene.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.LineSegments ||
          object instanceof THREE.Line
        ) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      light.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [structure, resetKey, attempt, animateTraffic]);

  return (
    <div className={`scene3d ${failed ? "failed" : ""}`} ref={host}>
      {failed ? (
        <div className="scene-fallback">
          <Box size={32} />
          <strong>3D needs WebGL</strong>
          <p>
            This browser couldn’t create a 3D context. Your stack is safe;
            switch to 2D to keep building.
          </p>
          <button
            className="button secondary"
            onClick={() => setAttempt((a) => a + 1)}
          >
            Retry 3D
          </button>
        </div>
      ) : (
        nodes.map((n, i) => (
          <div
            className="scene-label"
            key={n.id}
            ref={(el) => {
              labels.current[i] = el;
            }}
          >
            <ServiceIcon kind={n.data.kind} small />
            <strong>{nodeLabel(n)}</strong>
            <ManagementBadge kind={n.data.kind} />
            <DatabaseBadge node={n} />
            <span>
              {n.data.kind === "users"
                ? n.data.detail?.split(" people")[0] + " people"
                : `${money(n.data.cost ?? 0)} / mo`}
            </span>
          </div>
        ))
      )}
    </div>
  );
}
