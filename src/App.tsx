import type { Connection } from "@xyflow/react";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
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
import type { WorkspaceCommand } from "./CommandMenu";
import CommandMenu from "./CommandMenu";
import CostPanel from "./CostPanel";
import FeatureBoundary from "./FeatureBoundary";
import FloatingPanel from "./FloatingPanel";
import HelpDialog from "./HelpDialog";
import Modal from "./Modal";
import ProviderRegions from "./ProviderRegions";
import SceneErrorBoundary from "./SceneErrorBoundary";
import { ServiceIcon } from "./ServiceIcon";
import ServiceLibrary from "./ServiceLibrary";
import { ConfigureContext, nodeTypes } from "./ServiceNode";
import { ToggleField } from "./SettingsField";
import TrafficEdge from "./TrafficEdge";
import TrafficLegend from "./TrafficLegend";
import UsagePanel from "./UsagePanel";
import { nodeLabel } from "./billing";
import { avoidServiceOverlaps, replicaPrimary } from "./canvas-layout";
import { defaultProfile, managementLabels } from "./catalog";
import { addDatabaseReplicas, detachMissingPrimaries } from "./database";
import type { Project, ServiceId, StackNode } from "./model";
import {
  compact,
  estimate,
  makeNode,
  money,
  number,
  parseProject,
  serviceIds,
  services,
} from "./model";
import type { Point } from "./panel-position";
import { arrangeProviders, providerBoundary } from "./provider-groups";
import type { BidirectionalPattern } from "./route-appearance";
import { ingressLane } from "./route-appearance";
import type { ViewSettings } from "./view-settings";
import {
  defaultViewSettings,
  parseViewSettings,
  viewSettingsKey,
} from "./view-settings";
import { saveAndReload, STORAGE_KEY, useWorkspace } from "./workspace-store";

const Comparison = lazy(() => import("./Comparison"));
const Connections = lazy(() => import("./Connections"));
const PricingDialog = lazy(() => import("./PricingDialog"));
const ServiceInspector = lazy(() => import("./ServiceInspector"));
const TemplateDialog = lazy(() => import("./TemplateDialog"));
const Scene3D = lazy(() => import("./Scene3D"));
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
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [viewSettings, setViewSettings] = useState<ViewSettings>(() => {
    try {
      return parseViewSettings(
        JSON.parse(localStorage.getItem(viewSettingsKey) ?? "null"),
      );
    } catch {
      return { ...defaultViewSettings };
    }
  });
  const [comparing, setComparing] = useState(false);
  const [panel, setPanel] = useState<
    "templates" | "pricing" | "help" | "connections" | "view" | null
  >(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [animateTraffic, setAnimateTraffic] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [twoWayPattern, setTwoWayPattern] =
    useState<BidirectionalPattern>("meet");
  const [compactWorkspace, setCompactWorkspace] = useState(
    () => window.innerWidth < 900,
  );
  useEffect(() => {
    const compact = window.matchMedia("(max-width: 899px)");
    const update = () => {
      setCompactWorkspace(compact.matches);
      if (compact.matches) closeTool("usage");
    };
    compact.addEventListener("change", update);
    return () => compact.removeEventListener("change", update);
  }, []);
  const [tools, setTools] = useState({
    services: { open: true, reveal: 0 },
    usage: { open: !compactWorkspace, reveal: 0 },
    costs: { open: true, reveal: 0 },
  });
  const [activePanel, setActivePanel] = useState("costs");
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
      localStorage.setItem(viewSettingsKey, JSON.stringify(next));
    } catch {
      setNotice(
        "View settings apply for this session; browser storage is unavailable.",
      );
    }
    if (key === "stackReplicas")
      setProject((p) => ({
        ...p,
        nodes: avoidServiceOverlaps(p.nodes, new Set(), p.nodes, checked),
      }));
  }
  const canvasRef = useRef<HTMLDivElement>(null);
  const flow = useReactFlow<StackNode>();
  useEffect(() => {
    setSaved(false);
    setSaveError(false);
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
        setSaved(true);
      } catch {
        setNotice(
          "Your browser could not save this draft. Export your stack to keep it.",
        );
        setSaved(false);
        setSaveError(true);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [project]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const t = setTimeout(() => {
      void flow.fitView({
        ...fitOptions(),
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 0
          : 250,
      });
    }, 120);
    return () => clearTimeout(t);
  }, [fitVersion, flow, view]);
  useEffect(() => {
    if (!canvasRef.current || view !== "2d") return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void flow.fitView({ ...fitOptions(), duration: 0 });
      }, 100);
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
    return project.nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        cost: items.get(n.id)?.total,
        replicaOf:
          viewSettings.stackReplicas && primaries.get(n.id)
            ? nodeLabel(primaries.get(n.id)!)
            : undefined,
        replicaCount: viewSettings.stackReplicas ? counts.get(n.id) : 0,
        detail:
          n.data.kind === "users"
            ? `${number(project.workload.users)} people, endless possibilities`
            : (items.get(n.id)?.detail ?? "Loading pricing…"),
      },
    }));
  }, [
    project.nodes,
    project.workload.users,
    result,
    viewSettings.stackReplicas,
  ]);
  const edges = useMemo(
    () =>
      project.edges.map((e) => {
        const traffic = result?.routes.find((r) => r.id === e.id);
        const boundary = providerBoundary(project.nodes, e);
        const source = nodeLabel(project.nodes.find((n) => n.id === e.source)!);
        const target = nodeLabel(project.nodes.find((n) => n.id === e.target)!);
        return {
          ...e,
          type: "traffic",
          ariaLabel: `${boundary.description} ${source} to ${target}. ${ingressLane(traffic, "forward").description} ${ingressLane(traffic, "return").description}`,
          data: {
            ...e.data,
            connectionName: `${source} → ${target}`,
            traffic,
            providerBoundary: boundary,
            animateTraffic,
            twoWayPattern,
            showLabel: viewSettings.connectionLabels,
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
      twoWayPattern,
      viewSettings.connectionLabels,
    ],
  );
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
    if (project.nodes.length >= 256) {
      setNotice("This stack has reached the 256-service limit.");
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
      connection.target === "users"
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
    applyLayout(template);
    setPanel(null);
    setSelected(null);
    setNotice("A fresh starting point. Make it yours.");
  }
  const multiplier = period === "yearly" ? 12 : 1;
  function fitOptions() {
    return {
      padding: 0.25,
      maxZoom:
        window.innerWidth >= 900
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
    setActivePanel("config");
  }
  function openComparison() {
    setComparing(true);
    setComparisonReveal((value) => value + 1);
    setActivePanel("comparison");
  }
  function openConnections() {
    setPanel("connections");
    setActivePanel("connections");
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
    setView("2d");
    setPendingService(kind);
    setNotice("");
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPanel(null);
        setPendingService(null);
        setCommandOpen((value) => !value);
        return;
      }
      if (pendingService && event.key === "Escape") {
        event.preventDefault();
        setPendingService(null);
      }
      if (
        pendingService &&
        event.key === "Enter" &&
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
  }, [pendingService, project]);
  useEffect(() => {
    if (pendingService) canvasRef.current?.focus({ preventScroll: true });
  }, [pendingService]);
  const commands: WorkspaceCommand[] = [
    {
      id: "view-settings",
      label: "View settings",
      description:
        "Show or hide provider boxes, regions, networks, zones and labels",
      keywords: "configuration visibility clutter boundaries replicas",
      icon: <Settings2 size={19} />,
      run: () => setPanel("view"),
    },
    {
      id: "arrange-providers",
      label: "Arrange by provider",
      description:
        "Separate providers, regions, VPCs and zones to see network boundaries",
      icon: <LayoutGrid size={19} />,
      keywords: "AWS Google Azure group layout network boundary",
      run: arrangeByProvider,
    },
    ...serviceIds.map((kind) => ({
      id: "service-" + kind,
      label: "Add " + services[kind].name,
      description:
        services[kind].provider +
        " · " +
        services[kind].category +
        " · " +
        managementLabels[services[kind].management] +
        " · click canvas to place",
      icon: <ServiceIcon kind={kind} small />,
      keywords:
        kind +
        " " +
        services[kind].category +
        " " +
        services[kind].provider +
        " " +
        managementLabels[services[kind].management],
      run: () => beginPlacement(kind),
    })),
    {
      id: "services",
      label: "Open service library",
      description: "Browse and drag services into your stack",
      icon: <Plus size={19} />,
      run: () => showTool("services"),
    },
    {
      id: "usage",
      label: "Adjust shared usage",
      description: "Users, downloads, storage, requests and caching",
      icon: <SlidersHorizontal size={19} />,
      run: () => showTool("usage"),
    },
    {
      id: "costs",
      label: "Show cost estimate",
      description: "Live breakdown, expected range and exports",
      icon: <Layers3 size={19} />,
      run: () => showTool("costs"),
    },
    {
      id: "compare",
      label: "Compare stacks",
      description: "Compare alternatives with the same usage",
      icon: <GitCompareArrows size={19} />,
      run: openComparison,
    },
    {
      id: "connections",
      label: "Manage connections",
      description: "Connect services without dragging",
      icon: <Link2 size={19} />,
      run: openConnections,
    },
    {
      id: "templates",
      label: "Use a starter template",
      description:
        "16 system design problems · VPS, hybrid and managed clouds; general starters",
      icon: <LayoutGrid size={19} />,
      run: () => setPanel("templates"),
    },
    {
      id: "fit",
      label: "Fit stack to view",
      description: "Bring your whole architecture into focus",
      icon: <Maximize size={19} />,
      run: () => setFitVersion((value) => value + 1),
    },
    {
      id: "dimension",
      label: view === "2d" ? "Switch to 3D" : "Switch to 2D",
      description: "Explore another dimension of your architecture",
      icon: <Box size={19} />,
      keywords: "2d 3d",
      run: () => setView(view === "2d" ? "3d" : "2d"),
    },
    {
      id: "pricing",
      label: "Pricing and assumptions",
      description: "Rate sources and what the model includes",
      icon: <CircleHelp size={19} />,
      run: () => setPanel("pricing"),
    },
  ];

  return (
    <div
      className={`canvas-workspace ${viewSettings.details ? "" : "hide-service-details"}`}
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
          const kind = event.dataTransfer.getData("application/costviz");
          if (serviceIds.includes(kind as ServiceId)) {
            if (view === "3d") {
              setView("2d");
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
          {view === "2d" ? (
            <ReactFlow<StackNode>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={(changes) =>
                setProject((p) => {
                  const updated = applyNodeChanges(changes, p.nodes);
                  const movedIds = new Set(
                    changes
                      .filter((c) => c.type === "position")
                      .map((c) => c.id),
                  );
                  const nextNodes = changes.some(
                    (c) =>
                      c.type === "position" ||
                      c.type === "dimensions" ||
                      c.type === "add" ||
                      c.type === "remove",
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
                })
              }
              onEdgesChange={(changes) =>
                setProject((p) => ({
                  ...p,
                  edges: applyEdgeChanges(changes, p.edges),
                }))
              }
              onConnect={connect}
              onEdgeClick={(_, edge) => {
                setSelectedEdge(edge.id);
                openConnections();
              }}
              isValidConnection={(c) =>
                c.source !== c.target && c.target !== "users"
              }
              onNodeClick={(event, node) => {
                if (pendingService)
                  placeService(pendingService, {
                    x: event.clientX,
                    y: event.clientY,
                  });
                else if (node.data.kind !== "users") configure(node.id);
              }}
              onPaneClick={(event) => {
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
              nodesDraggable={!pendingService}
              nodesConnectable={!pendingService}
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
              <Controls
                showFitView={false}
                showInteractive={false}
                position="bottom-left"
              />
            </ReactFlow>
          ) : (
            <SceneErrorBoundary
              on2D={() => setView("2d")}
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
                  on2D={() => setView("2d")}
                  nodes={nodes}
                  edges={edges}
                  animateTraffic={animateTraffic}
                  twoWayPattern={twoWayPattern}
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
          aria-label="Stack name"
          maxLength={80}
          value={project.name}
          onChange={(event) =>
            setProject((current) => ({ ...current, name: event.target.value }))
          }
        />
        <span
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
        </span>
      </header>
      <div className="workspace-top-actions">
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
          onClick={() => toggleTool("services")}
        >
          <Plus size={19} />
          <span>Services</span>
        </button>
        <button
          aria-label="Toggle usage panel"
          aria-pressed={tools.usage.open}
          title="Usage"
          onClick={() => toggleTool("usage")}
        >
          <SlidersHorizontal size={18} />
        </button>
        <button
          aria-label="Toggle costs panel"
          aria-pressed={tools.costs.open}
          title="Cost estimate"
          onClick={() => toggleTool("costs")}
        >
          <Layers3 size={18} />
        </button>
        <i />
        <button
          className={view === "2d" ? "active" : ""}
          aria-pressed={view === "2d"}
          onClick={() => setView("2d")}
        >
          2D
        </button>
        <button
          className={view === "3d" ? "active" : ""}
          aria-pressed={view === "3d"}
          onClick={() => setView("3d")}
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
          onClick={() => setPanel("view")}
        >
          <Settings2 size={18} />
        </button>
      </nav>
      <TrafficLegend
        active={animateTraffic}
        onToggle={() => setAnimateTraffic((active) => !active)}
        pattern={twoWayPattern}
        onPatternChange={setTwoWayPattern}
      />
      <div className="workspace-footer">
        <span>
          <span className="local-dot" />
          Local draft · Your ideas stay on this device
        </span>
        <button
          onClick={() => setPanel("help")}
          aria-label="Canvas tips and keyboard shortcuts"
        >
          <CircleHelp size={16} />
        </button>
      </div>
      <FloatingPanel
        key={`services-${compactWorkspace}`}
        {...toolProps("services")}
        title="Services"
        icon={<Network size={16} />}
        width={238}
        initialPosition={{ x: 20, y: 94 }}
        defaultCollapsed={compactWorkspace}
        badge={serviceIds.length}
      >
        <ServiceLibrary
          beginPlacement={beginPlacement}
          onTemplates={() => setPanel("templates")}
        />
      </FloatingPanel>
      <FloatingPanel
        key={`usage-${compactWorkspace}`}
        {...toolProps("usage")}
        title="Usage & traffic"
        icon={<SlidersHorizontal size={16} />}
        width={430}
        initialPosition={{
          x: compactWorkspace ? 12 : Math.max(280, window.innerWidth / 2 - 215),
          y: window.innerHeight - 140,
        }}
        defaultCollapsed
        badge={compact(w.users) + " users"}
      >
        <UsagePanel result={result} />
      </FloatingPanel>
      <FloatingPanel
        key={`costs-${compactWorkspace}`}
        {...toolProps("costs")}
        title="Cost estimate"
        icon={<Layers3 size={16} />}
        width={286}
        initialPosition={{
          x: window.innerWidth - 306,
          y: compactWorkspace ? 148 : 94,
        }}
        defaultCollapsed={compactWorkspace}
        badge={result ? money(result.total * multiplier) : "…"}
      >
        <CostPanel
          result={result}
          configure={configure}
          onPricing={() => setPanel("pricing")}
        />
      </FloatingPanel>
      <FloatingPanel
        id="comparison"
        title="Compare stacks"
        icon={<GitCompareArrows size={16} />}
        width={960}
        initialPosition={{
          x: Math.max(12, (window.innerWidth - 960) / 2),
          y: 94,
        }}
        open={comparing}
        reveal={comparisonReveal}
        active={activePanel === "comparison"}
        onActivate={() => setActivePanel("comparison")}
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
              onAdjustUsage={() => showTool("usage")}
            />
          </FeatureBoundary>
        )}
      </FloatingPanel>
      {selectedNode && selected && selected !== "users" && (
        <FloatingPanel
          id="config"
          title={nodeLabel(selectedNode)}
          icon={<ServiceIcon kind={selectedNode.data.kind} small />}
          width={370}
          initialPosition={{ x: Math.max(12, window.innerWidth - 700), y: 128 }}
          reveal={inspectorReveal}
          active={activePanel === "config"}
          onActivate={() => setActivePanel("config")}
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
                    `${count} ${role === "standby" ? "standby" : "read replica(s)"} added. Set replication GB in Connections.`,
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
          commands={commands}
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
      {panel === "view" && (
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
            {(
              [
                ["provider", "Provider boundaries"],
                ["region", "Region boundaries"],
                ["network", "VPC / network boundaries"],
                ["zone", "Availability-zone boundaries"],
                ["details", "Service plan and management details"],
                ["connectionLabels", "Connection labels"],
                ["stackReplicas", "Stack database replicas with their primary"],
              ] as const
            ).map(([key, label]) => (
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
      {panel === "templates" && (
        <FeatureBoundary onClose={() => setPanel(null)}>
          <TemplateDialog
            onClose={() => setPanel(null)}
            onApply={applyTemplate}
          />
        </FeatureBoundary>
      )}
      {panel === "pricing" && (
        <FeatureBoundary onClose={() => setPanel(null)}>
          <PricingDialog result={result} onClose={() => setPanel(null)} />
        </FeatureBoundary>
      )}
      {panel === "help" && <HelpDialog onClose={() => setPanel(null)} />}
      {panel === "connections" && (
        <FloatingPanel
          id="connections"
          title="Service connections"
          icon={<Link2 size={16} />}
          width={470}
          initialPosition={{
            x: Math.max(12, (window.innerWidth - 470) / 2),
            y: 142,
          }}
          active={activePanel === "connections"}
          onActivate={() => setActivePanel("connections")}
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
