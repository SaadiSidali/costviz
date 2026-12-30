import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  Download,
  GitCompareArrows,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  compareStacks,
  compact,
  dataSize,
  makeDeliveryProject,
  makeProject,
  makeLLMProject,
  serviceIds,
  money,
  number,
  parseComparisons,
  parseProject,
} from "./model";
import type { Project, Rates, SavedComparison } from "./model";
import { nodeLabel } from "./billing";
import { ServiceIcon } from "./ServiceIcon";
import ManagementBadge from "./ManagementBadge";
import { managementLabels, services } from "./catalog";
import RichSelect from "./RichSelect";
import { ToggleField } from "./SettingsField";
import AITaskComparison from "./AITaskComparison";
import { breakdownComparisons } from "./system-design-templates";

const COMPARISONS_KEY = "costviz:comparisons:v1";
const categoryRows = [
  { label: "Storage", key: "storage", color: "#b49aeb" },
  { label: "Requests", key: "requests", color: "#e8bd82" },
  { label: "Compute", key: "compute", color: "#7e70db" },
  { label: "AI tokens", key: "ai", color: "#6198cf" },
  { label: "Bandwidth", key: "bandwidth", color: "#a9c8b2" },
] as const;
function restoreComparisons() {
  try {
    const raw = localStorage.getItem(COMPARISONS_KEY);
    if (!raw) return { items: [] as SavedComparison[], warning: "" };
    try {
      return { items: parseComparisons(JSON.parse(raw)), warning: "" };
    } catch {
      localStorage.setItem("costviz:comparisons:recovery", raw);
      return {
        items: [] as SavedComparison[],
        warning:
          "Saved comparisons could not be restored. Their original data is backed up in this browser.",
      };
    }
  } catch {
    return {
      items: [] as SavedComparison[],
      warning:
        "Browser storage is unavailable. Saved comparisons will last for this session only.",
    };
  }
}

export default function Comparison({
  current,
  rates,
  error,
  onRetry,
  period,
  onPeriodChange,
  onNotice,
  onDownload,
  onBuild,
  onFreeTierChange,
  onAdjustUsage,
}: {
  current: Project;
  rates?: Rates;
  error?: string;
  onRetry: () => void;
  period: "monthly" | "yearly";
  onPeriodChange: (period: "monthly" | "yearly") => void;
  onNotice: (message: string) => void;
  onDownload: (name: string, content: string, type: string) => void;
  onBuild: () => void;
  onFreeTierChange: (value: boolean) => void;
  onAdjustUsage: () => void;
}) {
  const [initial] = useState(restoreComparisons);
  const [sameTask, setSameTask] = useState(() => {
    try {
      return localStorage.getItem("costviz:comparison-mode") === "task";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(
        "costviz:comparison-mode",
        sameTask ? "task" : "stacks",
      );
    } catch {
      /* Mode remains available for this session. */
    }
  }, [sameTask]);
  const [snapshots, setSnapshots] = useState(initial.items);
  const [left, setLeft] = useState("s3-cdn");
  const [right, setRight] = useState("r2");
  const presets = useMemo(
    () => [
      {
        id: "s3-cdn",
        project: makeDeliveryProject("s3-cdn"),
        description: "Storage & delivery · cached AWS origin",
      },
      {
        id: "r2",
        project: makeDeliveryProject("r2"),
        description: "Storage & delivery · zero egress fees",
      },
      {
        id: "s3-direct",
        project: makeDeliveryProject("s3-direct"),
        description: "Storage & delivery · direct internet downloads",
      },
      {
        id: "azureblob",
        project: makeDeliveryProject("azureblob"),
        description: "Storage & delivery · Azure hot LRS planning estimate",
      },
      {
        id: "gcs",
        project: makeDeliveryProject("gcs"),
        description: "Storage & delivery · Google regional planning estimate",
      },
      {
        id: "hetznerobject",
        project: makeDeliveryProject("hetznerobject"),
        description: "Managed storage · base + included usage planning budget",
      },
      {
        id: "contaboobject",
        project: makeDeliveryProject("contaboobject"),
        description: "Managed storage · transfer-included planning budget",
      },
      {
        id: "aws",
        project: { ...makeProject("aws"), name: "AWS starter" },
        description: "CloudFront + S3 + Lambda + PostgreSQL",
      },
      {
        id: "edge",
        project: { ...makeProject("edge"), name: "Cloudflare edge" },
        description: "Workers Paid + R2",
      },
      {
        id: "kubernetes",
        project: makeProject("kubernetes"),
        description: "EKS + PostgreSQL + S3",
      },
      ...breakdownComparisons(),
      ...serviceIds
        .filter((kind) => services[kind].billing === "llm")
        .flatMap((kind) =>
          services[kind].plans.map((plan) => ({
            id: `llm:${kind}:${plan.id}`,
            project: makeLLMProject(kind, plan.id),
            description: `LLM token budget · ${plan.note}`,
          })),
        ),
    ],
    [],
  );
  const options = [
    ...presets,
    {
      id: "current",
      project: current,
      description: "Live from your stack builder",
    },
    ...snapshots.map((snapshot) => ({
      ...snapshot,
      description: "Saved architecture · shared usage applied",
    })),
  ];
  const a = options.find((option) => option.id === left) ?? options[0];
  const b = options.find((option) => option.id === right) ?? options[1];
  const comparison = rates
    ? compareStacks(a.project, b.project, current.workload, rates)
    : null;
  const multiplier = period === "yearly" ? 12 : 1;
  const unit = period === "yearly" ? "year" : "month";
  const w = current.workload;
  function updateSnapshots(items: SavedComparison[]) {
    setSnapshots(items);
    try {
      localStorage.setItem(COMPARISONS_KEY, JSON.stringify(items));
      return true;
    } catch {
      onNotice(
        "Comparison updated for this session. Browser storage could not save it; download your stack to keep a copy.",
      );
      return false;
    }
  }
  function saveCurrent() {
    const snapshot = {
      id: `saved:${crypto.randomUUID()}`,
      project: parseProject(current),
    };
    const saved = updateSnapshots([...snapshots, snapshot]);
    setRight(snapshot.id);
    if (saved)
      onNotice(
        `Saved “${snapshot.project.name || "Untitled stack"}” for comparison. Keep editing the builder to try another version.`,
      );
  }
  function exportComparison() {
    if (!comparison || !rates) return;
    const [first, second] = comparison.results;
    const rows: (string | number)[][] = [
      ["Metric", `Stack A: ${a.project.name}`, `Stack B: ${b.project.name}`],
      ["Billing period", period, period],
      ...categoryRows.map((row) => [
        row.label + " USD / " + unit,
        ...comparison.results.map(
          (r) =>
            r.estimate.items.reduce((total, item) => total + item[row.key], 0) *
            multiplier,
        ),
      ]),
      [
        "Total USD / " + unit,
        first.estimate.total * multiplier,
        second.estimate.total * multiplier,
      ],
      [
        "Low scenario USD",
        first.range.low * multiplier,
        second.range.low * multiplier,
      ],
      [
        "High scenario USD",
        first.range.high * multiplier,
        second.range.high * multiplier,
      ],
      ["Monthly users", w.users, w.users],
      ["Downloads per user", w.downloads, w.downloads],
      ["File size MiB", w.fileMB, w.fileMB],
      ["Object storage GiB", w.storageGB, w.storageGB],
      ["API requests per user", w.requests, w.requests],
      ["Upload operations", w.uploads, w.uploads],
      ["Cache hit percent", w.cacheHit, w.cacheHit],
      ...[
        "llmCalls",
        "inputTokens",
        "outputTokens",
        "cacheReadPercent",
        "cacheWritePercent",
      ].map((key) => [
        key,
        String(w[key as keyof typeof w]),
        String(w[key as keyof typeof w]),
      ]),
      ["Traffic variation percent", w.uncertainty, w.uncertainty],
      ["Eligible free allowances", String(w.freeTier), String(w.freeTier)],
      ["Pricing snapshot", rates.checkedAt, rates.checkedAt],
      ["Region", rates.region, rates.region],
      [
        "Service configuration",
        JSON.stringify(
          first.project.nodes.map((n) => ({
            service: n.data.kind,
            operatingModel:
              n.data.kind === "users"
                ? "Audience"
                : managementLabels[services[n.data.kind].management],
            config: n.data.config,
            database: n.data.database,
            instance: n.id,
            deployment: n.data.profile,
          })),
        ),
        JSON.stringify(
          second.project.nodes.map((n) => ({
            service: n.data.kind,
            operatingModel:
              n.data.kind === "users"
                ? "Audience"
                : managementLabels[services[n.data.kind].management],
            config: n.data.config,
            database: n.data.database,
            instance: n.id,
            deployment: n.data.profile,
          })),
        ),
      ],
      [
        "Backend network connections",
        JSON.stringify(first.project.edges),
        JSON.stringify(second.project.edges),
      ],
      [
        "Assumptions",
        "Each alternative gets the full shared workload and its own eligible allowances. Not deployed together. Shared-account quotas, taxes and additional infrastructure excluded.",
        "Same assumptions; yearly costs project 12 equal months.",
      ],
    ];
    onDownload(
      "cost-viz-comparison.csv",
      rows
        .map((row) =>
          row
            .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
            .join(","),
        )
        .join("\r\n"),
      "text/csv;charset=utf-8",
    );
  }
  const modeSwitch = (
    <div
      className="comparison-period comparison-mode"
      aria-label="Comparison mode"
    >
      <button
        className={!sameTask ? "active" : ""}
        aria-pressed={!sameTask}
        onClick={() => setSameTask(false)}
      >
        Compare stacks
      </button>
      <button
        className={sameTask ? "active" : ""}
        aria-pressed={sameTask}
        onClick={() => setSameTask(true)}
      >
        Same AI task
      </button>
    </div>
  );
  if (sameTask)
    return (
      <>
        {modeSwitch}
        <AITaskComparison
          rates={rates}
          error={error}
          onRetry={onRetry}
          onDownload={onDownload}
        />
      </>
    );
  return (
    <section className="comparison" aria-labelledby="comparison-title">
      {modeSwitch}
      <header className="comparison-heading">
        <div>
          <span className="eyebrow">
            <GitCompareArrows size={13} />A FAIR COMPARISON
          </span>
          <h2 id="comparison-title">Same usage. Different possibilities.</h2>
          <p>
            One workload for both stacks. Change the usage controls and watch
            the difference.
          </p>
        </div>
        <div
          className="comparison-period"
          aria-label="Comparison billing period"
        >
          {(["monthly", "yearly"] as const).map((value) => (
            <button
              key={value}
              className={period === value ? "active" : ""}
              aria-pressed={period === value}
              onClick={() => onPeriodChange(value)}
            >
              {value === "monthly" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      </header>
      <div className="comparison-workload">
        <span className="shared-workload">
          <ShieldCheck size={15} />
          Shared workload
        </span>
        <span>
          <strong>{compact(w.users)}</strong> users
        </span>
        <span>
          <strong>{compact(w.users * w.downloads)}</strong> downloads / mo
        </span>
        <span>
          <strong>{dataSize(w.storageGB)}</strong> stored
        </span>
        <span>
          <strong>{dataSize((w.users * w.downloads * w.fileMB) / 1024)}</strong>{" "}
          delivered
        </span>
        <button className="comparison-adjust-usage" onClick={onAdjustUsage}>
          Adjust usage
          <ArrowDown size={12} />
        </button>
        <span>
          <strong>{compact(w.users * w.llmCalls)}</strong> LLM calls / mo ·{" "}
          {compact(w.inputTokens)} in / {compact(w.outputTokens)} out per call ·{" "}
          {w.cacheReadPercent}% cached · {w.cacheWritePercent}% writes
        </span>
      </div>
      {error && (
        <div className="pricing-error" role="alert">
          <p>{error}</p>
          <button className="button secondary" onClick={onRetry}>
            Retry pricing
          </button>
        </div>
      )}
      <div className="comparison-grid">
        {[a, b].map((option, index) => {
          const item = comparison?.results[index];
          const cheaper = comparison?.cheaper === index;
          const ids = option.project.nodes
            .filter((n) => n.data.kind !== "users")
            .map((n) => n.id);
          const findNode = (id: string) =>
            option.project.nodes.find((n) => n.id === id)!;
          return (
            <article
              key={index}
              className={`comparison-card ${cheaper ? "lower-estimate" : ""}`}
              aria-label={`Stack ${index === 0 ? "A" : "B"}: ${option.project.name}`}
            >
              <div className="comparison-card-top">
                <span>STACK {index === 0 ? "A" : "B"}</span>
                {cheaper && (
                  <span className="cheaper-badge">
                    <Check size={12} />
                    Lower estimate
                  </span>
                )}
              </div>
              <div className="comparison-select">
                <RichSelect
                  label={`Stack ${index === 0 ? "A" : "B"} architecture`}
                  value={option.id}
                  onChange={(value) =>
                    (index === 0 ? setLeft : setRight)(value)
                  }
                  options={options.map((o, i) => ({
                    value: o.id,
                    label: `${o.id === "current" ? "Current builder: " : ""}${o.project.name || "Untitled stack"}${o.id.startsWith("saved:") ? " (saved)" : ""}`,
                    description: o.description,
                    group: o.id.startsWith("llm:")
                      ? "AI & LLM"
                      : i < 7
                        ? "Storage & delivery"
                        : i < 10
                          ? "Full stacks"
                          : "Your architectures",
                    icon: (
                      <ServiceIcon
                        kind={
                          o.project.nodes.find((n) => n.data.kind !== "users")
                            ?.data.kind ?? "users"
                        }
                        small
                      />
                    ),
                    meta: [
                      ...new Set(
                        o.project.nodes
                          .filter((n) => n.data.kind !== "users")
                          .map(
                            (n) =>
                              managementLabels[
                                services[n.data.kind].management
                              ],
                          ),
                      ),
                    ].join(" · "),
                  }))}
                />
              </div>
              <p className="comparison-description">{option.description}</p>
              <div className="comparison-service-icons">
                {ids.map((id) => (
                  <span key={id} title={nodeLabel(findNode(id))}>
                    <ServiceIcon kind={findNode(id).data.kind} />
                  </span>
                ))}
                {ids.length === 0 && (
                  <span className="comparison-empty">No billable services</span>
                )}
              </div>
              <div className="comparison-price">
                {item
                  ? money(item.estimate.total * multiplier)
                  : error
                    ? "Unavailable"
                    : "Loading…"}
                <span>USD / {unit}</span>
              </div>
              <div className="comparison-range">
                <span>Expected range</span>
                <strong>
                  {item
                    ? `${money(item.range.low * multiplier)} – ${money(item.range.high * multiplier)}`
                    : "—"}
                </strong>
              </div>
              <div className="comparison-category-list">
                {categoryRows.map((row) => (
                  <div key={row.key}>
                    <span>
                      <i style={{ background: row.color }} />
                      {row.label}
                    </span>
                    <strong>
                      {item
                        ? money(
                            item.estimate.items.reduce(
                              (total, cost) => total + cost[row.key],
                              0,
                            ) * multiplier,
                          )
                        : "—"}
                    </strong>
                  </div>
                ))}
              </div>
              <details className="comparison-services">
                <summary>
                  Services included <span>{ids.length}</span>
                </summary>
                <div>
                  {ids.map((id) => (
                    <div key={id}>
                      <ServiceIcon kind={findNode(id).data.kind} small />
                      <span className="comparison-instance-info">
                        {nodeLabel(findNode(id))}
                        <ManagementBadge kind={findNode(id).data.kind} />
                      </span>
                      <strong>
                        {item
                          ? money(
                              (item.estimate.items.find(
                                (cost) => cost.id === id,
                              )?.total ?? 0) * multiplier,
                            )
                          : "—"}
                      </strong>
                    </div>
                  ))}
                </div>
              </details>
            </article>
          );
        })}
      </div>
      <div className="comparison-result" aria-live="polite">
        <span className="comparison-result-icon">
          <GitCompareArrows size={21} />
        </span>
        <div>
          {comparison ? (
            comparison.cheaper === null ? (
              <>
                <strong>Same estimated cost at this usage.</strong>
                <p>
                  Choose different architectures or adjust the shared workload
                  to explore the trade-offs.
                </p>
              </>
            ) : (
              <>
                <strong>
                  {comparison.results[comparison.cheaper].project.name ||
                    "Untitled stack"}{" "}
                  is{" "}
                  <span>
                    {money(comparison.savings * multiplier)} / {unit} less
                  </span>
                </strong>
                <p>
                  {number(comparison.percent)}% lower than the other stack’s
                  central estimate · ±{w.uncertainty}% traffic scenarios
                  {period === "yearly" ? " · 12 equal months" : ""}
                </p>
              </>
            )
          ) : (
            <>
              <strong>
                {error
                  ? "Pricing is unavailable."
                  : "Calculating the comparison…"}
              </strong>
              <p>
                {error
                  ? "Retry pricing to compare these stacks."
                  : "Both alternatives use the same pricing snapshot."}
              </p>
            </>
          )}
        </div>
      </div>
      <div className="comparison-actions">
        <ToggleField
          label="Include eligible free allowances"
          checked={w.freeTier}
          onChange={onFreeTierChange}
        />
        <button className="button secondary" onClick={saveCurrent}>
          <Plus size={15} />
          Save current builder for comparison
        </button>
        <button
          className="button secondary"
          onClick={exportComparison}
          disabled={!comparison}
        >
          <Download size={15} />
          Export comparison
        </button>
      </div>
      {snapshots.length > 0 && (
        <div className="saved-comparisons">
          <span>YOUR SAVED ARCHITECTURES</span>
          <div>
            {snapshots.map((snapshot) => (
              <div className="saved-comparison" key={snapshot.id}>
                <span title={snapshot.project.name}>
                  {snapshot.project.name || "Untitled stack"}
                </span>
                <button
                  aria-label={`Remove saved stack ${snapshot.project.name || "Untitled stack"}`}
                  onClick={() => {
                    updateSnapshots(
                      snapshots.filter((item) => item.id !== snapshot.id),
                    );
                    if (left === snapshot.id) setLeft("s3-cdn");
                    if (right === snapshot.id) setRight("r2");
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="comparison-note">
        <p>
          <strong>Alternatives, not combined deployments.</strong> Each stack
          receives the full workload and its own eligible free allowances.
          Storage-only presets exclude compute and databases. Saved
          architectures keep their service settings but always use the current
          sliders. The lower estimate is not a performance comparison or a
          guarantee.
        </p>
        <button className="text-button" onClick={onBuild}>
          Edit your stack
          <ArrowRight size={13} />
        </button>
      </div>
      {initial.warning && (
        <p className="comparison-storage-warning" role="status">
          {initial.warning}
        </p>
      )}
    </section>
  );
}
