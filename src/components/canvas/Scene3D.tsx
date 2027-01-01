import type { TrafficFlowEdge } from "./TrafficEdge";
import type { Point } from "../../utils/canvas/panel-position";
import { flowColors } from "../../config/traffic";
import { Box } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Service } from "../../config/catalog";
import { Pattern, GroupLevel, reducedMotionQuery } from "../../config/values";
import { money } from "../../utils/format";

import { profileOf, providerColors } from "../../config/catalog";
import type { ViewSettings } from "../../config/view-settings";
import type { Kind, StackNode } from "../../models/model";
import type { providerBoundary } from "../../utils/canvas/provider-groups";
import {
  flattenGroups,
  providerGroups,
} from "../../utils/canvas/provider-groups";
import type { ActivityPattern } from "../../utils/canvas/route-appearance";
import { activitySegments } from "../../utils/canvas/route-appearance";
import { sceneConnectionCurve } from "../../utils/canvas/scene-geometry";
import { createServiceModel } from "../../utils/canvas/scene-models";
import { nodeLabel } from "../../utils/pricing/billing";

import { ServiceIcon } from "../services/ServiceIcon";

export default function Scene3D({
  nodes,
  edges,
  resetKey,
  onSelect,
  animateTraffic,
  trace,
  on2D,
  viewSettings,
}: {
  nodes: StackNode[];
  edges: TrafficFlowEdge[];
  resetKey: number;
  onSelect: (id: string) => void;
  animateTraffic: boolean;
  trace: string;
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
  const groupNodes = nodes.map((n) => ({
    ...n,
    measured: {
      ...n.measured,
      height: Math.max(150, n.measured?.height ?? 170),
    },
  }));
  const groups = flattenGroups(providerGroups(groupNodes, viewSettings)).filter(
    (g) => viewSettings[g.level],
  );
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
    boundaries: [
      viewSettings.provider,
      viewSettings.region,
      viewSettings.network,
      viewSettings.zone,
    ],
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: n.data.kind,
      x: n.position.x + (n.measured?.width ?? 222) / 2 - 111,
      y: n.position.y + (n.measured?.height ?? 154) / 2 - 77,
      measured: n.measured,
      provider: n.data.kind === Service.users ? null : profileOf(n).provider,
      role: n.data.database?.role,
      placement:
        n.data.kind === Service.users
          ? null
          : [profileOf(n).region, profileOf(n).network, profileOf(n).zone],
    })),
    edges: edges
      .filter((e) => !trace || e.id === trace)
      .map(({ id, source, target, data }) => ({
        id,
        source,
        target,
        points: data!.points,
        internet: data!.flow.internet,
        pattern: data!.flow.pattern,
        boundary: trace ? data!.providerBoundary : undefined,
      })),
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
        role?: string;
      }[];
      edges: {
        id: string;
        source: string;
        target: string;
        internet: boolean;
        points: Point[];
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
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry);
          const assigned = Array.isArray(object.material)
            ? object.material
            : [object.material];
          assigned.forEach((m) => materials.add(m));
        }
        if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.renderLists.dispose();
      renderer.domElement.remove();
    }
    sceneCleanup.current = cleanup;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor("#101c34", 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.prepend(renderer.domElement);
    const ambient = new THREE.HemisphereLight("#eaf4ff", "#99acff", 2);
    scene.add(ambient);
    const rim = new THREE.DirectionalLight("#70ccff", 2.5);
    rim.position.set(-4, 4, -6);
    scene.add(rim);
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
    const grid = new THREE.GridHelper(90, 45, "#21304b", "#21304b");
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
        (n.x - xMid) / 56,
        0,
        (n.y - yMid) / 56,
      );
      const palette = n.provider
        ? providerColors[n.provider as keyof typeof providerColors]
        : providerColors["Custom host"];
      const model = createServiceModel(
        n.kind,
        n.id,
        palette[0],
        palette[1],
        n.role,
      );
      model.position.copy(position);
      scene.add(model);
      meshes.push(...(model.children as THREE.Mesh[]));
      anchors.set(n.id, position);
      const height = new THREE.Box3().setFromObject(model).max.y;
      labelAnchors.push(
        position.clone().add(new THREE.Vector3(0, height + 0.18, 0)),
      );
    }
    const up = new THREE.Vector3(0, 1, 0);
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
          (group.x - xMid - 111) / 56,
          0,
          (group.y - yMid - 77) / 56,
        ),
        new THREE.Vector3(
          (group.x + group.width - xMid - 111) / 56,
          0,
          (group.y + group.height - yMid - 77) / 56,
        ),
      );
      const size = box.getSize(new THREE.Vector3()),
        center = box.getCenter(new THREE.Vector3());
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x, size.z),
        new THREE.MeshBasicMaterial({
          color: group.color,
          transparent: true,
          opacity: group.level === GroupLevel.provider ? 0.08 : 0.04,
          depthWrite: false,
        }),
      );
      floor.rotation.x = -Math.PI / 2;
      const layer = Object.values(GroupLevel).indexOf(group.level);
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
          opacity: 0.25,
          dashSize:
            group.level === GroupLevel.network
              ? 10000
              : group.level === GroupLevel.zone
                ? 0.04
                : 0.18,
          gapSize: group.level === GroupLevel.network ? 0 : 0.08,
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
      const path = edge.points.map(
        (p) =>
          new THREE.Vector3(
            (p.x - xMid - 111) / 56,
            0.25,
            (p.y - yMid - 77) / 56,
          ),
      );
      function dock(p: THREE.Vector3, center: THREE.Vector3) {
        p.x = center.x + THREE.MathUtils.clamp(p.x - center.x, -1.36, 1.36);
        p.z = center.z + THREE.MathUtils.clamp(p.z - center.z, -0.9, 0.9);
      }
      dock(path[0], from);
      dock(path[path.length - 1], to);
      const curve = sceneConnectionCurve(
        path[0],
        path[path.length - 1],
        path.slice(1, -1),
      );
      const color =
        edge.pattern === Pattern.idle
          ? flowColors.idle
          : edge.internet
            ? flowColors.internet
            : flowColors.scenePrivate;
      if (edge.boundary)
        routeAnchors.set(
          edge.id,
          curve.getPointAt(0.5).add(new THREE.Vector3(0, 0.7, 0)),
        );
      if (edge.pattern !== Pattern.idle) {
        scene.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, 36, 0.028, 6, false),
            new THREE.MeshBasicMaterial({ color }),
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
      for (const [, end] of activitySegments(edge.pattern)) {
        const tip = curve.getPointAt(end),
          tangent = curve.getTangentAt(end).multiplyScalar(end === 0 ? -1 : 1);
        const arrow = new THREE.ArrowHelper(
          tangent,
          tip.clone().sub(tangent.clone().multiplyScalar(0.34)),
          0.34,
          end ? flowColors.sceneForward : flowColors.sceneReturn,
          0.31,
          0.24,
        );
        arrow.cone.renderOrder = 1;
        const material = arrow.cone.material as THREE.Material;
        material.depthTest = false;
        material.depthWrite = false;
        scene.add(arrow);
      }
      const count = Math.min(8, Math.ceil(curve.getLength() / 3));
      for (const [from, to] of activitySegments(edge.pattern))
        for (let index = 0; index < count; index++) {
          const mesh = new THREE.Mesh(
            new THREE.ConeGeometry(0.1, 0.26, 10),
            new THREE.MeshBasicMaterial({
              color: from ? flowColors.sceneReturn : flowColors.sceneForward,
            }),
          );
          scene.add(mesh);
          packets.push({
            mesh,
            curve,
            phase: (index + from * 0.5) / count,
            from,
            to,
          });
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
    const occupied: { x: number; y: number }[] = [];
    function positionLabel(
      label: HTMLDivElement | null | undefined,
      point: THREE.Vector3,
    ) {
      if (!label) return;
      const p = point.clone().project(camera);
      const x = (p.x * 0.5 + 0.5) * element!.clientWidth,
        y = (-p.y * 0.5 + 0.5) * element!.clientHeight;
      if (
        p.z > 1 ||
        p.z < -1 ||
        !Number.isFinite(x + y) ||
        occupied.some(
          (other) => Math.abs(other.x - x) < 138 && Math.abs(other.y - y) < 54,
        )
      ) {
        label.style.display = "none";
        return;
      }
      occupied.push({ x, y });
      label.style.left = x + "px";
      label.style.top = y + "px";
      label.style.display = "grid";
    }
    function render() {
      if (disposed || stopped) return false;
      try {
        renderer.render(scene, camera);
        occupied.length = 0;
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
    const reducedMotion = window.matchMedia(reducedMotionQuery);
    function tick(time: number) {
      if (disposed || stopped) return;
      try {
        packets.forEach(({ mesh, curve, phase, from, to }) => {
          const t = from + (to - from) * ((time / 3800 + phase) % 1);
          mesh.position.copy(curve.getPointAt(t));
          mesh.position.y += from ? -0.08 : 0.08;
          mesh.quaternion.setFromUnitVectors(
            up,
            curve.getTangentAt(t).multiplyScalar(to - from),
          );
        });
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
      const distance =
        (span / Math.min(1, camera.aspect)) *
        (width >= 900 ? Math.max(1.16, (1.36 * 1.5) / camera.aspect) : 1.16);
      camera.position.set(distance * 0.27, distance * 0.96, distance * 1.12);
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
      if (hit && hit.object.userData.id !== Service.users)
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
            if (trace !== e.id || !boundary || !viewSettings.connectionLabels)
              return null;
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
              <strong>
                {nodeLabel(n)}
                {n.data.replicaOf && " · Replica"}
              </strong>
              <span>
                {n.data.kind === Service.users
                  ? n.data.detail?.replace("monthly active users", "users")
                  : `${money(n.data.cost ?? 0)} / mo`}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
