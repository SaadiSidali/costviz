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
import { providerGroups, flattenGroups } from "./provider-groups";
import type { providerBoundary } from "./provider-groups";
import { profileOf } from "./catalog";
import { sceneConnectionCurve } from "./scene-geometry";
import type { ViewSettings } from "./view-settings";

export default function Scene3D({
  nodes,
  edges,
  resetKey,
  onSelect,
  animateTraffic,
  twoWayPattern,
  on2D,
  viewSettings,
}: {
  nodes: StackNode[];
  edges: Edge[];
  resetKey: number;
  onSelect: (id: string) => void;
  animateTraffic: boolean;
  twoWayPattern: BidirectionalPattern;
  on2D: () => void;
  viewSettings: ViewSettings;
}) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneCleanup = useRef<(() => void) | null>(null);
  const activityRef = useRef<(() => void) | null>(null);
  const animateRef = useRef(animateTraffic);
  animateRef.current = animateTraffic;
  const groupLabels = useRef(new Map<string, HTMLDivElement>());
  const routeLabels = useRef(new Map<string, HTMLDivElement>());
  const groupNodes = nodes.map((n) => ({ ...n, measured: { ...n.measured, height: Math.max(150, n.measured?.height ?? 170) } }));
  const groups = flattenGroups(providerGroups(groupNodes, viewSettings)).filter((g) => viewSettings[g.level]);
  useEffect(
    () => () => {
      sceneCleanup.current?.();
      rendererRef.current?.dispose();
      rendererRef.current?.forceContextLoss();
      rendererRef.current = null;
    },
    [],
  );
  // Cost changes only update HTML labels; rebuild geometry when the architecture changes.
  const structure = JSON.stringify({
    boundaries: [viewSettings.provider, viewSettings.region, viewSettings.network, viewSettings.zone],
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: n.data.kind,
      x: n.position.x,
      y: n.position.y,
      measured: n.measured,
      provider: n.data.kind === "users" ? null : profileOf(n).provider,
      placement:
        n.data.kind === "users"
          ? null
          : [profileOf(n).region, profileOf(n).network, profileOf(n).zone],
    })),
    edges: edges.map((e) => {
      const traffic = e.data?.traffic as RouteEstimate | undefined;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        internet: traffic?.internet ?? false,
        ready: !!traffic,
        status: connectionAppearance(traffic).status,
        pattern: activityPattern(traffic, twoWayPattern),
        boundary: e.data?.providerBoundary as
          | ReturnType<typeof providerBoundary>
          | undefined,
      };
    }),
  });
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer =
        rendererRef.current ??
        new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "low-power",
        });
      rendererRef.current = renderer;
    } catch {
      setFailed(true);
      return;
    }
    setFailed(false);
    const architecture = JSON.parse(structure) as {
      nodes: {
        id: string;
        kind: Kind;
        x: number;
        y: number;
        provider: string | null;
      }[];
      edges: {
        id: string;
        source: string;
        target: string;
        internet: boolean;
        ready: boolean;
        status: keyof typeof ingressColors;
        pattern: ActivityPattern;
        boundary?: ReturnType<typeof providerBoundary>;
      }[];
    };
    const scene = new THREE.Scene();
    let frame = 0,
      disposed = false,
      stopped = false;
    const removals: (() => void)[] = [];
    function cleanup() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      activityRef.current = null;
      removals.reverse().forEach((remove) => remove());
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((m) => m.dispose());
        }
        if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
      });
      renderer.renderLists.dispose();
      renderer.domElement.remove();
    }
    sceneCleanup.current = cleanup;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
      Math.max(1, architecture.nodes.length);
    const yMid =
      architecture.nodes.reduce((s, n) => s + n.y, 0) /
      Math.max(1, architecture.nodes.length);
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
      labelAnchors.push(position.clone().add(new THREE.Vector3(0, 0.8, 0)));
    }
    const packets: {
      mesh: THREE.Mesh;
      curve: THREE.CatmullRomCurve3;
      phase: number;
      from: number;
      to: number;
    }[] = [];
    const providerAnchors = new Map<string, THREE.Vector3>();
    const routeAnchors = new Map<string, THREE.Vector3>();
    for (const group of groups) {
      const box = new THREE.Box3(
        new THREE.Vector3(
          (group.x - xMid - 111) / 65,
          0,
          (group.y - yMid - 85) / 65,
        ),
        new THREE.Vector3(
          (group.x + group.width - xMid - 111) / 65,
          0,
          (group.y + group.height - yMid - 85) / 65,
        ),
      );
      const size = box.getSize(new THREE.Vector3()),
        center = box.getCenter(new THREE.Vector3());
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x, size.z),
        new THREE.MeshBasicMaterial({
          color: group.tint,
          transparent: true,
          opacity: group.level === "provider" ? 0.4 : 0.16,
          depthWrite: false,
        }),
      );
      floor.rotation.x = -Math.PI / 2;
      const layer = ["provider", "region", "network", "zone"].indexOf(
        group.level,
      );
      floor.position.set(center.x, 0.004 + layer * 0.004, center.z);
      scene.add(floor);
      const outline = [
        new THREE.Vector3(box.min.x, 0.025, box.min.z),
        new THREE.Vector3(box.max.x, 0.025, box.min.z),
        new THREE.Vector3(box.max.x, 0.025, box.max.z),
        new THREE.Vector3(box.min.x, 0.025, box.max.z),
        new THREE.Vector3(box.min.x, 0.025, box.min.z),
      ];
      const boundaryLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(outline),
        new THREE.LineDashedMaterial({
          color: group.color,
          transparent: true,
          opacity: 0.7,
          dashSize:
            group.level === "network"
              ? 10000
              : group.level === "zone"
                ? 0.04
                : 0.18,
          gapSize: group.level === "network" ? 0 : 0.08,
        }),
      );
      boundaryLine.computeLineDistances();
      scene.add(boundaryLine);
      providerAnchors.set(
        group.id,
        new THREE.Vector3(box.min.x + 0.25, 0.25, box.min.z + 0.3),
      );
    }
    for (const edge of architecture.edges) {
      const from = anchors.get(edge.source),
        to = anchors.get(edge.target);
      if (!from || !to) continue;
      const start = from.clone().add(new THREE.Vector3(1.35, 0.17, 0));
      const end = to.clone().add(new THREE.Vector3(-1.35, 0.17, 0));
      const curve = sceneConnectionCurve(start, end),
        color = ingressColors[edge.status];
      if (edge.boundary)
        routeAnchors.set(
          edge.id,
          curve.getPointAt(0.5).add(new THREE.Vector3(0, 0.7, 0)),
        );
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
    removals.push(() => controls.dispose());
    controls.enableDamping = false;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.minDistance = 5;
    controls.maxDistance = 70;
    controls.target.set(0, 0, 0);
    const bounds = new THREE.Box3().setFromPoints(Array.from(anchors.values()));
    const span = Math.max(10, bounds.getSize(new THREE.Vector3()).length());
    controls.maxDistance = Math.max(70, span * 4);
    function fail() {
      stopped = true;
      cancelAnimationFrame(frame);
      setFailed(true);
    }
    function positionLabel(
      label: HTMLDivElement | null | undefined,
      point: THREE.Vector3,
    ) {
      if (!label) return;
      const p = point.clone().project(camera);
      label.style.left = `${(p.x * 0.5 + 0.5) * element!.clientWidth}px`;
      label.style.top = `${(-p.y * 0.5 + 0.5) * element!.clientHeight}px`;
      label.style.display =
        p.z > 1 || p.z < -1 || !Number.isFinite(p.x + p.y) ? "none" : "grid";
    }
    function render() {
      if (disposed || stopped) return false;
      try {
        renderer.render(scene, camera);
        labelAnchors.forEach((point, i) => {
          positionLabel(labels.current[i], point);
        });
        providerAnchors.forEach((p, id) =>
          positionLabel(groupLabels.current.get(id), p),
        );
        routeAnchors.forEach((p, id) =>
          positionLabel(routeLabels.current.get(id), p),
        );
        return true;
      } catch {
        fail();
        return false;
      }
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function tick(time: number) {
      if (disposed || stopped) return;
      try {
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
        if (render()) frame = requestAnimationFrame(tick);
      } catch {
        fail();
      }
    }
    function activity() {
      cancelAnimationFrame(frame);
      frame = 0;
      const active =
        animateRef.current &&
        !reducedMotion.matches &&
        packets.length > 0 &&
        !stopped &&
        !disposed;
      packets.forEach((packet) => {
        packet.mesh.visible = active;
      });
      if (active) frame = requestAnimationFrame(tick);
      render();
    }
    reducedMotion.addEventListener("change", activity);
    removals.push(() => reducedMotion.removeEventListener("change", activity));
    activityRef.current = activity;
    function resize() {
      if (!element || disposed || stopped) return;
      const width = element.clientWidth,
        height = element.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      const distance = (span / Math.min(1, camera.aspect)) * 1.1;
      camera.position.set(distance * 0.65, distance * 1.2, distance * 1.15);
      camera.lookAt(0, 0, 0);
      controls.update();
      render();
    }
    const observer = new ResizeObserver(resize);
    removals.push(() => observer.disconnect());
    observer.observe(element);
    controls.addEventListener("change", render);
    removals.push(() => controls.removeEventListener("change", render));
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
      stopped = true;
      cancelAnimationFrame(frame);
      renderer.domElement.style.display = "none";
      setFailed(true);
    }
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    removals.push(() => {
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
    });
    renderer.domElement.setAttribute(
      "aria-label",
      "3D architecture visualization. Use the 2D view for keyboard editing.",
    );
    renderer.domElement.setAttribute("role", "img");
    resize();
    activity();
    return cleanup;
  }, [structure, resetKey, attempt]);
  useEffect(() => {
    activityRef.current?.();
  }, [animateTraffic]);

  return (
    <div className={`scene3d ${failed ? "failed" : ""}`} ref={host}>
      {failed ? (
        <div className="scene-fallback">
          <Box size={32} />
          <strong>3D graphics are unavailable</strong>
          <p>
            The browser couldn’t start or keep a 3D graphics context. Your stack
            is safe; switch to 2D to keep building.
          </p>
          <button
            className="button secondary"
            onClick={() => {
              sceneCleanup.current?.();
              rendererRef.current?.dispose();
              rendererRef.current?.forceContextLoss();
              rendererRef.current = null;
              setAttempt((a) => a + 1);
            }}
          >
            Retry 3D
          </button>
          <button className="text-button" onClick={on2D}>
            Return to 2D
          </button>
        </div>
      ) : (
        <>
          {groups.map((g) => (
            <div
              className={`scene-provider-label level-${g.level}`}
              data-level={g.level}
              key={g.id}
              ref={(el) => {
                if (el) groupLabels.current.set(g.id, el);
                else groupLabels.current.delete(g.id);
              }}
              style={{ borderColor: g.color, color: g.color }}
            >
              {g.label} · {g.members.length}{" "}
              {g.members.length === 1 ? "service" : "services"}
            </div>
          ))}
          {edges.map((e) => {
            const boundary = e.data?.providerBoundary as
              | ReturnType<typeof providerBoundary>
              | undefined;
            if (!boundary || !viewSettings.connectionLabels) return null;
            return (
              <div
                className="scene-route-label"
                key={e.id}
                ref={(el) => {
                  if (el) routeLabels.current.set(e.id, el);
                  else routeLabels.current.delete(e.id);
                }}
              >
                <strong
                  className={`route-scope ${boundary.internet ? "scope-internet" : "scope-private"}`}
                >
                  {boundary.trafficLabel}
                </strong>
                {boundary.crosses && <span>↗ {boundary.path}</span>}
              </div>
            );
          })}
          {nodes.map((n, i) => (
            <div
              className="scene-label"
              key={n.id}
              ref={(el) => {
                labels.current[i] = el;
              }}
            >
              <ServiceIcon kind={n.data.kind} small />
              <strong>{nodeLabel(n)}</strong>
              {viewSettings.details && <ManagementBadge kind={n.data.kind} />}
              <DatabaseBadge node={n} />
              {n.data.replicaOf && <small>Replica of {n.data.replicaOf}</small>}
              {!!n.data.replicaCount && <small>{n.data.replicaCount} linked replicas</small>}
              <span>
                {n.data.kind === "users"
                  ? n.data.detail?.split(" people")[0] + " people"
                  : `${money(n.data.cost ?? 0)} / mo`}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
