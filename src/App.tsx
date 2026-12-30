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
  ChevronRight,
  CircleHelp,
  Download,
  ExternalLink,
  Globe2,
  GitCompareArrows,
  GripVertical,
  Layers3,
  LayoutGrid,
  Lightbulb,
  Link2,
  Maximize,
  MousePointer2,
  Network,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  compact,
  configLimits,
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
import { ServiceIcon } from "./ServiceIcon";
import Comparison from "./Comparison";
import type {
  Kind,
  Project,
  Rates,
  ServiceConfig,
  ServiceId,
  StackNode,
  Workload,
} from "./model";

const Scene3D = lazy(() => import("./Scene3D"));
const ConfigureContext = createContext<(id: Kind) => void>(() => {});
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
  const s = services[data.kind];
  return (
    <div
      className={`stack-node ${selected ? "selected" : ""} ${data.kind === "users" ? "audience-node" : ""}`}
    >
      {data.kind !== "users" && (
        <Handle type="target" position={Position.Left} />
      )}
      <div className="node-heading">
        <ServiceIcon kind={data.kind} />
        <div>
          <span className="node-provider">{s.provider}</span>
          <strong>{s.name}</strong>
        </div>
        {data.kind !== "users" && (
          <button
            className="node-settings nodrag"
            title={`Configure ${s.name}`}
            aria-label={`Configure ${s.name}`}
            onClick={() => configure(id as Kind)}
          >
            <Settings2 size={15} />
          </button>
        )}
      </div>
      <div className="node-detail">{data.detail}</div>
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
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const nodeTypes = { service: ServiceNode };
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
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [comparing, setComparing] = useState(false);
  const [panel, setPanel] = useState<
    "templates" | "pricing" | "help" | "connections" | null
  >(null);
  const [selected, setSelected] = useState<Kind | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [mobileLibrary, setMobileLibrary] = useState(false);
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [pendingTemplate, setPendingTemplate] = useState<
    "aws" | "edge" | "kubernetes" | "blank" | null
  >(null);
  const [fitVersion, setFitVersion] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const flow = useReactFlow<StackNode>();
  const pricing = useQuery<Rates>({
    queryKey: ["pricing", "2026-12-30"],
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
        padding: 0.17,
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 0
          : 250,
      });
    }, 120);
    return () => clearTimeout(t);
  }, [fitVersion, flow, view, comparing]);
  useEffect(() => {
    if (!canvasRef.current || view !== "2d" || comparing) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void flow.fitView({ padding: 0.17, duration: 0 });
      }, 100);
    });
    observer.observe(canvasRef.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [flow, view, comparing]);
  const result = useMemo(
    () => (pricing.data ? estimate(project, pricing.data) : null),
    [project, pricing.data],
  );
  const range = useMemo(
    () => (pricing.data ? estimateRange(project, pricing.data) : null),
    [project, pricing.data],
  );
  const nodes = useMemo(
    () =>
      project.nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          cost: result?.items.find((i) => i.id === n.id)?.total,
          detail:
            n.data.kind === "users"
              ? `${number(project.workload.users)} people, endless possibilities`
              : (result?.items.find((i) => i.id === n.id)?.detail ??
                "Loading pricing…"),
        },
      })),
    [project.nodes, project.workload.users, result],
  );
  const edges = useMemo(
    () =>
      project.edges.map((e) => ({
        ...e,
        style: { stroke: "#b2afcc", strokeWidth: 1.6 },
        animated: false,
      })),
    [project.edges],
  );
  const w = project.workload;
  const selectedNode = project.nodes.find((n) => n.id === selected);
  const changeUsage = (field: keyof Workload, value: number | boolean) =>
    setProject((p) => ({ ...p, workload: { ...p.workload, [field]: value } }));
  function addService(kind: ServiceId, position?: { x: number; y: number }) {
    setComparing(false);
    if (project.nodes.some((n) => n.id === kind)) {
      setSelected(kind);
      setMobileLibrary(false);
      return;
    }
    setProject((p) => ({
      ...p,
      nodes: [
        ...p.nodes,
        makeNode(
          kind,
          position ?? {
            x: 290 + (p.nodes.length % 2) * 285,
            y: Math.floor(p.nodes.length / 2) * 200,
          },
        ),
      ],
    }));
    setNotice(`${services[kind].name} added to your stack.`);
    if (!position) setFitVersion((v) => v + 1);
    setMobileLibrary(false);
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
      nodes: p.nodes.filter((n) => n.id !== selected),
      edges: p.edges.filter(
        (e) => e.source !== selected && e.target !== selected,
      ),
    }));
    setSelected(null);
  }
  function applyTemplate() {
    if (!pendingTemplate) return;
    setProject(makeProject(pendingTemplate));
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
        "Total USD/month",
      ],
      ...result.items.map((i) => [
        services[i.id].name,
        i.storage.toFixed(4),
        i.requests.toFixed(4),
        i.compute.toFixed(4),
        i.bandwidth.toFixed(4),
        i.total.toFixed(4),
      ]),
      ["Total", "", "", "", "", result.total.toFixed(4)],
      ["Low scenario", "", "", "", "", range.low.toFixed(4)],
      ["High scenario", "", "", "", "", range.high.toFixed(4)],
      ["Usage variation", `${w.uncertainty}%`],
      ["Pricing snapshot", pricing.data.checkedAt],
      ["Region", pricing.data.region],
      ["Monthly users", w.users],
      ["Downloads per user", w.downloads],
      ["File size MiB", w.fileMB],
      ["Storage GiB", w.storageGB],
      ["API requests per user", w.requests],
      ["Upload requests", w.uploads],
      ["Cache hit percent", w.cacheHit],
      ["Eligible free allowances", w.freeTier ? "Included" : "Excluded"],
      [
        "Assumptions",
        "Storage and downloads split equally across buckets; each compute service receives full API traffic; 730 hours; custom DB/node rates; taxes and other infrastructure excluded.",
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
  const amount = ((result?.total ?? 0) * multiplier).toFixed(2).split(".");
  const categories = ["Storage", "Database", "Compute", "Networking"];
  const filteredIds = serviceIds.filter(
    (id) =>
      `${services[id].name} ${services[id].provider} ${services[id].category}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "All services" || services[id].provider.includes(filter)),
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
      ]
    : [];

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${mobileLibrary ? "mobile-open" : ""}`}
        aria-label="Service library"
      >
        <a
          className="brand"
          href={import.meta.env.BASE_URL}
          aria-label="costviz. BETA home"
        >
          <span className="brand-icon">
            <Layers3 size={25} strokeWidth={1.8} />
          </span>
          <span>
            cost<span className="brand-light">viz</span>
            <span className="brand-dot">.</span>
          </span>
          <span className="beta">BETA</span>
        </a>
        <div className="workspace-label">
          <span className="workspace-avatar">P</span>
          <div>
            <strong>Personal workspace</strong>
            <span>A place for your next idea</span>
          </div>
          <ChevronDown size={14} aria-hidden="true" />
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <button
            className={!comparing ? "nav-active" : ""}
            aria-current={!comparing ? "page" : undefined}
            onClick={() => {
              setPanel(null);
              setComparing(false);
              setMobileLibrary(false);
            }}
          >
            <Network size={18} />
            Stack builder<span className="shortcut">01</span>
          </button>
          <button
            className={comparing ? "nav-active" : ""}
            aria-current={comparing ? "page" : undefined}
            onClick={() => {
              setComparing(true);
              setMobileLibrary(false);
            }}
          >
            <GitCompareArrows size={18} />
            Compare stacks<span className="shortcut">02</span>
          </button>
          <button
            onClick={() => {
              setPanel("templates");
              setMobileLibrary(false);
            }}
          >
            <LayoutGrid size={18} />
            Starter templates
            <ArrowUpRight size={15} />
          </button>
        </nav>
        <div className="library-heading">
          <h2>Service library</h2>
          <span>{serviceIds.length}</span>
          <button
            className="icon-button mobile-close"
            onClick={() => setMobileLibrary(false)}
            aria-label="Close library"
          >
            <X size={18} />
          </button>
        </div>
        <p className="library-subtitle">
          Good stacks start with good building blocks.
        </p>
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
        <div className="provider-filter">
          <Globe2 size={14} aria-hidden="true" />
          <select
            aria-label="Filter service provider"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option>All services</option>
            <option>AWS</option>
            <option>Cloudflare</option>
            <option>Custom host</option>
          </select>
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
                      className={`library-service ${project.nodes.some((n) => n.id === id) ? "is-added" : ""}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/costviz", id);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => addService(id)}
                      title={`${project.nodes.some((n) => n.id === id) ? "Configure" : "Add"} ${services[id].name}`}
                    >
                      <ServiceIcon kind={id} small />
                      <span>
                        <strong>{services[id].name}</strong>
                        <small>{serviceSubtitle(id)}</small>
                      </span>
                      {project.nodes.some((n) => n.id === id) ? (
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
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
        <div className="sidebar-bottom">
          <div className="little-tip">
            <span>
              <MousePointer2 size={17} />
            </span>
            <p>
              <strong>A little drag goes a long way.</strong>Drag a service onto
              the canvas,
              <br />
              or click to add it.
            </p>
          </div>
          <button className="pricing-link" onClick={() => setPanel("pricing")}>
            <CircleHelp size={17} />
            Pricing & assumptions
            <ArrowUpRight size={15} />
          </button>
          <div className="sidebar-footer">
            <span className="local-dot" />
            Made for the what-ifs.<span>v0.1</span>
          </div>
        </div>
      </aside>
      {mobileLibrary && (
        <button
          className="library-backdrop"
          aria-label="Close service library"
          onClick={() => setMobileLibrary(false)}
        />
      )}
      <div className="workspace">
        <header className="topbar">
          <a
            className="mobile-wordmark"
            href={import.meta.env.BASE_URL}
            aria-label="costviz. home"
          >
            <Layers3 size={21} />
            costviz<span>.</span>
          </a>
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>Stack playground</strong>
          </div>
          <div className="topbar-right">
            <span className={`save-status ${saved ? "" : "saving"}`}>
              <CheckCheck size={15} />
              {saved
                ? "Saved on this device"
                : saveError
                  ? "Not saved — export your stack"
                  : "Saving draft…"}
            </span>
            <button
              className="help-button"
              onClick={() => setPanel("help")}
              aria-label="How Cost Viz works"
            >
              <CircleHelp size={19} />
            </button>
            <span className="profile-avatar" title="Personal workspace">
              P
            </span>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span />
                PLAN A LITTLE. BUILD SOMETHING GREAT.
              </div>
              <h1>
                A clearer view of your cloud<span>.</span>
              </h1>
              <p>
                Connect your services. Play with the numbers. Know before you
                deploy.
              </p>
            </div>
            <button
              className="button secondary template-button"
              onClick={() => setPanel("templates")}
            >
              <LayoutGrid size={16} />
              Use a template
              <ChevronDown size={14} />
            </button>
          </div>
          <div className="workspace-modes" aria-label="Workspace view">
            <div>
              <button
                className={!comparing ? "active" : ""}
                aria-pressed={!comparing}
                onClick={() => setComparing(false)}
              >
                <Network size={15} />
                Stack builder
              </button>
              <button
                className={comparing ? "active" : ""}
                aria-pressed={comparing}
                onClick={() => setComparing(true)}
              >
                <GitCompareArrows size={15} />
                Compare stacks
              </button>
            </div>
            <span>Build a possibility. Compare the possibilities.</span>
          </div>
          <div className={`work-area ${comparing ? "comparison-mode" : ""}`}>
            <div className="builder-column">
              <div hidden={!comparing}>
                <Comparison
                  current={project}
                  rates={pricing.data}
                  error={pricing.isError ? pricing.error.message : undefined}
                  onRetry={() => void pricing.refetch()}
                  period={period}
                  onPeriodChange={setPeriod}
                  onNotice={setNotice}
                  onDownload={downloadFile}
                  onBuild={() => setComparing(false)}
                  onFreeTierChange={(value) => changeUsage("freeTier", value)}
                />
              </div>
              {!comparing && (
                <section
                  className="canvas-card"
                  aria-label="Architecture canvas"
                >
                  <div className="canvas-toolbar">
                    <div className="canvas-title">
                      <span className="canvas-title-icon">
                        <Network size={17} />
                      </span>
                      <input
                        aria-label="Stack name"
                        value={project.name}
                        maxLength={80}
                        onChange={(e) =>
                          setProject((p) => ({ ...p, name: e.target.value }))
                        }
                      />
                      <span className="draft-tag">DRAFT</span>
                    </div>
                    <div className="canvas-actions">
                      <span className="service-count">
                        {project.nodes.length - 1} services
                      </span>
                      <button
                        className="icon-button connection-button"
                        onClick={() => setPanel("connections")}
                        aria-label="Manage service connections"
                        title="Manage connections"
                      >
                        <Link2 size={16} />
                      </button>
                      <div className="view-switch" aria-label="Canvas view">
                        <button
                          aria-pressed={view === "2d"}
                          className={view === "2d" ? "active" : ""}
                          onClick={() => setView("2d")}
                        >
                          <LayoutGrid size={13} />
                          2D
                        </button>
                        <button
                          aria-pressed={view === "3d"}
                          className={view === "3d" ? "active" : ""}
                          onClick={() => setView("3d")}
                        >
                          <Box size={14} />
                          3D
                        </button>
                      </div>
                      <button
                        className="icon-button"
                        onClick={() => {
                          if (view === "2d")
                            void flow.fitView({
                              padding: 0.17,
                              duration: window.matchMedia(
                                "(prefers-reduced-motion: reduce)",
                              ).matches
                                ? 0
                                : 250,
                            });
                          else setFitVersion((v) => v + 1);
                        }}
                        aria-label="Fit architecture to view"
                      >
                        <Maximize size={16} />
                      </button>
                    </div>
                  </div>
                  <div
                    ref={canvasRef}
                    className="architecture"
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "copy";
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("application/costviz");
                      if (serviceIds.includes(id as ServiceId)) {
                        if (view === "3d") {
                          setView("2d");
                          addService(id as ServiceId);
                        } else
                          addService(
                            id as ServiceId,
                            flow.screenToFlowPosition({
                              x: e.clientX - 105,
                              y: e.clientY - 45,
                            }),
                          );
                      }
                    }}
                  >
                    <ConfigureContext.Provider value={setSelected}>
                      {view === "2d" ? (
                        <ReactFlow<StackNode>
                          nodes={nodes}
                          edges={edges}
                          nodeTypes={nodeTypes}
                          onNodesChange={(changes) =>
                            setProject((p) => {
                              const nextNodes = applyNodeChanges(
                                changes,
                                p.nodes,
                              );
                              const ids = new Set(nextNodes.map((n) => n.id));
                              return {
                                ...p,
                                nodes: nextNodes,
                                edges: p.edges.filter(
                                  (e) => ids.has(e.source) && ids.has(e.target),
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
                          isValidConnection={(c) =>
                            c.source !== c.target && c.target !== "users"
                          }
                          onNodeDoubleClick={(_, n) =>
                            n.data.kind !== "users" && setSelected(n.data.kind)
                          }
                          fitView
                          fitViewOptions={{ padding: 0.17 }}
                          minZoom={0.3}
                          maxZoom={1.5}
                          deleteKeyCode={["Backspace", "Delete"]}
                          colorMode="light"
                          proOptions={{ hideAttribution: true }}
                        >
                          <Background
                            variant={BackgroundVariant.Dots}
                            gap={20}
                            size={1.15}
                            color="#d7d8e4"
                          />
                          <Controls
                            showInteractive={false}
                            position="bottom-left"
                          />
                        </ReactFlow>
                      ) : (
                        <Suspense
                          fallback={
                            <div className="scene-loading">
                              <Box size={30} />
                              <span>Adding another dimension…</span>
                            </div>
                          }
                        >
                          <Scene3D
                            nodes={nodes}
                            edges={project.edges}
                            resetKey={fitVersion}
                            onSelect={setSelected}
                          />
                        </Suspense>
                      )}
                    </ConfigureContext.Provider>
                    <div className="canvas-top-note">
                      <span className="live-dot" />
                      YOUR ARCHITECTURE, AT A GLANCE
                    </div>
                    <div className="canvas-hint">
                      {view === "2d" ? (
                        <>
                          <MousePointer2 size={13} />
                          <span>
                            Drag to arrange
                            <span className="hint-separator">·</span>Connect the
                            dots
                          </span>
                        </>
                      ) : (
                        <>
                          <Box size={13} />
                          <span>
                            Drag to orbit · Scroll to zoom · Click to configure
                          </span>
                        </>
                      )}
                    </div>
                    <div className="canvas-legend">
                      <span>
                        <i className="legend-dot" />
                        Service
                      </span>
                      <span>
                        <i className="legend-line" />
                        Data flow
                      </span>
                    </div>
                    <button
                      className="mobile-add button primary"
                      onClick={() => setMobileLibrary(true)}
                    >
                      <Plus size={16} />
                      Add service
                    </button>
                  </div>
                  <div className="canvas-footnote">
                    <span>
                      <Check size={13} />A sandbox for your ideas. No cloud
                      account needed.
                    </span>
                    <button onClick={() => setPanel("help")}>
                      Canvas tips
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                </section>
              )}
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
                      <strong>{dataSize(result?.egressGB ?? 0)}</strong>{" "}
                      outbound bandwidth
                    </span>
                  </div>
                  <button
                    className="text-button"
                    aria-expanded={advanced}
                    onClick={() => setAdvanced((a) => !a)}
                  >
                    Fine-tune usage
                    <ChevronDown
                      size={13}
                      className={advanced ? "rotate" : ""}
                    />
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
                          {dataSize(result?.ingressGB ?? 0)} inbound · free
                        </strong>
                        <br />
                        Uploads go directly to storage. US East origin, US
                        viewers. Storage and downloads split equally between
                        buckets.
                      </p>
                    </div>
                  </div>
                )}
              </section>
              <div className="below-canvas">
                <span>
                  <span className="local-dot" />
                  Your ideas stay yours. Everything saves locally.
                </span>
                <button
                  className="text-button"
                  onClick={() => setPanel("pricing")}
                >
                  Understand the estimate
                  <ArrowUpRight size={13} />
                </button>
              </div>
            </div>
            <aside className="estimate-column" aria-label="Cost estimate">
              <section className="estimate-card">
                <div className="estimate-heading">
                  <span className="estimate-label">
                    <span className="live-dot" />
                    YOUR ESTIMATED COST
                  </span>
                  <Sparkles size={17} />
                </div>
                <div className="period-toggle">
                  <button
                    className={period === "monthly" ? "active" : ""}
                    aria-pressed={period === "monthly"}
                    onClick={() => setPeriod("monthly")}
                  >
                    Monthly
                  </button>
                  <button
                    className={period === "yearly" ? "active" : ""}
                    aria-pressed={period === "yearly"}
                    onClick={() => setPeriod("yearly")}
                  >
                    Yearly
                  </button>
                </div>
                <div
                  className={`estimate-number ${amount[0].length > 6 ? "large-amount" : ""}`}
                  aria-live="polite"
                >
                  {result ? (
                    <>
                      <span className="currency">$</span>
                      {Number(amount[0]).toLocaleString("en-US")}
                      <span className="cents">.{amount[1]}</span>
                    </>
                  ) : (
                    <span className="estimate-loading">
                      {pricing.isError ? "Unavailable" : "Calculating…"}
                    </span>
                  )}
                </div>
                <div className="estimate-unit">
                  USD / {period === "monthly" ? "month" : "year"}
                  <span>PAY-AS-YOU-GO</span>
                </div>
                <div className="estimate-range">
                  <span>Expected range</span>
                  <strong>
                    {range
                      ? `${money(range.low * multiplier)} – ${money(range.high * multiplier)}`
                      : "—"}
                  </strong>
                </div>
                <div className="estimate-range-track">
                  <span />
                  <i />
                </div>
                <p className="range-explanation">
                  Based on ±{w.uncertainty}% traffic variation
                  {period === "yearly" ? " · 12 equal months" : ""}
                </p>
                <div className="estimate-card-footer">
                  <span>
                    <Check size={13} />
                    No commitment. Just clarity.
                  </span>
                </div>
              </section>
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
              <section className="breakdown-card">
                <header>
                  <h2>Where it goes</h2>
                  <span>{period === "monthly" ? "/ month" : "/ year"}</span>
                </header>
                <div className="cost-bar" aria-label="Cost by category">
                  {costCategories
                    .filter((c) => c.value > 0)
                    .map((c) => (
                      <div
                        key={c.name}
                        title={`${c.name}: ${money(c.value * multiplier)}`}
                        style={{ flex: c.value, background: c.color }}
                      />
                    ))}
                </div>
                <div className="cost-legend">
                  {costCategories.map((c) => (
                    <span key={c.name}>
                      <i style={{ background: c.color }} />
                      {c.name}
                    </span>
                  ))}
                </div>
                <div className="breakdown-list">
                  {result?.items.map((i) => (
                    <button
                      key={i.id}
                      onClick={() => setSelected(i.id)}
                      className="breakdown-row"
                    >
                      <ServiceIcon kind={i.id} small />
                      <span>{services[i.id].short}</span>
                      <strong>{money(i.total * multiplier)}</strong>
                    </button>
                  ))}
                  {result?.items.length === 0 && (
                    <p className="empty-breakdown">
                      A blank canvas, a fresh start.
                      <br />
                      Add a service to see its cost.
                    </p>
                  )}
                </div>
                <div className="total-row">
                  <span>Estimated total</span>
                  <strong>
                    {result ? money(result.total * multiplier) : "—"}
                  </strong>
                </div>
                <label className="free-tier-toggle">
                  <input
                    type="checkbox"
                    checked={w.freeTier}
                    onChange={(e) => changeUsage("freeTier", e.target.checked)}
                  />
                  <span className="toggle-track" />
                  <span>Include eligible free allowances</span>
                  <CircleHelp size={13} aria-hidden="true" />
                </label>
              </section>
              <div className="insight-card">
                <span className="insight-icon">
                  <Lightbulb size={19} />
                </span>
                <div>
                  <strong>A little cloud wisdom</strong>
                  <p>
                    {result?.cached
                      ? `Your ${w.cacheHit}% cache hit rate reduces S3 reads. S3 → CloudFront transfer is free; viewer delivery is billed separately.`
                      : project.nodes.some((n) => n.id === "r2")
                        ? "R2 has no egress fees. Storage and operations still count, so downloads are only part of the picture."
                        : "Connect CloudFront → S3 to model cached delivery and compare it with direct S3 downloads."}
                  </p>
                  <button onClick={() => setPanel("pricing")}>
                    See the assumptions
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
              <button
                className="button export-button"
                disabled={!result}
                onClick={exportEstimate}
              >
                <Download size={16} />
                Export estimate
                <ArrowUpRight size={15} />
              </button>
              <button
                className="save-stack-button"
                onClick={() =>
                  downloadFile(
                    "cost-viz-stack.json",
                    JSON.stringify(project, null, 2),
                    "application/json",
                  )
                }
              >
                Download stack JSON
                <ArrowDown size={12} />
              </button>
              <p className="estimate-disclaimer">
                A planning estimate, not a provider quote.
                <br />
                Taxes and additional infrastructure excluded.
              </p>
            </aside>
          </div>
        </main>
      </div>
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
          <p className="modal-description">
            Pick a starting point, then make it your own. Loading a template
            replaces your current canvas; download its JSON to keep a copy.
          </p>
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
                className={`template-card ${pendingTemplate === t.id ? "chosen" : ""}`}
                onClick={() => setPendingTemplate(t.id)}
                aria-pressed={pendingTemplate === t.id}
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
                  {pendingTemplate === t.id ? "Selected" : "Choose template"}
                  {pendingTemplate === t.id ? (
                    <Check size={15} />
                  ) : (
                    <ArrowUpRight size={15} />
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="modal-actions">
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
            <span>US East (N. Virginia) · US delivery · USD</span>
            <span>Snapshot: {pricing.data?.checkedAt ?? "loading"}</span>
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
                  EKS standard-support control plane, worker nodes, and disks at
                  730 hours/month.
                </li>
              </ul>
            </section>
            <section>
              <h3>How usage is allocated</h3>
              <ul>
                <li>
                  One instance of each service. Storage and downloads split
                  equally between S3 and R2 when both are present.
                </li>
                <li>
                  Each Lambda or Workers service receives the full API volume.
                  Other connections describe architecture; they do not change
                  billing.
                </li>
                <li>
                  Upload count × file size estimates free ingress. Downloads are
                  response data; other API response bandwidth is excluded.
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
                  PostgreSQL hosting and disks are illustrative custom rates.
                  Click its settings to use your host’s quote.
                </li>
                <li>
                  EKS worker and disk rates are editable assumptions, not a
                  priced instance selection. No capacity or autoscaling
                  guarantee.
                </li>
                <li>
                  R2 uses the announced $0.0185/GB-month rate for new
                  subscriptions from January 1, 2027, with billable-unit
                  rounding.
                </li>
                <li>
                  Free allowances assume unused eligibility for a single
                  account. Workers’ $5 paid plan always includes its plan
                  quotas.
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
                  NAT gateways, load balancers, API Gateway, logs, backups,
                  public IPv4, cross-region and cross-zone transfer.
                </li>
                <li>
                  Database I/O, burst CPU credits, Kubernetes extended support,
                  and EKS Auto Mode.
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
                Monthly payload estimates. Upload ingress is free in this model.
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
                  Drag a service from the library or click to add it. Each
                  service can be added once. On smaller screens, use “Add
                  service”.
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
                  Adjust users, downloads, and file sizes. Open “Fine-tune
                  usage” for storage, requests, caching, and traffic variation.
                  Use a service’s settings for compute and hosting rates.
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
        <Modal
          title="Connect the right dots."
          eyebrow="SERVICE CONNECTIONS"
          onClose={() => setPanel(null)}
        >
          <p className="modal-description">
            Add or remove connections here, or draw them on the canvas.
            CloudFront → S3 activates cached delivery.
          </p>
          <form
            className="connection-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const source = String(data.get("source")),
                target = String(data.get("target"));
              if (source === target) {
                setNotice("Choose two different services.");
                return;
              }
              if (
                project.edges.some(
                  (edge) => edge.source === source && edge.target === target,
                )
              ) {
                setNotice("These services are already connected.");
                return;
              }
              connect({
                source,
                target,
                sourceHandle: null,
                targetHandle: null,
              });
              setNotice("Services connected.");
            }}
          >
            <label>
              From
              <select name="source" aria-label="Connection source">
                {project.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {services[n.data.kind].name}
                  </option>
                ))}
              </select>
            </label>
            <ArrowRight size={16} />
            <label>
              To
              <select name="target" aria-label="Connection destination">
                {project.nodes
                  .filter((n) => n.id !== "users")
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {services[n.data.kind].name}
                    </option>
                  ))}
              </select>
            </label>
            <button
              className="button primary"
              disabled={project.nodes.length < 2}
              type="submit"
            >
              <Plus size={15} />
              Connect
            </button>
          </form>
          <div className="connection-list">
            {project.edges.length === 0 && (
              <p>No connections yet. A good place to start.</p>
            )}
            {project.edges.map((edge) => (
              <div key={edge.id}>
                <span>{services[edge.source as Kind].short}</span>
                <ArrowRight size={13} />
                <span>{services[edge.target as Kind].short}</span>
                <button
                  className="icon-button"
                  aria-label={`Disconnect ${services[edge.source as Kind].name} from ${services[edge.target as Kind].name}`}
                  onClick={() =>
                    setProject((p) => ({
                      ...p,
                      edges: p.edges.filter((item) => item.id !== edge.id),
                    }))
                  }
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {selectedNode && selected && selected !== "users" && (
        <Modal
          title={services[selected].name}
          eyebrow="A CLOSER LOOK"
          onClose={() => setSelected(null)}
        >
          <div className="service-config-summary">
            <ServiceIcon kind={selected} />
            <div>
              <strong>
                {result
                  ? money(
                      result.items.find((i) => i.id === selected)?.total ?? 0,
                    )
                  : "—"}
                <small> / month</small>
              </strong>
              <p>{result?.items.find((i) => i.id === selected)?.detail}</p>
            </div>
          </div>
          {(["s3", "r2", "cloudfront"] as Kind[]).includes(selected) ? (
            <div className="config-info">
              <p>
                {selected === "cloudfront"
                  ? "Connect this service to S3 (CloudFront → S3) to apply cache hits and model CDN delivery. The cache hit rate changes origin reads, not viewer bandwidth."
                  : selected === "r2"
                    ? "Zero egress fees, with storage and operation charges. If S3 is also present, total storage and downloads are split equally between the two."
                    : "S3 Standard storage and read/write operations. Without CloudFront, direct internet egress applies. With R2 present, workload is split equally."}
              </p>
              <button
                className="button secondary"
                onClick={() => {
                  setSelected(null);
                  setAdvanced(true);
                  document.getElementById("usage-title")?.scrollIntoView({
                    behavior: window.matchMedia(
                      "(prefers-reduced-motion: reduce)",
                    ).matches
                      ? "auto"
                      : "smooth",
                    block: "center",
                  });
                }}
              >
                <SlidersHorizontal size={15} />
                Adjust shared usage
              </button>
            </div>
          ) : (
            <div className="config-fields">
              {(selected === "lambda"
                ? [
                    ["memoryMB", "Memory", "MB"],
                    ["durationMs", "Average duration", "ms"],
                  ]
                : selected === "workers"
                  ? [["cpuMs", "CPU time per request", "ms"]]
                  : selected === "postgres"
                    ? [
                        ["hourlyRate", "Host hourly rate", "USD / hour"],
                        ["diskGB", "Database disk", "GB"],
                        ["diskRate", "Disk monthly rate", "USD / GB"],
                      ]
                    : [
                        ["nodeCount", "Worker nodes", "nodes"],
                        ["nodeHourly", "Rate per worker", "USD / hour"],
                        ["diskGB", "Disk per worker", "GB"],
                        ["diskRate", "Disk monthly rate", "USD / GB"],
                      ]
              ).map(([key, label, unit]) => {
                const field = key as keyof ServiceConfig;
                const [min, max, step] = configLimits[field];
                return (
                  <label className="config-field" key={field}>
                    <span>{label}</span>
                    <div>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        defaultValue={selectedNode.data.config[field]}
                        onBlur={(e) => {
                          if (
                            !e.target.validity.valid ||
                            e.target.value === ""
                          ) {
                            e.target.value = String(
                              selectedNode.data.config[field],
                            );
                            setNotice(
                              `Use a value from ${min} to ${max}, in steps of ${step}.`,
                            );
                          }
                        }}
                        onChange={(e) => {
                          const value = e.target.valueAsNumber;
                          if (
                            !e.target.validity.valid ||
                            !Number.isFinite(value) ||
                            value < min ||
                            value > max ||
                            (field === "nodeCount" && !Number.isInteger(value))
                          )
                            return;
                          setProject((p) => ({
                            ...p,
                            nodes: p.nodes.map((n) =>
                              n.id === selected
                                ? {
                                    ...n,
                                    data: {
                                      ...n.data,
                                      config: {
                                        ...n.data.config,
                                        [field]: value,
                                      },
                                    },
                                  }
                                : n,
                            ),
                          }));
                        }}
                      />
                      <span>{unit}</span>
                    </div>
                  </label>
                );
              })}
              {selected === "eks" && (
                <p className="config-caption">
                  Includes a $0.10/hour EKS control plane plus your workers and
                  disks, running 730 hours/month. Worker pricing is an editable
                  assumption.
                </p>
              )}
              {selected === "postgres" && (
                <p className="config-caption">
                  Use your provider’s rates. Starting values are illustrative
                  hosting assumptions, not a managed PostgreSQL quote.
                </p>
              )}
            </div>
          )}
          <div className="service-line-items">
            {result?.items
              .filter((i) => i.id === selected)
              .map((i) => (
                <div key={i.id}>
                  {[
                    { label: "Storage", value: i.storage },
                    { label: "Requests", value: i.requests },
                    { label: "Compute & infrastructure", value: i.compute },
                    { label: "Outbound bandwidth", value: i.bandwidth },
                  ].map((c) => (
                    <p key={c.label}>
                      <span>{c.label}</span>
                      <strong>{money(c.value)}</strong>
                    </p>
                  ))}
                </div>
              ))}
          </div>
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
        </Modal>
      )}
    </div>
  );
}
