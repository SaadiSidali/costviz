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
  estimate,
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
import { SelectField, ToggleField } from "./SettingsField";
import AITaskComparison from "./AITaskComparison";
import { needsPubSubUsage, replacementKinds, stackAlternatives } from "./stack-alternatives";
import type { ReplacementHosting, StackAlternative } from "./stack-alternatives";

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
  resetKey,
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
  resetKey: number;
}) {
  const [initial] = useState(restoreComparisons);
  const [sameTask, setSameTask] = useState(false);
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
  const [left, setLeft] = useState("current");
  const [right, setRight] = useState("");
  const [sourceId, setSourceId] = useState("all");
  const [hosting, setHosting] = useState<ReplacementHosting>("all");
  useEffect(() => {
    setLeft("current"); setRight(""); setSourceId("all"); setHosting("all"); setSameTask(false);
  }, [resetKey]);
  const activeSource = current.nodes.some((n) => n.id === sourceId) ? sourceId : "all";
  const alternatives = useMemo(() => stackAlternatives(current, rates, activeSource, hosting), [current, rates, activeSource, hosting]);
  const options: StackAlternative[] = [
    { id: "current", project: current, description: "Your current canvas, with its actual service plans and settings.", incomplete: needsPubSubUsage(current) },
    ...alternatives,
    ...snapshots.map((snapshot) => ({ ...snapshot, incomplete: needsPubSubUsage({ ...snapshot.project, workload: current.workload }), description: "Saved architecture · selected explicitly · shared usage applied" })),
  ];
  const a = options.find((o) => o.id === left) ?? options[0];
  const b = options.find((o) => o.id === right) ?? alternatives[0] ?? options[0];
  const incomplete = !!a.incomplete || !!b.incomplete;
  const comparison = rates ? compareStacks(a.project, b.project, current.workload, rates) : null;
  const baseline = rates ? estimate(current, rates).total : undefined;
  const cheaperCount = alternatives.filter((o) => !o.incomplete && o.total !== undefined && baseline !== undefined && Math.round(o.total * 100) < Math.round(baseline * 100)).length;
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
      ["Estimate status", a.incomplete ? "Partial · usage data missing" : "Modeled inputs", b.incomplete ? "Partial · usage data missing" : "Modeled inputs"],
      ["Alternative notes", a.description, b.description],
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
            Detected your current services. Suggestions replace one service or database family while keeping the rest of your stack.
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
      <div className="comparison-filters">
        <SelectField label="Service to compare" value={activeSource}
          options={[
            { value: "all", label: "All detected services" },
            ...current.nodes.filter((n) => replacementKinds(n).length > 1).map((n) => ({ value: n.id, label: nodeLabel(n), description: services[n.data.kind].name })),
          ]}
          onChange={(value) => { setSourceId(value); setRight(""); }} />
        <SelectField label="Replacement hosting" value={hosting}
          options={[
            { value: "all", label: "Managed and self-hosted" },
            { value: "managed", label: "Managed services" },
            { value: "self-hosted", label: "Self-hosted services" },
          ]}
          onChange={(value) => { setHosting(value as ReplacementHosting); setRight(""); }} />
      </div>
      <p className="settings-hint" role="status">
        {alternatives.length ? `${alternatives.length} relevant alternatives · ${cheaperCount} lower-cost estimate${cheaperCount === 1 ? "" : "s"} at this usage. ${alternatives.some((o) => !o.incomplete) ? "Lowest complete estimate selected automatically." : "Usage data is needed to rank savings."}` : "No matched alternatives for these services and this hosting choice. Unsupported roles are omitted."}
      </p>
      <div className="comparison-grid">
        {(alternatives.length || snapshots.length ? [a, b] : [a]).map((option, index) => {
          const item = comparison?.results[index];
          const cheaper = !incomplete && comparison?.cheaper === index;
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
                  options={options.map((o) => ({
                    value: o.id,
                    label: `${o.id === "current" ? "Current builder: " : ""}${o.project.name || "Untitled stack"}${o.id.startsWith("saved:") ? " (saved)" : ""}`,
                    description: o.sourceId ? `For ${nodeLabel(current.nodes.find((n) => n.id === o.sourceId)!)} · ${o.incomplete ? "needs usage inputs" : "full-stack estimate; migration notes below"}` : o.description,
                    group: o.id === "current" ? "Your current stack" : o.id.startsWith("saved:") ? "Saved architectures" : "Detected alternatives · lowest estimate first",
                    icon: (
                      <ServiceIcon
                        kind={
                          o.project.nodes.find((n) => n.data.kind !== "users")
                            ?.data.kind ?? "users"
                        }
                        small
                      />
                    ),
                    meta: (o.incomplete ? "Needs usage data · " : o.total !== undefined ? `${money(o.total * multiplier)} / ${unit} · ` : "") + [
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
                {option.incomplete && <small>Partial estimate · usage data missing</small>}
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
      {(alternatives.length > 0 || snapshots.length > 0) && <div className="comparison-result" aria-live="polite">
        <span className="comparison-result-icon">
          <GitCompareArrows size={21} />
        </span>
        <div>
          {incomplete ? (
            <><strong>Complete the missing usage before judging savings.</strong><p>A partial estimate is not ranked as a cheaper replacement.</p></>
          ) : comparison ? (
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
      </div>}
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
          disabled={!comparison || (!alternatives.length && !snapshots.length)}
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
                    if (left === snapshot.id) setLeft("current");
                    if (right === snapshot.id) setRight("");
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
          Suggestions are built only from services on your canvas. Other plans, identities and usage are retained; a dedicated S3/CloudFront path may become direct delivery.
          Saved architectures remain available for explicit selection. Compatibility, sizing, operational work and network access require review; a lower estimate does not establish equivalent features or performance.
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
