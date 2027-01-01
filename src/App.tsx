import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  useConnection,
  useNodeConnections,
} from "@xyflow/react";
import type { Connection, NodeProps } from "@xyflow/react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  Download,
  ExternalLink,
  Globe2,
  GitCompareArrows,
  GripVertical,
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
import {
  compact,
  dataSize,
  defaultWorkload,
  estimate,
  estimateRange,
  limits,
  makeNode,
  makeProject,
  money,
  number,
  parseProject,
  parseRates,
  serviceIds,
  services,
} from "./model";
import ServiceInspector from "./ServiceInspector";
import Connections from "./Connections";
import {
  defaultProfile,
  managementLabels,
  managementGuidance,
} from "./catalog";
import type { Management } from "./catalog";
import RichSelect from "./RichSelect";
import { ToggleField } from "./SettingsField";
import LLMUsage from "./LLMUsage";
import { aiBreakdown } from "./llm";
import { addDatabaseReplicas, detachMissingPrimaries } from "./database";
import DatabaseBadge from "./DatabaseBadge";
import SceneErrorBoundary from "./SceneErrorBoundary";
import ProviderRegions from "./ProviderRegions";
import { arrangeProviders, providerBoundary } from "./provider-groups";
import { providerChoices } from "./service-choices";
import ManagementBadge from "./ManagementBadge";
import TrafficEdge from "./TrafficEdge";
import TrafficLegend from "./TrafficLegend";
import { ingressLane } from "./route-appearance";
import type { BidirectionalPattern } from "./route-appearance";
import { nodeLabel } from "./billing";
import { ServiceIcon } from "./ServiceIcon";
import Comparison from "./Comparison";
import ProblemTemplates from "./ProblemTemplates";
import FloatingPanel from "./FloatingPanel";
import CommandMenu from "./CommandMenu";
import type { WorkspaceCommand } from "./CommandMenu";
import type { Point } from "./panel-position";
import type { Project, Rates, ServiceId, StackNode, Workload } from "./model";
import { avoidServiceOverlaps, replicaPrimary } from "./canvas-layout";
import { defaultViewSettings, parseViewSettings, viewSettingsKey } from "./view-settings";
import type { ViewSettings } from "./view-settings";

const Scene3D = lazy(() => import("./Scene3D"));
const ConfigureContext = createContext<(id: string) => void>(() => {});
const STORAGE_KEY = "costviz:project:v1";
const serviceSubtitle = (id: ServiceId) =>
  id === "eks"
    ? "Managed cluster · EKS"
    : id === "r2"
      ? "Zero egress storage"
      : id === "postgres"
        ? "Relational database"
        : id === "cloudfront"
          ? "Content delivery network"
          : services[id].provider;
function restore(): { project: Project; notice: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { project: makeProject(), notice: "" };
    try {
      return { project: parseProject(JSON.parse(raw)), notice: "" };
    } catch {
      localStorage.setItem("costviz:recovery", raw);
      return {
        project: makeProject(),
        notice:
          "The saved draft could not be restored. A backup is kept in this browser.",
      };
    }
  } catch {
    return {
      project: makeProject(),
      notice: "Browser storage is unavailable. Export your stack to keep it.",
    };
  }
}
function ServiceNode({ id, data, selected }: NodeProps<StackNode>) {
  const configure = useContext(ConfigureContext);
  const incoming = useNodeConnections({ id, handleType: "target" });
  const outgoing = useNodeConnections({ id, handleType: "source" });
  const connecting = useConnection((connection) => connection.inProgress);
  const s = services[data.kind];
  const label = data.profile?.label || s.name;
  const replicaPrefix = data.replicaOf ? `${data.replicaOf} · ` : "";
  const displayLabel = replicaPrefix && label.startsWith(replicaPrefix) ? label.slice(replicaPrefix.length) : label;
  return (
    <div
      className={`stack-node ${selected ? "selected" : ""} ${data.kind === "users" ? "audience-node" : ""} ${data.replicaOf ? "replica-stack-member" : ""}`}
    >
      {data.kind !== "users" && (
        <Handle type="target" position={Position.Left} className={incoming.length || connecting ? "" : "unused-handle"} />
      )}
      <div className="node-heading">
        <ServiceIcon kind={data.kind} />
        <div>
          <span className="node-provider">
            {data.kind === "users"
              ? "Audience"
              : data.profile?.provider || s.provider}
          </span>
          <strong title={label}>{displayLabel}</strong>
        </div>
        {data.kind !== "users" && (
          <button
            className="node-settings nodrag"
            title={`Configure ${data.profile?.label || s.name}`}
            aria-label={`Configure ${data.profile?.label || s.name}`}
            onClick={(event) => {
              event.stopPropagation();
              configure(id);
            }}
          >
            <Settings2 size={15} />
          </button>
        )}
      </div>
      {data.replicaOf && <div className="replica-parent">Replica of {data.replicaOf}</div>}
      {!!data.replicaCount && <div className="replica-parent">{data.replicaCount} linked {data.replicaCount === 1 ? "replica" : "replicas"} below</div>}
      <div className="node-detail">{data.detail}</div>
      <ManagementBadge kind={data.kind} />
      <DatabaseBadge node={{ data }} />
      <div className="node-footer">
        <span>
          <i style={{ background: s.color }} />
          {s.category}
        </span>
        {data.kind === "users" ? (
          <span className="node-static">Monthly active</span>
        ) : (
          <strong>
            {money(data.cost ?? 0)}
            <small> / mo</small>
          </strong>
        )}
      </div>
      <Handle type="source" position={Position.Right} className={outgoing.length || connecting ? "" : "unused-handle"} />
    </div>
  );
}
const nodeTypes = { service: ServiceNode };
const edgeTypes = { traffic: TrafficEdge };
function Modal({
  title,
  eyebrow,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""}`}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="modal-title"
    >
      <header className="modal-header">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2 id="modal-title">{title}</h2>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function Slider({
  label,
  value,
  field,
  suffix,
  hint,
  onChange,
  format = number,
}: {
  label: string;
  value: number;
  field: keyof typeof limits;
  suffix?: string;
  hint?: string;
  onChange: (value: number) => void;
  format?: (v: number) => string;
}) {
  const [min, max, step] = limits[field];
  return (
    <div className="slider-field">
      <div className="slider-label">
        <label htmlFor={`usage-${field}`}>{label}</label>
        <span>
          {format(value)}
          {suffix && <small> {suffix}</small>}
        </span>
      </div>
      <input
        id={`usage-${field}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={
          {
            "--fill": `${((value - min) / (max - min)) * 100}%`,
          } as CSSProperties
        }
      />
      <div className="range-labels">
        <span>{format(min)}</span>
        <span>{hint ?? format(max)}</span>
      </div>
    </div>
  );
}
function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [initial] = useState(restore);
  const [project, setProject] = useState<Project>(initial.project);
  const [notice, setNotice] = useState(initial.notice);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All services");
  const [managementFilter, setManagementFilter] = useState<Management | "all">(
    "all",
  );
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [viewSettings, setViewSettings] = useState<ViewSettings>(() => {
    try { return parseViewSettings(JSON.parse(localStorage.getItem(viewSettingsKey) ?? "null")); }
    catch { return { ...defaultViewSettings }; }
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
  const [advanced, setAdvanced] = useState(false);
  const [compactWorkspace, setCompactWorkspace] = useState(() => window.innerWidth < 900);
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
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [pendingTemplate, setPendingTemplate] = useState<Project | null>(null);
  const [fitVersion, setFitVersion] = useState(0);
  function changeViewSetting(key: keyof ViewSettings, checked: boolean) {
    const next = { ...viewSettings, [key]: checked };
    setViewSettings(next);
    try { localStorage.setItem(viewSettingsKey, JSON.stringify(next)); }
    catch { setNotice("View settings apply for this session; browser storage is unavailable."); }
    if (key === "stackReplicas")
      setProject((p) => ({ ...p, nodes: avoidServiceOverlaps(p.nodes, new Set(), p.nodes, checked) }));
  }
  const canvasRef = useRef<HTMLDivElement>(null);
  const flow = useReactFlow<StackNode>();
  const pricing = useQuery<Rates>({
    queryKey: ["pricing", "2026-12-30-regional-v2"],
    queryFn: async ({ signal }) => {
      const response = await fetch(`${import.meta.env.BASE_URL}pricing.json`, {
        signal,
      });
      if (!response.ok)
        throw new Error(
          "Pricing could not be loaded. Check your connection and retry.",
        );
      return parseRates(await response.json());
    },
  });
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
    () => (pricing.data ? estimate(project, pricing.data) : null),
    [project, pricing.data],
  );
  const range = useMemo(
    () => (pricing.data ? estimateRange(project, pricing.data) : null),
    [project, pricing.data],
  );
  const nodes = useMemo(
    () => {
      const primaries = new Map(project.nodes.map((n) => [n.id, replicaPrimary(n, project.nodes)]));
      const counts = new Map<string, number>();
      for (const primary of primaries.values())
        if (primary) counts.set(primary.id, (counts.get(primary.id) ?? 0) + 1);
      return project.nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          cost: result?.items.find((i) => i.id === n.id)?.total,
          replicaOf: viewSettings.stackReplicas && primaries.get(n.id) ? nodeLabel(primaries.get(n.id)!) : undefined,
          replicaCount: viewSettings.stackReplicas ? counts.get(n.id) : 0,
          detail:
            n.data.kind === "users"
              ? `${number(project.workload.users)} people, endless possibilities`
              : (result?.items.find((i) => i.id === n.id)?.detail ??
                "Loading pricing…"),
        },
      }));
    },
    [project.nodes, project.workload.users, result, viewSettings.stackReplicas],
  );
  const edges = useMemo(
    () =>
      project.edges.map((e) => {
        const traffic = result?.routes.find((r) => r.id === e.id);
        const boundary = providerBoundary(project.nodes, e);
        return {
          ...e,
          type: "traffic",
          ariaLabel: `${boundary.description} ${nodeLabel(project.nodes.find((n) => n.id === e.source)!)} to ${nodeLabel(project.nodes.find((n) => n.id === e.target)!)}. ${ingressLane(traffic, "forward").description} ${ingressLane(traffic, "return").description}`,
          data: {
            ...e.data,
            connectionName: `${nodeLabel(project.nodes.find((n) => n.id === e.source)!)} → ${nodeLabel(project.nodes.find((n) => n.id === e.target)!)}`,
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
    [project.edges, project.nodes, result, animateTraffic, twoWayPattern, viewSettings.connectionLabels],
  );
  const w = project.workload;
  function arrangeByProvider() {
    setProject((p) => ({ ...p, nodes: avoidServiceOverlaps(arrangeProviders(p.nodes, viewSettings), new Set(), p.nodes, viewSettings.stackReplicas) }));
    setFitVersion((v) => v + 1);
    setNotice(
      "Arranged visible groups with readable service spacing. Configured placement and network charges are unchanged.",
    );
  }
  const selectedNode = project.nodes.find((n) => n.id === selected);
  const changeUsage = (field: keyof Workload, value: number | boolean) =>
    setProject((p) => ({ ...p, workload: { ...p.workload, [field]: value } }));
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
      nodes: avoidServiceOverlaps([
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
      ], new Set([instanceId]), p.nodes, viewSettings.stackReplicas),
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
  function applyTemplate() {
    if (!pendingTemplate) return;
    setProject({ ...pendingTemplate, nodes: avoidServiceOverlaps(pendingTemplate.nodes, new Set(), pendingTemplate.nodes, viewSettings.stackReplicas) });
    setPendingTemplate(null);
    setPanel(null);
    setSelected(null);
    setFitVersion((v) => v + 1);
    setNotice("A fresh starting point. Make it yours.");
  }
  function exportEstimate() {
    if (!result || !range || !pricing.data) return;
    const csv = [
      [
        "Service",
        "Storage USD/month",
        "Requests USD/month",
        "Compute USD/month",
        "Bandwidth USD/month",
        "AI tokens USD/month",
        "Total USD/month",
      ],
      ...result.items.map((i) => [
        nodeLabel(project.nodes.find((n) => n.id === i.id)!),
        i.storage.toFixed(4),
        i.requests.toFixed(4),
        i.compute.toFixed(4),
        i.bandwidth.toFixed(4),
        i.ai.toFixed(4),
        i.total.toFixed(4),
      ]),
      ["Total", "", "", "", "", "", result.total.toFixed(4)],
      ["Low scenario", "", "", "", "", "", range.low.toFixed(4)],
      ["High scenario", "", "", "", "", "", range.high.toFixed(4)],
      ["Usage variation", `${w.uncertainty}%`],
      [
        "AI action detail",
        "Quantity per month",
        "Unit",
        "USD per unit",
        "USD per month",
      ],
      ...project.nodes
        .filter((n) => services[n.data.kind].billing === "llm")
        .flatMap((n) =>
          aiBreakdown(n, w, pricing.data!)
            .rows.filter((r) => r.quantity > 0)
            .map((r) => [
              `${nodeLabel(n)} · ${r.action}`,
              r.quantity,
              r.unit,
              r.price,
              r.cost,
            ]),
        ),
      ["Pricing snapshot", pricing.data.checkedAt],
      ["Region", pricing.data.region],
      ["Monthly users", w.users],
      ["Downloads per user", w.downloads],
      ["File size MiB", w.fileMB],
      ["Storage GiB", w.storageGB],
      ["API requests per user", w.requests],
      ["Upload requests", w.uploads],
      ["Cache hit percent", w.cacheHit],
      ...[
        "llmCalls",
        "inputTokens",
        "outputTokens",
        "cacheReadPercent",
        "cacheWritePercent",
      ].map((key) => [key, w[key as keyof Workload]]),
      ["Eligible free allowances", w.freeTier ? "Included" : "Excluded"],
      [
        "Instance deployments and rates",
        JSON.stringify(
          project.nodes.map((n) => ({
            id: n.id,
            kind: n.data.kind,
            operatingModel:
              n.data.kind === "users"
                ? "Audience"
                : managementLabels[services[n.data.kind].management],
            config: n.data.config,
            database: n.data.database,
            profile: n.data.profile,
          })),
        ),
      ],
      ["Backend network connections", JSON.stringify(project.edges)],
      [
        "Assumptions",
        "Storage splits across buckets; downloads split across viewer-enabled buckets. Each API service receives full API traffic. Connections add explicit backend traffic. 730 hours; USD reference rates and editable planning estimates; taxes and capacity guarantees excluded.",
      ],
    ]
      .map((row) =>
        row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n");
    downloadFile("cost-viz-estimate.csv", csv, "text/csv;charset=utf-8");
    setNotice("Estimate exported with pricing and usage assumptions.");
  }
  const multiplier = period === "yearly" ? 12 : 1;
  const categories = [
    ...new Set(serviceIds.map((id) => services[id].category)),
  ];
  const filteredIds = serviceIds.filter(
    (id) =>
      `${services[id].name} ${services[id].provider} ${services[id].category} ${managementLabels[services[id].management]}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "All services" || services[id].provider.includes(filter)) &&
      (managementFilter === "all" ||
        services[id].management === managementFilter),
  );
  const costCategories = result
    ? [
        {
          name: "Storage",
          color: "#b49aeb",
          value: result.items.reduce((s, i) => s + i.storage, 0),
        },
        {
          name: "Compute",
          color: "#7e70db",
          value: result.items.reduce((s, i) => s + i.compute, 0),
        },
        {
          name: "Bandwidth",
          color: "#a9c8b2",
          value: result.items.reduce((s, i) => s + i.bandwidth, 0),
        },
        {
          name: "Requests",
          color: "#e8bd82",
          value: result.items.reduce((s, i) => s + i.requests, 0),
        },
        {
          name: "AI tokens",
          color: "#6198cf",
          value: result.items.reduce((s, i) => s + i.ai, 0),
        },
      ]
    : [];

  function fitOptions() {
    return {
      padding: 0.25,
      maxZoom:
        window.innerWidth >= 900
          ? Math.max(0.4, Math.min(1.1, (window.innerWidth - 620) / 810))
          : 0.8,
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
      description: "Show or hide provider boxes, regions, networks, zones and labels",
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
      description: "16 system design problems · VPS, hybrid and managed clouds; general starters",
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
    <div className={`canvas-workspace ${viewSettings.details ? "" : "hide-service-details"}`}>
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
                  const movedIds = new Set(changes.filter((c) => c.type === "position").map((c) => c.id));
                  const nextNodes = changes.some((c) => c.type === "position" || c.type === "dimensions" || c.type === "add" || c.type === "remove")
                    ? avoidServiceOverlaps(detachMissingPrimaries(updated), movedIds, p.nodes, viewSettings.stackReplicas)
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
              <Controls showFitView={false} showInteractive={false} position="bottom-left" />
            </ReactFlow>
          ) : (
            <SceneErrorBoundary
              on2D={() => setView("2d")}
              onReload={() => {
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
                  window.location.reload();
                } catch {
                  setNotice(
                    "Browser storage could not save your stack. Return to 2D and export JSON before reloading.",
                  );
                }
              }}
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
        <button aria-label="View settings" title="View settings" onClick={() => setPanel("view")}>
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
        id="services"
        title="Services"
        icon={<Network size={16} />}
        width={238}
        initialPosition={{ x: 20, y: 94 }}
        open={tools.services.open}
        defaultCollapsed={compactWorkspace}
        reveal={tools.services.reveal}
        badge={serviceIds.length}
        active={activePanel === "services"}
        onActivate={() => setActivePanel("services")}
        onClose={() => closeTool("services")}
      >
        <div className="workspace-library">
          <div className="search-field">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search services"
              placeholder="Find a service…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span>⌕</span>
          </div>
          <div className="library-pickers">
            <RichSelect
              label="Filter service provider"
              value={filter}
              onChange={setFilter}
              options={[
                {
                  value: "All services",
                  label: "All providers",
                  icon: <Globe2 size={19} />,
                  description:
                    "Explore all providers, then compare their plans with the same usage.",
                },
                ...providerChoices,
              ]}
            />
            <RichSelect
              label="Filter operating model"
              value={managementFilter}
              onChange={(value) =>
                setManagementFilter(value as Management | "all")
              }
              options={[
                {
                  value: "all",
                  label: "Managed & self-hosted",
                  icon: <Layers3 size={19} />,
                  description:
                    "Explore both approaches. Managed services reduce platform maintenance; self-hosting gives you more operational control.",
                },
                ...(
                  ["managed", "self-hosted", "hybrid", "research"] as const
                ).map((mode) => ({
                  value: mode,
                  label: managementLabels[mode],
                  icon:
                    mode === "managed" ? (
                      <CheckCheck size={19} />
                    ) : (
                      <Settings2 size={19} />
                    ),
                  description: `${managementGuidance[mode].use} ${managementGuidance[mode].tradeoff}`,
                })),
              ]}
            />
            {managementFilter !== "all" && (
              <p className="management-guidance">
                {managementGuidance[managementFilter].tradeoff}
              </p>
            )}
          </div>
          <div className="service-library">
            {categories.map((category) => {
              const ids = filteredIds.filter(
                (id) => services[id].category === category,
              );
              return (
                ids.length > 0 && (
                  <section className="service-category" key={category}>
                    <h3>
                      {category}
                      <span>{ids.length.toString().padStart(2, "0")}</span>
                    </h3>
                    {ids.map((id) => (
                      <button
                        key={id}
                        className={`library-service ${project.nodes.some((n) => n.data.kind === id) ? "is-added" : ""}`}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("application/costviz", id);
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => beginPlacement(id)}
                        title={`Add ${services[id].name} instance`}
                      >
                        <ServiceIcon kind={id} small />
                        <span>
                          <strong>{services[id].name}</strong>
                          <small>{serviceSubtitle(id)}</small>
                          <ManagementBadge kind={id} />
                        </span>
                        {project.nodes.some((n) => n.data.kind === id) ? (
                          <Check size={14} className="added-check" />
                        ) : (
                          <Plus size={15} className="add-plus" />
                        )}
                        <GripVertical size={14} className="drag-grip" />
                      </button>
                    ))}
                  </section>
                )
              );
            })}
            {!filteredIds.length && (
              <div className="empty-search">
                No services found.
                <button
                  onClick={() => {
                    setSearch("");
                    setFilter("All services");
                    setManagementFilter("all");
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
          <p className="panel-tip">
            Drag a service onto the canvas, or click to place it.
          </p>
          <button
            className="workspace-template-link"
            onClick={() => setPanel("templates")}
          >
            <LayoutGrid size={15} />
            Starter templates
            <ArrowUpRight size={13} />
          </button>
        </div>
      </FloatingPanel>
      <FloatingPanel
        key={`usage-${compactWorkspace}`}
        id="usage"
        title="Usage & traffic"
        icon={<SlidersHorizontal size={16} />}
        width={430}
        initialPosition={{
          x: compactWorkspace ? 12 : Math.max(280, window.innerWidth / 2 - 215),
          y: window.innerHeight - 140,
        }}
        open={tools.usage.open}
        defaultCollapsed
        reveal={tools.usage.reveal}
        badge={compact(w.users) + " users"}
        active={activePanel === "usage"}
        onActivate={() => setActivePanel("usage")}
        onClose={() => closeTool("usage")}
      >
        <section className="usage-card" aria-labelledby="usage-title">
          <header className="section-heading">
            <div>
              <span className="section-symbol">
                <SlidersHorizontal size={18} />
              </span>
              <h2 id="usage-title">What does your usage look like?</h2>
              <span className="soft-tag">Monthly</span>
            </div>
            <button
              className="text-button"
              onClick={() => {
                setProject((p) => ({
                  ...p,
                  workload: { ...defaultWorkload },
                }));
                setNotice("Usage reset to the starting values.");
              }}
            >
              Reset
            </button>
          </header>
          <p className="section-description">
            A few assumptions now. Fewer surprises later.
          </p>
          <div className="primary-sliders">
            <Slider
              label="Active users"
              field="users"
              value={w.users}
              onChange={(v) => changeUsage("users", v)}
              format={compact}
            />
            <Slider
              label="Downloads per user"
              field="downloads"
              value={w.downloads}
              onChange={(v) => changeUsage("downloads", v)}
              suffix="/ mo"
            />
            <Slider
              label="Average file size"
              field="fileMB"
              value={w.fileMB}
              onChange={(v) => changeUsage("fileMB", v)}
              suffix="MB"
            />
          </div>
          <div className="usage-summary">
            <div>
              <span className="usage-stat-icon">
                <ArrowDownToLine size={15} />
              </span>
              <span>
                <strong>
                  {compact(result?.downloads ?? w.users * w.downloads)}
                </strong>{" "}
                downloads / month
              </span>
            </div>
            <span className="usage-stat-divider" />
            <div>
              <span className="usage-stat-icon">
                <Network size={15} />
              </span>
              <span>
                <strong>{dataSize(result?.egressGB ?? 0)}</strong> outbound
                bandwidth
              </span>
            </div>
            <button
              className="text-button"
              aria-expanded={advanced}
              onClick={() => setAdvanced((a) => !a)}
            >
              Fine-tune usage
              <ChevronDown size={13} className={advanced ? "rotate" : ""} />
            </button>
          </div>
          {advanced && (
            <div className="advanced-usage">
              <Slider
                label="Object storage (total)"
                field="storageGB"
                value={w.storageGB}
                onChange={(v) => changeUsage("storageGB", v)}
                suffix="GB"
              />
              <Slider
                label="API requests per user"
                field="requests"
                value={w.requests}
                onChange={(v) => changeUsage("requests", v)}
              />
              <Slider
                label="Upload operations"
                field="uploads"
                value={w.uploads}
                onChange={(v) => changeUsage("uploads", v)}
                format={compact}
              />
              <Slider
                label="CloudFront cache hit rate"
                field="cacheHit"
                value={w.cacheHit}
                onChange={(v) => changeUsage("cacheHit", v)}
                suffix="%"
              />
              <Slider
                label="Traffic variation"
                field="uncertainty"
                value={w.uncertainty}
                onChange={(v) => changeUsage("uncertainty", v)}
                suffix="%"
              />
              <div className="advanced-note">
                <Globe2 size={18} />
                <p>
                  <strong>
                    {dataSize(result?.ingressGB ?? 0)} direct storage ingress
                  </strong>
                  <br />
                  Storage is split between buckets; downloads are split between
                  buckets with viewer delivery enabled. Configure backend
                  ingress, egress and processing separately in Connections.
                </p>
              </div>
            </div>
          )}
          <LLMUsage workload={w} onChange={changeUsage} />
        </section>
      </FloatingPanel>
      <FloatingPanel
        key={`costs-${compactWorkspace}`}
        id="costs"
        title="Cost estimate"
        icon={<Layers3 size={16} />}
        width={286}
        initialPosition={{
          x: window.innerWidth - 306,
          y: compactWorkspace ? 148 : 94,
        }}
        open={tools.costs.open}
        defaultCollapsed={compactWorkspace}
        reveal={tools.costs.reveal}
        badge={result ? money(result.total * multiplier) : "…"}
        active={activePanel === "costs"}
        onActivate={() => setActivePanel("costs")}
        onClose={() => closeTool("costs")}
      >
        <div className="workspace-costs">
          <div className="cost-period">
            <span>PLANNING ESTIMATE</span>
            <div>
              {(["monthly", "yearly"] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={period === value}
                  className={period === value ? "active" : ""}
                  onClick={() => setPeriod(value)}
                >
                  {value === "monthly" ? "Monthly" : "Yearly"}
                </button>
              ))}
            </div>
          </div>
          <div className="workspace-cost-total" aria-live="polite">
            {result
              ? money(result.total * multiplier)
              : pricing.isError
                ? "Unavailable"
                : "Calculating…"}
          </div>
          <p className="workspace-cost-unit">
            USD / {period === "monthly" ? "month" : "year"}
          </p>
          <div className="workspace-cost-range">
            <span>Expected range</span>
            <strong>
              {range
                ? money(range.low * multiplier) +
                  " – " +
                  money(range.high * multiplier)
                : "—"}
            </strong>
            <small>
              ±{w.uncertainty}% traffic variation
              {period === "yearly" ? " · 12 equal months" : ""}
            </small>
          </div>
          {pricing.isError && (
            <div className="pricing-error" role="alert">
              <p>{pricing.error.message}</p>
              <button
                className="button secondary"
                onClick={() => void pricing.refetch()}
              >
                Retry pricing
              </button>
            </div>
          )}
          <div className="cost-bar" aria-label="Cost by category">
            {costCategories
              .filter((category) => category.value > 0)
              .map((category) => (
                <div
                  key={category.name}
                  title={
                    category.name + ": " + money(category.value * multiplier)
                  }
                  style={{ flex: category.value, background: category.color }}
                />
              ))}
          </div>
          <div className="cost-legend">
            {costCategories.map((category) => (
              <span key={category.name}>
                <i style={{ background: category.color }} />
                {category.name}
              </span>
            ))}
          </div>
          <div className="breakdown-list">
            {result?.items.map((item) => (
              <button
                key={item.id}
                onClick={() => configure(item.id)}
                className="breakdown-row"
              >
                <ServiceIcon kind={item.kind} small />
                <span>
                  {nodeLabel(project.nodes.find((n) => n.id === item.id)!)}
                </span>
                <strong>{money(item.total * multiplier)}</strong>
              </button>
            ))}
            {result?.items.length === 0 && (
              <p className="empty-breakdown">
                Add a service to see its estimated cost.
              </p>
            )}
          </div>
          <ToggleField
            label="Include eligible free allowances"
            checked={w.freeTier}
            onChange={(checked) => changeUsage("freeTier", checked)}
          />
          <div className="workspace-export-actions">
            <button
              className="button secondary"
              disabled={!result}
              onClick={exportEstimate}
            >
              <Download size={14} />
              Estimate CSV
            </button>
            <button
              className="button secondary"
              onClick={() =>
                downloadFile(
                  "cost-viz-stack.json",
                  JSON.stringify(project, null, 2),
                  "application/json",
                )
              }
            >
              Stack JSON
              <ArrowDown size={13} />
            </button>
          </div>
          <button
            className="workspace-assumptions"
            onClick={() => setPanel("pricing")}
          >
            <CircleHelp size={14} />
            Pricing & assumptions
            <ArrowUpRight size={12} />
          </button>
        </div>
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
        <Comparison
          resetKey={comparisonReveal}
          current={project}
          rates={pricing.data}
          error={pricing.isError ? pricing.error.message : undefined}
          onRetry={() => void pricing.refetch()}
          period={period}
          onPeriodChange={setPeriod}
          onNotice={setNotice}
          onDownload={downloadFile}
          onBuild={() => setComparing(false)}
          onConnections={openConnections}
          onApply={(alternative) => {
            const next = parseProject(alternative);
            setProject({ ...next, nodes: avoidServiceOverlaps(next.nodes, new Set(), project.nodes, viewSettings.stackReplicas) });
            setSelected(null);
            setSelectedEdge(null);
            setComparing(false);
            setFitVersion((v) => v + 1);
          }}
          onFreeTierChange={(value) => changeUsage("freeTier", value)}
          onAdjustUsage={() => showTool("usage")}
        />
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
          <ServiceInspector
            key={selectedNode.id}
            node={selectedNode}
            nodes={project.nodes}
            edges={project.edges}
            workload={w}
            onWorkloadChange={changeUsage}
            rates={pricing.data}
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
                setProject({ ...next, nodes: avoidServiceOverlaps(next.nodes, new Set(), project.nodes, viewSettings.stackReplicas) });
                setFitVersion((v) => v + 1);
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
        <Modal title="View settings" eyebrow="DIAGRAM VISIBILITY" onClose={() => setPanel(null)}>
          <p className="modal-description">Show only the detail you need. These switches affect both canvas views and stay saved in this browser.</p>
          <div className="view-settings-controls">
            {([
              ["provider", "Provider boundaries"],
              ["region", "Region boundaries"],
              ["network", "VPC / network boundaries"],
              ["zone", "Availability-zone boundaries"],
              ["details", "Service plan and management details"],
              ["connectionLabels", "Connection labels"],
              ["stackReplicas", "Stack database replicas with their primary"],
            ] as const).map(([key, label]) => (
              <ToggleField key={key} label={label} checked={viewSettings[key]} onChange={(checked) => changeViewSetting(key, checked)} />
            ))}
          </div>
          <p className="settings-hint">Services dodge other services vertically when moved or added. Replica stacks move together and retain separate costs and settings. Hiding boundaries does not change deployment locations or network charges.</p>
          <button className="button secondary" onClick={() => { arrangeByProvider(); setPanel(null); }}>Arrange visible groups</button>
        </Modal>
      )}
      {panel === "templates" && (
        <Modal
          title="Every great stack starts somewhere."
          eyebrow="A LITTLE HEAD START"
          onClose={() => {
            setPanel(null);
            setPendingTemplate(null);
          }}
          wide
        >
          <div className="template-scroll">
          <p className="modal-description">
            Pick a starting point, then make it your own. Loading a template
            replaces your current canvas; download its JSON to keep a copy.
          </p>
          <ProblemTemplates selected={pendingTemplate?.name} onChoose={setPendingTemplate} rates={pricing.data} />
          <h3>General starters</h3>
          <div className="template-grid">
            {(
              [
                {
                  id: "aws",
                  title: "The AWS classic",
                  description: "A familiar foundation for a growing app.",
                  icons: ["cloudfront", "s3", "lambda", "postgres"],
                  tag: "A SOLID START",
                },
                {
                  id: "edge",
                  title: "Life on the edge",
                  description: "Global compute meets zero-egress storage.",
                  icons: ["workers", "r2"],
                  tag: "LEAN & GLOBAL",
                },
                {
                  id: "kubernetes",
                  title: "Room to scale",
                  description: "A managed cluster with a database and storage.",
                  icons: ["eks", "postgres", "s3"],
                  tag: "CONTAINER READY",
                },
                {
                  id: "blank",
                  title: "A clean slate",
                  description:
                    "Just you, your users, and a little possibility.",
                  icons: ["users"],
                  tag: "ALL YOURS",
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                className={`template-card ${pendingTemplate?.name === makeProject(t.id).name ? "chosen" : ""}`}
                onClick={() => setPendingTemplate(makeProject(t.id))}
                aria-pressed={pendingTemplate?.name === makeProject(t.id).name}
              >
                <span className="template-icons">
                  {t.icons.map((id) => (
                    <ServiceIcon key={id} kind={id} />
                  ))}
                </span>
                <span className="eyebrow">{t.tag}</span>
                <strong>{t.title}</strong>
                <p>{t.description}</p>
                <span className="template-select">
                  {pendingTemplate?.name === makeProject(t.id).name ? "Selected" : "Choose template"}
                  {pendingTemplate?.name === makeProject(t.id).name ? (
                    <Check size={15} />
                  ) : (
                    <ArrowUpRight size={15} />
                  )}
                </span>
              </button>
            ))}
          </div>
          </div>
          <div className="modal-actions template-actions">
            <button
              className="button secondary"
              onClick={() =>
                downloadFile(
                  "cost-viz-stack.json",
                  JSON.stringify(project, null, 2),
                  "application/json",
                )
              }
            >
              <Download size={15} />
              Keep current stack
            </button>
            <button
              className="button primary"
              disabled={!pendingTemplate}
              onClick={applyTemplate}
            >
              Load template
              <ArrowRight size={16} />
            </button>
          </div>
        </Modal>
      )}
      {panel === "pricing" && (
        <Modal
          title="Clarity includes the fine print."
          eyebrow="PRICING & ASSUMPTIONS"
          onClose={() => setPanel(null)}
          wide
        >
          <div className="pricing-meta">
            <Globe2 size={18} />
            <span>
              Regional references · USD · editable planning assumptions
            </span>
            <span>Snapshot: {pricing.data?.checkedAt ?? "loading"}</span>
          </div>
          <div className="pricing-coverage">
            <h3>Published reference coverage</h3>
            <p>
              Regional SKU references are verified base rates, not complete
              invoices. Other catalogue plans remain editable budgets.
              Custom-host software needs your own hardware/hosting quote.
              Account terms, setup, tax, backups, CPU credits, I/O and transfer
              allowances may change the total.
            </p>
            <div>
              {providerChoices.map(({ value: provider }) => {
                const plans = serviceIds
                  .filter((id) => services[id].provider === provider)
                  .flatMap((id) => services[id].plans);
                const references = plans.filter((p) => p.references || p.llm);
                return (
                  <p key={provider}>
                    <strong>{provider}</strong>
                    <span>
                      {references.length} SKU references ·{" "}
                      {plans.length - references.length} other plans / budgets
                    </span>
                  </p>
                );
              })}
            </div>
            <p>
              R2: $0.015/GB-month for existing subscriptions before 2027-01-01
              until 2027-03-15. New subscriptions from 2027-01-01 use $0.0185;
              choose that announced plan explicitly.
            </p>
          </div>
          <div className="assumptions-grid">
            <section>
              <h3>What we count</h3>
              <ul>
                <li>
                  Object storage, read/write operations, and internet delivery.
                </li>
                <li>
                  CloudFront cache misses reduce S3 reads only when connected
                  CloudFront → S3. AWS origin transfer is free; all viewer
                  delivery is counted.
                </li>
                <li>
                  Lambda GB-seconds and invocations; Workers Paid requests and
                  CPU time.
                </li>
                <li>
                  SQL/NoSQL hosts, caches, queues, search, analytics and managed
                  Kubernetes plans. Provisioned resources use 730 hours/month.
                </li>
                <li>
                  Explicit backend routes: egress, ingress and gateway
                  processing in both directions, based on provider, region, zone
                  and private network.
                </li>
              </ul>
            </section>
            <section>
              <h3>How usage is allocated</h3>
              <ul>
                <li>
                  Multiple instances of each service, with independent plans and
                  deployment settings. Storage splits across buckets; downloads
                  split across viewer-enabled buckets.
                </li>
                <li>
                  Each API service receives the full API volume. Connections add
                  manually specified backend GB/month. Disable a bucket’s viewer
                  delivery when modeling it as an internal-only origin.
                </li>
                <li>
                  Upload count × file size estimates direct object-storage
                  ingress. Add API response and backend bytes in Connections;
                  those are additional to shared viewer downloads.
                </li>
                <li>
                  The range varies traffic by ±{w.uncertainty}%. Fixed
                  infrastructure and stored data stay constant.
                </li>
              </ul>
            </section>
            <section>
              <h3>Rates that need your input</h3>
              <ul>
                <li>
                  Most catalogue plans are labelled editable planning budgets.
                  Each service links its project or provider source. Change its
                  unit prices to match your quote.
                </li>
                <li>
                  Non-reference regions, enterprise agreements, database
                  engines, licenses, worker capacity and disks need your
                  provider’s rates. Plan names do not guarantee equivalent
                  capacity or autoscaling.
                </li>
                <li>
                  R2 defaults to $0.015/GB-month. Its separate announced plan
                  uses $0.0185 for new subscriptions from January 1, 2027.
                </li>
                <li>
                  Free allowances are shared across repeated products within an
                  alternative. Workers Paid subscription fees and inclusions are
                  shared. Hetzner/Contabo paid traffic inclusions also apply;
                  explicit route egress overrides use marginal rates.
                </li>
              </ul>
            </section>
            <section>
              <h3>Outside this estimate</h3>
              <ul>
                <li>
                  Taxes, support, discounts, credits, and CloudFront flat-rate
                  plans.
                </li>
                <li>
                  Unconfigured routes or infrastructure, API Gateway, logs,
                  backups and public IPv4. Add licenses or support through a
                  service’s monthly budget if needed.
                </li>
                <li>
                  Database I/O, burst CPU credits, early deletion, minimum
                  storage retention and EKS Auto Mode. Research systems are
                  architecture budgets, not purchasable SKUs.
                </li>
                <li>
                  Stored GB are treated as GiB; MB as MiB. AWS bandwidth is
                  tiered, storage uses the first tier. Verify your provider’s
                  billing units.
                </li>
              </ul>
            </section>
          </div>
          <div className="bandwidth-note">
            <ArrowDownToLine size={18} />
            <div>
              <strong>
                Incoming {dataSize(result?.ingressGB ?? 0)} · Outgoing{" "}
                {dataSize(result?.egressGB ?? 0)}
              </strong>
              <p>
                Shared viewer payloads. Explicit backend ingress, egress and
                processing are listed separately in Connections. A VPC is not a
                VPN, and a private path does not waive every transfer charge.
              </p>
            </div>
          </div>
          <h3 className="sources-title">Go straight to the source</h3>
          <div className="source-links">
            {pricing.data?.sources.map((s) => (
              <a href={s.url} target="_blank" rel="noreferrer" key={s.name}>
                {s.name}
                <ExternalLink size={13} />
              </a>
            ))}
          </div>
          <p className="modal-fine-print">
            Rates are a versioned planning snapshot fetched with React Query,
            not a live billing integration. Refresh provider quotes before
            committing spend.
          </p>
        </Modal>
      )}
      {panel === "help" && (
        <Modal
          title="A playground for the what-ifs."
          eyebrow="MAKE YOURSELF AT HOME"
          onClose={() => setPanel(null)}
        >
          <div className="help-steps">
            <div>
              <span>01</span>
              <section>
                <h3>Build your stack</h3>
                <p>
                  Drag a service from the library, or press Ctrl+K (Cmd+K on
                  Mac) to find a service. Choose it, then click anywhere on the
                  canvas to place it. Enter places at the cursor; Escape
                  cancels. Add multiple instances to model separate resources.
                </p>
              </section>
            </div>
            <div>
              <span>02</span>
              <section>
                <h3>Connect the dots</h3>
                <p>
                  Drag from a service’s right connector to another’s left
                  connector. You can also click one connector, then the other.
                  Connect CloudFront → S3 to activate cached delivery.
                </p>
              </section>
            </div>
            <div>
              <span>03</span>
              <section>
                <h3>Make it your workload</h3>
                <p>
                  Open Usage from the bottom toolbar to adjust users, downloads,
                  storage, requests, and caching. Click a service to open its
                  floating configuration panel. Drag panel headers to move them,
                  use their chevrons to collapse them, or focus a move handle
                  and use the arrow keys.
                </p>
              </section>
            </div>
            <div>
              <span>04</span>
              <section>
                <h3>Explore another dimension</h3>
                <p>
                  Switch to 3D, drag to orbit, and click a service to configure
                  it. In 2D, select services or connections and press Delete to
                  remove them. Focus a service and use arrow keys to move it.
                </p>
              </section>
            </div>
          </div>
          <div className="help-note">
            <CheckCheck size={17} />
            <p>
              Your current stack saves in this browser. Export CSV for the
              estimate or JSON for a portable record. Cost Viz doesn’t provision
              cloud resources.
            </p>
          </div>
        </Modal>
      )}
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
          <Connections
            project={project}
            result={result}
            focusId={selectedEdge}
            onChange={setProject}
            onNotice={setNotice}
          />
        </FloatingPanel>
      )}
    </div>
  );
}
