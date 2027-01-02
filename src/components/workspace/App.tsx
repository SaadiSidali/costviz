import { planOf, profileOf } from "../../config/catalog";
import type { Connection } from "@xyflow/react";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
} from "@xyflow/react";
import {
  Box,
  Check,
  CheckCheck,
  CircleHelp,
  GitCompareArrows,
  Layers3,
  LayoutGrid,
  Link2,
  Maximize,
  Network,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { defaultProfile, Service } from "../../config/catalog";
import { copySelection, pasteSelection, type Selection } from "../../utils/canvas/selection";
import { workspaceCommands } from "../../config/commands";
import {
  compactQuery,
  compactWidth,
  DatabaseRole,
  delayMs,
  Direction,
  Field,
  Key,
  NodeChange,
  Panel,
  panelWidth,
  periodMonths,
  ProjectLimits,
  reducedMotionQuery,
  serviceDragType,
  StorageKey,
  View,
  type Dialog,
} from "../../config/values";
import type { ViewSettings } from "../../config/view-settings";
import {
  costShade,
  defaultViewSettings,
  parseViewSettings,
  viewOptions,
} from "../../config/view-settings";
import type { Project, ServiceId, StackNode } from "../../models/model";
import {
  estimate,
  makeNode,
  parseProject,
  serviceIds,
  services,
} from "../../models/model";
import { saveAndReload, useWorkspace } from "../../store/workspace-store";
import {
  arrangeByFlow,
  avoidServiceOverlaps,
  replicaPrimary,
} from "../../utils/canvas/canvas-layout";
import type { Point } from "../../utils/canvas/panel-position";
import {
  arrangeProviders,
  providerBoundary,
} from "../../utils/canvas/provider-groups";
import { ingressLane } from "../../utils/canvas/route-appearance";
import {
  addDatabaseReplicas,
  detachMissingPrimaries,
} from "../../utils/database";
import { compact, money, number } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";
import CostPanel from "../billing/CostPanel";
import ProviderRegions from "../canvas/ProviderRegions";
import SceneErrorBoundary from "../canvas/SceneErrorBoundary";
import { ConfigureContext, nodeTypes } from "../canvas/ServiceNode";
import { layoutRoutes } from "../../utils/canvas/route-layout";
import { flowTitle, trafficFlow } from "../../utils/canvas/traffic-flow";
import TrafficEdge, { type TrafficFlowEdge } from "../canvas/TrafficEdge";
import TrafficLegend from "../canvas/TrafficLegend";
import { ServiceIcon } from "../services/ServiceIcon";
import ServiceLibrary from "../services/ServiceLibrary";
import FeatureBoundary from "../shared/FeatureBoundary";
import HelpDialog from "../shared/HelpDialog";
import Modal from "../shared/Modal";
import { ToggleField } from "../shared/SettingsField";
import CommandMenu from "./CommandMenu";
import FloatingPanel from "./FloatingPanel";
import UsagePanel from "./UsagePanel";

const Comparison = lazy(() => import("../comparison/Comparison"));
const Connections = lazy(() => import("../network/Connections"));
const PricingDialog = lazy(() => import("../billing/PricingDialog"));
const ServiceInspector = lazy(() => import("../services/ServiceInspector"));
const TemplateDialog = lazy(() => import("../templates/TemplateDialog"));
const Cloud = lazy(() => import("./Cloud"));
const Scene3D = lazy(() => import("../canvas/Scene3D"));
const edgeTypes = { traffic: TrafficEdge };

export default function App() {
  const project = useWorkspace((s) => s.project);
  const setNotice = useWorkspace((s) => s.setNotice);
  const rates = useWorkspace((s) => s.rates);
  const changeUsage = useWorkspace((s) => s.changeUsage);
  const loadProject = useWorkspace((s) => s.loadProject);
  const setProject = useWorkspace((s) => s.setProject);
  const notice = useWorkspace((s) => s.notice);
  const period = useWorkspace((s) => s.period);
  const connected = useWorkspace(s => s.connected);
  const readOnly = useWorkspace(s => s.readOnly);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [view, setView] = useState<View>(View.diagram);
  const [viewSettings, setViewSettings] = useState<ViewSettings>(() => {
    try {
      return parseViewSettings(
        JSON.parse(localStorage.getItem(StorageKey.view) ?? "null"),
      );
    } catch {
      return { ...defaultViewSettings };
    }
  });
  const [comparing, setComparing] = useState(false);
  const [panel, setPanel] = useState<Dialog | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [animateTraffic, setAnimateTraffic] = useState(
    () => !window.matchMedia(reducedMotionQuery).matches,
  );
  const [traceId, setTraceId] = useState("");
  const [hoverEdge, setHoverEdge] = useState("");
  const trace = project.edges.some((e) => e.id === traceId) ? traceId : "";
  const focus = trace || (view === View.diagram ? hoverEdge : "");
  const [compactWorkspace, setCompactWorkspace] = useState(
    () => window.innerWidth < compactWidth,
  );
  useEffect(() => {
    const compact = window.matchMedia(compactQuery);
    const update = () => {
      setCompactWorkspace(compact.matches);
      if (compact.matches) closeTool(Panel.usage);
    };
    compact.addEventListener("change", update);
    return () => compact.removeEventListener("change", update);
  }, []);
  const [tools, setTools] = useState({
    services: { open: true, reveal: 0 },
    usage: { open: !compactWorkspace, reveal: 0 },
    costs: { open: true, reveal: 0 },
  });
  const [activePanel, setActivePanel] = useState<Panel>(Panel.costs);
  const [inspectorReveal, setInspectorReveal] = useState(0);
  const [comparisonReveal, setComparisonReveal] = useState(0);
  const [commandOpen, setCommandOpen] = useState(false);
  const [pendingService, setPendingService] = useState<ServiceId | null>(null);
  const cursor = useRef<Point | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const [fitVersion, setFitVersion] = useState(0);
  function changeViewSetting(key: keyof ViewSettings, checked: boolean) {
    const next = { ...viewSettings, [key]: checked };
    setViewSettings(next);
    try {
      localStorage.setItem(StorageKey.view, JSON.stringify(next));
    } catch {
      setNotice(
        "View settings apply for this session; browser storage is unavailable.",
      );
    }
    if (key === Field.stackReplicas)
      setProject((p) => ({
        ...p,
        nodes: avoidServiceOverlaps(p.nodes, new Set(), p.nodes, checked),
      }));
  }
  const clipboard = useRef<Selection | null>(null);
  function selectionAction(action: "copy" | "paste" | "duplicate") {
    try {
      const selection = action === "paste" ? clipboard.current : copySelection(project);
      if (!selection) return setNotice("Copy a selection in this tab first.");
      if (action === "copy") {
        clipboard.current = selection;
        return setNotice("Copied " + selection.nodes.length + " services and their internal links in this tab.");
      }
      if (readOnly) return setNotice("This project is read-only.");
      if (connected && action === "paste" && !window.confirm("Paste the copied services into this shared project?")) return;
      setProject(pasteSelection(project, selection, viewSettings.stackReplicas));
      setSelected(null);
      setView(View.diagram);
      setFitVersion(v => v + 1);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not copy selection."); }
  }
  const draggingNodes = useRef(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const flow = useReactFlow<StackNode>();
  const zoomTarget = useRef<string | null>(null);
  useEffect(() => {
    if (connected) return;
    setSaved(false);
    setSaveError(false);
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(StorageKey.project, JSON.stringify(project));
        setSaved(true);
      } catch {
        setNotice(
          "Your browser could not save this draft. Export your stack to keep it.",
        );
        setSaved(false);
        setSaveError(true);
      }
    }, delayMs.saveDraft);
    return () => clearTimeout(timer);
  }, [project, connected]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), delayMs.notice);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const t = setTimeout(() => {
      const id = zoomTarget.current;
      zoomTarget.current = null;
      void flow.fitView({
        ...fitOptions(),
        ...(id ? { nodes: [{ id }], maxZoom: 1.4 } : {}),
        duration: window.matchMedia(reducedMotionQuery).matches
          ? 0
          : delayMs.fitAnimation,
      });
    }, delayMs.fit);
    return () => clearTimeout(t);
  }, [fitVersion, flow, view]);
  useEffect(() => {
    if (!canvasRef.current || view !== View.diagram) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void flow.fitView({ ...fitOptions(), duration: 0 });
      }, delayMs.resize);
    });
    observer.observe(canvasRef.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [flow, view]);
  const result = useMemo(
    () => (rates ? estimate(project, rates) : null),
    [project, rates],
  );
  const nodes = useMemo(() => {
    const items = new Map(result?.items.map((item) => [item.id, item]));
    const primaries = new Map(
      project.nodes.map((n) => [n.id, replicaPrimary(n, project.nodes)]),
    );
    const counts = new Map<string, number>();
    for (const primary of primaries.values())
      if (primary) counts.set(primary.id, (counts.get(primary.id) ?? 0) + 1);
    const pinned = new Set(project.nodes.filter(n => n.data.dragLocked).map(n => primaries.get(n.id)?.id ?? n.id));
    return project.nodes.map((n) => ({
      ...n,
      draggable: n.data.dragLocked || (viewSettings.stackReplicas && pinned.has(primaries.get(n.id)?.id ?? n.id))
        ? false : undefined,
      data: {
        ...n.data,
        cost: items.get(n.id)?.total,
        replicaOf:
          viewSettings.stackReplicas && primaries.get(n.id)
            ? nodeLabel(primaries.get(n.id)!)
            : undefined,
        replicaCount: viewSettings.stackReplicas ? counts.get(n.id) : 0,
        detail:
          n.data.kind === Service.users
            ? `${number(project.workload.users)} monthly active users`
            : planOf(n.data.kind, profileOf(n)).name,
      },
    }));
  }, [
    project.nodes,
    project.workload.users,
    result,
    viewSettings.stackReplicas,
  ]);
  const paths = useMemo(
    () => layoutRoutes(project.nodes, project.edges),
    [project.nodes, project.edges],
  );
  const edges = useMemo<TrafficFlowEdge[]>(
    () =>
      project.edges.map((e) => {
        const traffic = result?.routes.find((r) => r.id === e.id);
        const boundary = providerBoundary(project.nodes, e);
        const flow = trafficFlow(project, e, traffic, boundary.internet);
        return {
          ...e,
          type: "traffic",
          zIndex: focus === e.id ? 5 : 0,
          ariaLabel: `${flowTitle(flow)}. ${boundary.description}. ${ingressLane(traffic, Direction.forward).description} ${ingressLane(traffic, Direction.return).description}`,
          data: {
            ...e.data,
            flow,
            points: paths.get(e.id)!,
            focused: focus === e.id,
            muted: !!focus && focus !== e.id,
            traffic,
            providerBoundary: boundary,
            animateTraffic,

            showLabel: !trace && viewSettings.connectionLabels,
            onInspect: () => {
              setSelectedEdge(e.id);
              openConnections();
            },
          },
        };
      }),
    [
      project.edges,
      project.nodes,
      result,
      animateTraffic,
      focus,
      trace,
      paths,
      project,
      viewSettings.connectionLabels,
    ],
  );
  const focusedEdge = edges.find((e) => e.id === focus);
  const w = project.workload;
  function arrangeByProvider() {
    setProject((p) => ({
      ...p,
      nodes: avoidServiceOverlaps(
        arrangeProviders(p.nodes, viewSettings),
        new Set(),
        p.nodes,
        viewSettings.stackReplicas,
      ),
    }));
    setFitVersion((v) => v + 1);
    setNotice(
      "Arranged visible groups with readable service spacing. Configured placement and network charges are unchanged.",
    );
  }
  const selectedNode = project.nodes.find((n) => n.id === selected);
  function addService(kind: ServiceId, position?: { x: number; y: number }) {
    setComparing(false);
    if (project.nodes.length >= ProjectLimits.nodes) {
      setNotice(
        `This stack has reached the ${ProjectLimits.nodes}-service limit.`,
      );
      return;
    }
    const instanceId = `${kind}:${crypto.randomUUID()}`;
    const count = project.nodes.filter((n) => n.data.kind === kind).length;
    setProject((p) => ({
      ...p,
      nodes: avoidServiceOverlaps(
        [
          ...p.nodes,
          {
            ...makeNode(
              kind,
              position ?? {
                x: 290 + (p.nodes.length % 2) * 285,
                y: Math.floor(p.nodes.length / 2) * 200,
              },
              instanceId,
            ),
            data: {
              kind,
              config: makeNode(kind, { x: 0, y: 0 }).data.config,
              profile: {
                ...defaultProfile(kind),
                label: services[kind].name + (count ? ` ${count + 1}` : ""),
              },
            },
          },
        ],
        new Set([instanceId]),
        p.nodes,
        viewSettings.stackReplicas,
      ),
    }));
    setNotice(`${services[kind].name} added to your stack.`);
    if (!position) setFitVersion((v) => v + 1);
  }
  function connect(connection: Connection) {
    if (
      connection.source === connection.target ||
      connection.target === Service.users
    )
      return;
    setProject((p) => ({
      ...p,
      edges: addEdge({ ...connection, type: "smoothstep" }, p.edges),
    }));
  }
  function removeSelected() {
    setProject((p) => ({
      ...p,
      nodes: detachMissingPrimaries(p.nodes.filter((n) => n.id !== selected)),
      edges: p.edges
        .filter((e) => e.source !== selected && e.target !== selected)
        .map((e) =>
          e.data?.route && (e.data.route as { via?: string }).via === selected
            ? {
                ...e,
                data: { route: { ...(e.data.route as object), via: "" } },
              }
            : e,
        ),
    }));
    setSelected(null);
  }
  function applyLayout(next: Project) {
    loadProject(next, viewSettings.stackReplicas);
    setFitVersion((v) => v + 1);
  }
  function applyTemplate(template: Project) {
    if (connected && !window.confirm("Replace the latest shared canvas and publish this stack to all members?")) return;
    setTraceId("");
    applyLayout(template);
    setPanel(null);
    setSelected(null);
    setNotice("A fresh starting point. Make it yours.");
  }
  const multiplier = periodMonths[period];
  function fitOptions() {
    return {
      padding:
        window.innerWidth >= compactWidth && window.innerHeight > 560
          ? ({ x: "290px", top: "100px", bottom: "160px" } as const)
          : 0.25,
      maxZoom:
        window.innerWidth >= compactWidth
          ? Math.max(0.4, Math.min(1.1, (window.innerWidth - 620) / 810))
          : 0.8,
    };
  }
  function toolProps(id: keyof typeof tools) {
    return {
      id,
      ...tools[id],
      active: activePanel === id,
      onActivate: () => setActivePanel(id),
      onClose: () => closeTool(id),
    };
  }
  function showTool(id: keyof typeof tools) {
    setTools((current) => ({
      ...current,
      [id]: { open: true, reveal: current[id].reveal + 1 },
    }));
    setActivePanel(id);
  }
  function closeTool(id: keyof typeof tools) {
    setTools((current) => ({
      ...current,
      [id]: { ...current[id], open: false },
    }));
  }
  function toggleTool(id: keyof typeof tools) {
    if (tools[id].open) closeTool(id);
    else showTool(id);
  }
  function configure(kind: string) {
    setSelected(kind);
    setInspectorReveal((value) => value + 1);
    setActivePanel(Panel.config);
  }
  function openComparison() {
    setComparing(true);
    setComparisonReveal((value) => value + 1);
    setActivePanel(Panel.comparison);
  }
  function openConnections() {
    setPanel(Panel.connections);
    setActivePanel(Panel.connections);
  }
  function openCommands() {
    setPanel(null);
    setPendingService(null);
    setCommandOpen(true);
  }
  function servicePosition(point: Point) {
    const position = flow.screenToFlowPosition(point);
    return { x: position.x - 111, y: position.y - 60 };
  }
  function placeService(kind: ServiceId, point: Point) {
    addService(kind, servicePosition(point));
    setPendingService(null);
  }
  function beginPlacement(kind: ServiceId) {
    setComparing(false);
    setView(View.diagram);
    setPendingService(kind);
    setNotice("");
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && view === View.diagram &&
          !comparing && !document.querySelector("dialog[open]") &&
          !(event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]")) &&
          !window.getSelection()?.toString() && (key === "v" ? clipboard.current :
            (key === "c" || key === "d") && project.nodes.some(n => n.selected && n.id !== "users"))) {
        event.preventDefault();
        selectionAction(key === "c" ? "copy" : key === "v" ? "paste" : "duplicate");
        return;
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey &&
          ["z", "y"].includes(event.key.toLowerCase()) &&
          !(event.target instanceof HTMLElement &&
            event.target.closest("input,textarea,select,[contenteditable=true],[role=dialog]"))) {
        event.preventDefault();
        const store = useWorkspace.getState();
        if (event.shiftKey || event.key.toLowerCase() === "y") store.redo();
        else store.undo();
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === Key.commands
      ) {
        event.preventDefault();
        setPanel(null);
        setPendingService(null);
        setCommandOpen((value) => !value);
        return;
      }
      if (pendingService && event.key === Key.escape) {
        event.preventDefault();
        setPendingService(null);
      }
      if (
        pendingService &&
        event.key === Key.enter &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,select,button")
        )
      ) {
        event.preventDefault();
        placeService(
          pendingService,
          cursor.current ?? {
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
          },
        );
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [pendingService, project, view, comparing, readOnly, connected, viewSettings.stackReplicas]);
  useEffect(() => {
    if (pendingService) canvasRef.current?.focus({ preventScroll: true });
  }, [pendingService]);
  return (
    <div
      className={`canvas-workspace ${view === View.scene ? "scene-mode" : ""} ${viewSettings.details ? "" : "hide-service-details"}`}
    >
      <h1 className="sr-only">Cost Viz stack workspace</h1>
      <div
        ref={canvasRef}
        tabIndex={-1}
        role="region"
        aria-label="Stack architecture canvas"
        className={
          "architecture workspace-canvas " +
          (pendingService ? "is-placing" : "")
        }
        onPointerMove={(event) => {
          cursor.current = { x: event.clientX, y: event.clientY };
          if (ghost.current)
            ghost.current.style.transform =
              "translate3d(" +
              (event.clientX + 16) +
              "px," +
              (event.clientY + 16) +
              "px,0)";
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(event) => {
          event.preventDefault();
          const kind = event.dataTransfer.getData(serviceDragType);
          if (serviceIds.includes(kind as ServiceId)) {
            if (view === View.scene) {
              setView(View.diagram);
              addService(kind as ServiceId);
            } else
              placeService(kind as ServiceId, {
                x: event.clientX,
                y: event.clientY,
              });
          }
        }}
      >
        <ConfigureContext.Provider value={configure}>
          {view === View.diagram ? (
            <ReactFlow<StackNode>
              nodes={
                focusedEdge
                  ? nodes.map((n) =>
                      n.id === focusedEdge.source || n.id === focusedEdge.target
                        ? n
                        : { ...n, className: "flow-muted" },
                    )
                  : nodes
              }
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={(changes) => {
                const positions = changes.filter((c) => c.type === "position");
                const record = changes.some((c) => c.type !== "select" && c.type !== "dimensions" && c.type !== "position") ||
                  (positions.length > 0 && !draggingNodes.current);
                if (positions.length) draggingNodes.current = positions.some((c) => c.dragging);
                setProject((p) => {
                  const updated = applyNodeChanges(changes, p.nodes);
                  const movedIds = new Set(
                    changes
                      .filter((c) => c.type === NodeChange.position)
                      .map((c) => c.id),
                  );
                  const nextNodes = changes.some(
                    (c) =>
                      c.type === NodeChange.position ||
                      c.type === NodeChange.dimensions ||
                      c.type === NodeChange.add ||
                      c.type === NodeChange.remove,
                  )
                    ? avoidServiceOverlaps(
                        detachMissingPrimaries(updated),
                        movedIds,
                        p.nodes,
                        viewSettings.stackReplicas,
                      )
                    : updated;
                  const ids = new Set(nextNodes.map((n) => n.id));
                  return {
                    ...p,
                    nodes: detachMissingPrimaries(nextNodes),
                    edges: p.edges
                      .filter((e) => ids.has(e.source) && ids.has(e.target))
                      .map((e) =>
                        e.data?.route &&
                        !ids.has((e.data.route as { via: string }).via)
                          ? {
                              ...e,
                              data: {
                                route: { ...(e.data.route as object), via: "" },
                              },
                            }
                          : e,
                      ),
                  };
                }, record);
              }}
              onEdgesChange={(changes) =>
                setProject((p) => ({
                  ...p,
                  edges: applyEdgeChanges(changes, p.edges),
                }), changes.some((c) => c.type !== "select"))
              }
              onConnect={connect}
              onEdgeMouseEnter={(_, edge) => setHoverEdge(edge.id)}
              onEdgeMouseLeave={() => setHoverEdge("")}
              onEdgeClick={(_, edge) => {
                setSelectedEdge(edge.id);
                openConnections();
              }}
              isValidConnection={(c) =>
                c.source !== c.target && c.target !== Service.users
              }
              onNodeClick={(event, node) => {
                if (pendingService)
                  placeService(pendingService, {
                    x: event.clientX,
                    y: event.clientY,
                  });
                else if (!event.ctrlKey && !event.metaKey && node.data.kind !== Service.users) configure(node.id);
              }}
              onPaneClick={(event) => {
                setTraceId("");
                if (pendingService)
                  placeService(pendingService, {
                    x: event.clientX,
                    y: event.clientY,
                  });
              }}
              onPaneContextMenu={(event) => {
                event.preventDefault();
                cursor.current = { x: event.clientX, y: event.clientY };
                openCommands();
              }}
              snapToGrid={viewSettings.snap}
              snapGrid={[24, 24]}
              multiSelectionKeyCode={["Control", "Meta"]}
              nodesDraggable={!pendingService && !readOnly}
              nodesConnectable={!pendingService && !readOnly}
              fitView
              fitViewOptions={fitOptions()}
              minZoom={0.2}
              maxZoom={2}
              deleteKeyCode={["Backspace", "Delete"]}
              colorMode="light"
              proOptions={{ hideAttribution: true }}
            >
              <ProviderRegions nodes={nodes} visible={viewSettings} />
              <Background
                variant={BackgroundVariant.Dots}
                gap={24}
                size={1.15}
                color="#d7d8e4"
              />
              {viewSettings.minimap && <MiniMap<StackNode>
                position="bottom-center" style={{ width: 174, height: 104, marginBottom: 88 }}
                ariaLabel="Monthly cost share. Gray is free or unpriced. Blue darkens at 10% and 25%."
                nodeColor={node => costShade(node.data.cost, result?.total)}
                pannable zoomable
              />}
              <Controls
                showFitView={false}
                showInteractive={false}
                position="bottom-left"
              />
            </ReactFlow>
          ) : (
            <SceneErrorBoundary
              on2D={() => setView(View.diagram)}
              onReload={saveAndReload}
            >
              <Suspense
                fallback={
                  <div className="scene-loading">
                    <Box size={30} />
                    <span>Adding another dimension…</span>
                  </div>
                }
              >
                <Scene3D
                  on2D={() => setView(View.diagram)}
                  nodes={nodes}
                  edges={edges}
                  animateTraffic={animateTraffic}
                  trace={trace}
                  resetKey={fitVersion}
                  onSelect={configure}
                  viewSettings={viewSettings}
                />
              </Suspense>
            </SceneErrorBoundary>
          )}
        </ConfigureContext.Provider>
      </div>
      <header className="workspace-brandbar">
        <a
          href={import.meta.env.BASE_URL}
          className="workspace-brand"
          aria-label="costviz. home"
        >
          <span>
            <Layers3 size={22} />
          </span>
          <strong>costviz.</strong>
        </a>
        <i />
        <input
          readOnly={readOnly}
          aria-label="Stack name"
          maxLength={ProjectLimits.nameLength}
          value={project.name}
          onChange={(event) =>
            setProject((current) => ({ ...current, name: event.target.value }))
          }
        />
        {!connected && <span
          className={"workspace-save " + (saveError ? "save-error" : "")}
          role="status"
          title={
            saved
              ? "Saved on this device"
              : saveError
                ? "Not saved. Export your stack."
                : "Saving draft…"
          }
          aria-label={
            saved
              ? "Saved on this device"
              : saveError
                ? "Not saved. Export your stack."
                : "Saving draft…"
          }
        >
          <CheckCheck size={16} />
        </span>}
      </header>
      <div className="workspace-top-actions">
        {import.meta.env.MODE === "cloud" && <Suspense fallback={null}>
          <Cloud fit={() => { setSelected(null); setPanel(null); setFitVersion(v => v + 1); }} />
        </Suspense>}
        <button
          className="workspace-compare-button"
          aria-label="Compare stacks"
          aria-pressed={comparing}
          onClick={openComparison}
        >
          <GitCompareArrows size={17} />
          <span>Compare stacks</span>
        </button>
        <button
          className="workspace-command-button"
          onClick={openCommands}
          title="Quick command (Ctrl+K)"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Search size={17} />
          <span>Quick command</span>
          <kbd>Ctrl K</kbd>
        </button>
      </div>
      <nav className="workspace-dock" aria-label="Canvas tools">
        <button
          aria-label="Toggle services panel"
          aria-pressed={tools.services.open}
          title="Services"
          onClick={() => toggleTool(Panel.services)}
        >
          <Plus size={19} />
          <span>Services</span>
        </button>
        <button
          aria-label="Toggle usage panel"
          aria-pressed={tools.usage.open}
          title="Usage"
          onClick={() => toggleTool(Panel.usage)}
        >
          <SlidersHorizontal size={18} />
        </button>
        <button
          aria-label="Toggle costs panel"
          aria-pressed={tools.costs.open}
          title="Cost estimate"
          onClick={() => toggleTool(Panel.costs)}
        >
          <Layers3 size={18} />
        </button>
        <i />
        <button
          className={view === View.diagram ? "active" : ""}
          aria-pressed={view === View.diagram}
          onClick={() => setView(View.diagram)}
        >
          2D
        </button>
        <button
          className={view === View.scene ? "active" : ""}
          aria-pressed={view === View.scene}
          onClick={() => setView(View.scene)}
        >
          3D
        </button>
        <i />
        <button
          aria-label="Manage service connections"
          title="Connections"
          onClick={openConnections}
        >
          <Link2 size={18} />
        </button>
        <button
          aria-label="Fit architecture to view"
          title="Fit stack"
          onClick={() => setFitVersion((value) => value + 1)}
        >
          <Maximize size={18} />
        </button>
        <button
          aria-label="Arrange services by provider"
          title="Arrange by provider"
          onClick={arrangeByProvider}
        >
          <LayoutGrid size={18} />
        </button>
        <button
          aria-label="View settings"
          title="View settings"
          onClick={() => setPanel(Panel.view)}
        >
          <Settings2 size={18} />
        </button>
      </nav>
      <TrafficLegend
        active={animateTraffic}
        onToggle={() => setAnimateTraffic((active) => !active)}
        edges={edges}
        trace={trace}
        onTrace={setTraceId}
      />
      <div className="workspace-footer">
        <span>
          <span className="local-dot" />
          Local draft · Your ideas stay on this device
        </span>
        <button
          onClick={() => setPanel(Panel.help)}
          aria-label="Canvas tips and keyboard shortcuts"
        >
          <CircleHelp size={16} />
        </button>
      </div>
      <FloatingPanel
        key={`services-${compactWorkspace}`}
        {...toolProps(Panel.services)}
        title="Services"
        icon={<Network size={16} />}
        width={panelWidth.services}
        initialPosition={{ x: 20, y: 94 }}
        defaultCollapsed={compactWorkspace}
        badge={serviceIds.length}
      >
        <ServiceLibrary
          beginPlacement={beginPlacement}
          onTemplates={() => setPanel(Panel.templates)}
        />
      </FloatingPanel>
      <FloatingPanel
        key={`usage-${compactWorkspace}`}
        {...toolProps(Panel.usage)}
        title="Usage & traffic"
        icon={<SlidersHorizontal size={16} />}
        width={panelWidth.usage}
        initialPosition={{
          x: compactWorkspace
            ? 12
            : Math.max(280, (window.innerWidth - panelWidth.usage) / 2),
          y: window.innerHeight - 140,
        }}
        defaultCollapsed
        badge={compact(w.users) + " users"}
      >
        <UsagePanel result={result} />
      </FloatingPanel>
      <FloatingPanel
        key={`costs-${compactWorkspace}`}
        {...toolProps(Panel.costs)}
        title="Cost estimate"
        icon={<Layers3 size={16} />}
        width={panelWidth.costs}
        initialPosition={{
          x: window.innerWidth - panelWidth.costs - 20,
          y: compactWorkspace ? 148 : 94,
        }}
        defaultCollapsed={compactWorkspace}
        badge={result ? money(result.total * multiplier) : "…"}
      >
        <CostPanel
          result={result}
          configure={configure}
          onPricing={() => setPanel(Panel.pricing)}
        />
      </FloatingPanel>
      <FloatingPanel
        id={Panel.comparison}
        title="Compare stacks"
        icon={<GitCompareArrows size={16} />}
        width={panelWidth.comparison}
        initialPosition={{
          x: Math.max(12, (window.innerWidth - panelWidth.comparison) / 2),
          y: 94,
        }}
        open={comparing}
        reveal={comparisonReveal}
        active={activePanel === Panel.comparison}
        onActivate={() => setActivePanel(Panel.comparison)}
        onClose={() => setComparing(false)}
      >
        {comparisonReveal > 0 && (
          <FeatureBoundary>
            <Comparison
              current={project}
              rates={rates}
              open={comparing}
              resetKey={comparisonReveal}
              onBuild={() => setComparing(false)}
              onConnections={openConnections}
              onApply={(alternative) => {
                const next = parseProject(alternative);
                applyLayout(next);
                setSelected(null);
                setSelectedEdge(null);
                setComparing(false);
              }}
              onAdjustUsage={() => showTool(Panel.usage)}
            />
          </FeatureBoundary>
        )}
      </FloatingPanel>
      {selectedNode && selected && selected !== Service.users && (
        <FloatingPanel
          id={Panel.config}
          title={nodeLabel(selectedNode)}
          icon={<ServiceIcon kind={selectedNode.data.kind} small />}
          width={panelWidth.config}
          initialPosition={{ x: Math.max(12, window.innerWidth - 700), y: 128 }}
          reveal={inspectorReveal}
          active={activePanel === Panel.config}
          onActivate={() => setActivePanel(Panel.config)}
          onClose={() => setSelected(null)}
        >
          <FeatureBoundary>
            <ServiceInspector
              key={selectedNode.id}
              node={selectedNode}
              nodes={project.nodes}
              edges={project.edges}
              workload={w}
              onWorkloadChange={changeUsage}
              rates={rates}
              cost={result?.items.find((i) => i.id === selected)}
              onAddReplica={(role, count) => {
                try {
                  const next = addDatabaseReplicas(
                    project,
                    selectedNode.id,
                    role,
                    count,
                    Array.from(
                      { length: count },
                      () => `db-${crypto.randomUUID()}`,
                    ),
                  );
                  applyLayout(next);
                  setNotice(
                    `${count} ${role === DatabaseRole.standby ? "standby" : "read replica(s)"} added. Set replication GB in Connections.`,
                  );
                } catch (error) {
                  setNotice(
                    error instanceof Error
                      ? error.message
                      : "Could not add replicas.",
                  );
                }
              }}
              onChange={(node) =>
                setProject((p) => ({
                  ...p,
                  nodes: p.nodes.map((n) => (n.id === node.id ? node : n)),
                }))
              }
            />
          </FeatureBoundary>
          <div className="modal-actions">
            <button className="button danger" onClick={removeSelected}>
              <Trash2 size={15} />
              Remove service
            </button>
            <button
              className="button primary"
              onClick={() => setSelected(null)}
            >
              Done
              <Check size={15} />
            </button>
          </div>
        </FloatingPanel>
      )}
      {pendingService && (
        <>
          <div
            className="placement-preview"
            ref={(element) => {
              ghost.current = element;
              if (element) {
                const point = cursor.current ?? {
                  x: window.innerWidth / 2,
                  y: window.innerHeight / 2,
                };
                element.style.transform =
                  "translate3d(" +
                  (point.x + 16) +
                  "px," +
                  (point.y + 16) +
                  "px,0)";
              }
            }}
          >
            <ServiceIcon kind={pendingService} small />
            <span>
              {services[pendingService].name}
              <small>Click to place</small>
            </span>
          </div>
          <div className="placement-instructions" role="status">
            Click canvas to place{" "}
            <strong>{services[pendingService].name}</strong>
            <span>Enter to place · Esc to cancel</span>
            <button
              onClick={() => setPendingService(null)}
              aria-label="Cancel placing service"
            >
              <X size={15} />
            </button>
          </div>
        </>
      )}
      {commandOpen && (
        <CommandMenu
          commands={workspaceCommands({
            view,
            setView,
            setPanel,
            beginPlacement,
            showTool,
            openComparison,
            openConnections,
            selectionAction,
            stackReplicas: viewSettings.stackReplicas,
            arrangeByProvider,
            arrangeByFlow: () => applyLayout({ ...project, nodes: arrangeByFlow(project) }),
            locate: id => {
              setComparing(false);
              setSelected(null);
              setView(View.diagram);
              zoomTarget.current = id;
              setFitVersion(v => v + 1);
            },
            fit: () => setFitVersion((v) => v + 1),
          })}
          onClose={() => setCommandOpen(false)}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{notice}</span>
          <button
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {panel === Panel.view && (
        <Modal
          title="View settings"
          eyebrow="DIAGRAM VISIBILITY"
          onClose={() => setPanel(null)}
        >
          <p className="modal-description">
            Show only the detail you need. These switches affect both canvas
            views and stay saved in this browser.
          </p>
          <div className="view-settings-controls">
            {viewOptions.map(([key, label]) => (
              <ToggleField
                key={key}
                label={label}
                checked={viewSettings[key]}
                onChange={(checked) => changeViewSetting(key, checked)}
              />
            ))}
          </div>
          <p className="settings-hint">
            Services dodge other services vertically when moved or added.
            Replica stacks move together and retain separate costs and settings.
            Hiding boundaries does not change deployment locations or network
            charges.
          </p>
          <button
            className="button secondary"
            onClick={() => {
              arrangeByProvider();
              setPanel(null);
            }}
          >
            Arrange visible groups
          </button>
        </Modal>
      )}
      {panel === Panel.templates && (
        <FeatureBoundary onClose={() => setPanel(null)}>
          <TemplateDialog
            onClose={() => setPanel(null)}
            onApply={applyTemplate}
          />
        </FeatureBoundary>
      )}
      {panel === Panel.pricing && (
        <FeatureBoundary onClose={() => setPanel(null)}>
          <PricingDialog result={result} onClose={() => setPanel(null)} />
        </FeatureBoundary>
      )}
      {panel === Panel.help && <HelpDialog onClose={() => setPanel(null)} />}
      {panel === Panel.connections && (
        <FloatingPanel
          id={Panel.connections}
          title="Service connections"
          icon={<Link2 size={16} />}
          width={panelWidth.connections}
          initialPosition={{
            x: Math.max(12, (window.innerWidth - panelWidth.connections) / 2),
            y: 142,
          }}
          active={activePanel === Panel.connections}
          onActivate={() => setActivePanel(Panel.connections)}
          onClose={() => setPanel(null)}
        >
          <FeatureBoundary>
            <Connections
              project={project}
              result={result}
              focusId={selectedEdge}
              onChange={setProject}
              onNotice={setNotice}
            />
          </FeatureBoundary>
        </FloatingPanel>
      )}
    </div>
  );
}
