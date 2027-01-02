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
import { lazy, useEffect, useMemo, useState } from "react";
import { managementLabels, rateLabels, Service, services } from "../../config/catalog";
import {
  hostingOptions,
  keepOptions,
  sourceOptions,
} from "../../config/comparison";
import { categoryRows, categoryTotal } from "../../config/cost-categories";
import {
  ComparisonId,
  comparisonMode,
  DatabaseRole,
  Field,
  Filter,
  ManagementMode,
  Period,
  periodMonths,
  ProjectLimits,
  StorageKey,
} from "../../config/values";
import type { Project, Rates, SavedComparison } from "../../models/model";
import {
  compareStacks,
  estimate,
  parseComparisons,
  parseProject,
} from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { downloadFile } from "../../utils/downloads";
import { compact, dataSize, money, number } from "../../utils/format";
import { aiPromptTokens } from "../../utils/ai/llm";
import { nodeLabel, unitRates } from "../../utils/pricing/billing";
import type {
  ReplacementHosting,
  StackAlternative,
} from "../../utils/pricing/stack-alternatives";
import {
  combineAlternatives,
  comparisonUsageIssues,
  needsPubSubUsage,
  stackAlternatives,
} from "../../utils/pricing/stack-alternatives";
import BreakEven from "./BreakEven";
import BillingPeriod from "../billing/BillingPeriod";
import PricingError from "../billing/PricingError";
import ManagementBadge from "../services/ManagementBadge";
import { ServiceIcon } from "../services/ServiceIcon";
import FeatureBoundary from "../shared/FeatureBoundary";
import RichSelect from "../shared/RichSelect";
import { SelectField, ToggleField } from "../shared/SettingsField";

const AITaskComparison = lazy(() => import("./AITaskComparison"));
function restoreComparisons() {
  try {
    const raw = localStorage.getItem(StorageKey.comparisons);
    if (!raw) return { items: [] as SavedComparison[], warning: "" };
    try {
      return { items: parseComparisons(JSON.parse(raw)), warning: "" };
    } catch {
      localStorage.setItem(StorageKey.comparisonRecovery, raw);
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

type ComparisonProps = {
  current: Project;
  rates?: Rates;
  onBuild: () => void;
  onApply: (project: Project) => void;
  onConnections: () => void;
  onAdjustUsage: () => void;
  resetKey: number;
  open: boolean;
};

function matchesHosting(choice: StackAlternative, hosting: ReplacementHosting) {
  return hosting === Filter.all || (hosting === ManagementMode.selfHosted) ===
    (services[choice.targetKind!].management === ManagementMode.selfHosted);
}

// stackAlternatives returns complete options in ascending whole-stack cost order.
export function cheapestSwaps(choices: StackAlternative[], source: string, hosting: ReplacementHosting) {
  return choices.filter(choice => !choice.incomplete && choice.total !== undefined &&
    (source === Filter.all || choice.sourceId === source) && matchesHosting(choice, hosting)).slice(0, 3);
}

export function captureUnits(project: Project, rates: Rates) {
  return Object.fromEntries(project.nodes.filter(n => n.id !== "users").map(node => [
    node.id, unitRates(node, rates, aiPromptTokens(node, project.workload)),
  ]));
}

export function billVariance(monthly: number, actual: number) {
  const base = Math.round(monthly * 100);
  const delta = Math.round(actual * 100) - base;
  if (!delta) return "Matches the original estimate";
  return money(Math.abs(delta) / 100) + (base ? " (" + (100 * Math.abs(delta) / base).toFixed(1) + "%)" : "") +
    (delta > 0 ? " above" : " below") + " the original estimate";
}

export default function Comparison(props: ComparisonProps) {
  const [initial] = useState(restoreComparisons);
  const [snapshots, setSnapshots] = useState(initial.items);
  // Keep unsaved snapshots across closes without pricing a hidden comparison.
  if (!props.open) return null;
  return (
    <ComparisonBody
      {...props}
      key={props.resetKey}
      snapshots={snapshots}
      setSnapshots={setSnapshots}
      warning={initial.warning}
    />
  );
}

function ComparisonBody({
  current,
  rates,
  onBuild,
  onApply,
  onConnections,
  onAdjustUsage,
  snapshots,
  setSnapshots,
  warning,
}: ComparisonProps & {
  snapshots: SavedComparison[];
  setSnapshots: (items: SavedComparison[]) => void;
  warning: string;
}) {
  const period = useWorkspace((s) => s.period);
  const error = useWorkspace((s) => s.pricingError);
  const setNotice = useWorkspace((s) => s.setNotice);
  const changeUsage = useWorkspace((s) => s.changeUsage);
  const [sameTask, setSameTask] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(
        StorageKey.comparisonMode,
        sameTask ? comparisonMode.tasks : comparisonMode.stacks,
      );
    } catch {
      /* Mode remains available for this session. */
    }
  }, [sameTask]);
  const [left, setLeft] = useState<string>(ComparisonId.current);
  const [right, setRight] = useState<string>(ComparisonId.custom);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [sourceId, setSourceId] = useState<string>(Filter.all);
  const [hosting, setHosting] = useState<ReplacementHosting>(Filter.all);
  const activeSource = current.nodes.some((n) => n.id === sourceId)
    ? sourceId
    : Filter.all;
  const alternatives = useMemo(
    () => stackAlternatives(current, rates),
    [current, rates],
  );
  const ranked = cheapestSwaps(alternatives, activeSource, hosting);
  const baseline = rates && ranked.length ? estimate(current, rates).total : 0;
  const billable = current.nodes.filter((n) => n.data.kind !== Service.users);
  const selected = Object.values(selections).filter(Boolean);
  const proposal = useMemo(() => {
    try {
      const choices = Object.values(selections)
        .filter(Boolean)
        .map((id) => {
          const choice = alternatives.find((a) => a.id === id);
          if (!choice)
            throw Error(
              "A selected replacement is no longer available. Reset your choices and select it again.",
            );
          return choice;
        });
      return { alternative: combineAlternatives(current, choices), error: "" };
    } catch (error) {
      return {
        alternative: combineAlternatives(current, []),
        error:
          error instanceof Error
            ? error.message
            : "These replacements cannot be combined.",
      };
    }
  }, [current, alternatives, selections]);
  const custom = {
    ...proposal.alternative,
    incomplete: proposal.alternative.incomplete || !!proposal.error,
  };
  const options: StackAlternative[] = [
    {
      id: ComparisonId.current,
      project: current,
      description:
        "Your current canvas, with its actual service plans and settings.",
      incomplete: needsPubSubUsage(current),
    },
    ...(alternatives.length ? [custom] : []),
    ...snapshots.map((snapshot) => ({
      ...snapshot,
      incomplete:
        comparisonUsageIssues(current, {
          ...snapshot.project,
          workload: current.workload,
        }).length > 0,
      description:
        "Saved architecture · selected explicitly · shared usage applied",
    })),
  ];
  const a = options.find((o) => o.id === left) ?? options[0];
  const b = options.find((o) => o.id === right) ?? custom;
  const usageIssues = comparisonUsageIssues(current, b.project);
  const incomplete = !!a.incomplete || !!b.incomplete || usageIssues.length > 0;
  const comparison = rates
    ? compareStacks(a.project, b.project, current.workload, rates)
    : null;
  const multiplier = periodMonths[period];
  const unit = period === Period.yearly ? "year" : "month";
  const w = current.workload;
  function updateSnapshots(items: SavedComparison[]) {
    setSnapshots(items);
    try {
      localStorage.setItem(StorageKey.comparisons, JSON.stringify(items));
      return true;
    } catch {
      setNotice(
        "Comparison updated for this session. Browser storage could not save it; download your stack to keep a copy.",
      );
      return false;
    }
  }
  function captureQuote() {
    if (rates && !needsPubSubUsage(current))
      return { date: new Date().toISOString().slice(0, 10), monthly: estimate(current, rates).total, units: captureUnits(current, rates) };
  }
  function saveCurrent() {
    const snapshot = {
      quote: captureQuote(),
      id: `${ComparisonId.savedPrefix}${crypto.randomUUID()}`,
      project: parseProject(current),
    };
    const saved = updateSnapshots([...snapshots, snapshot]);
    setRight(snapshot.id);
    if (saved)
      setNotice(
        `Saved “${snapshot.project.name || "Untitled stack"}” for comparison. Keep editing the builder to try another version.`,
      );
  }
  function applyAlternative() {
    try {
      const next = parseProject({
        ...b.project,
        name: current.name,
        workload: current.workload,
      });
      const backup = {
        quote: captureQuote(),
        id: `${ComparisonId.savedPrefix}${crypto.randomUUID()}`,
        project: parseProject({
          ...current,
          name: `Before apply · ${current.name}`.slice(
            0,
            ProjectLimits.nameLength,
          ),
        }),
      };
      const saved = updateSnapshots([...snapshots, backup]);
      onApply(next);
      setSelections({});
      setRight(ComparisonId.custom);
      setNotice(
        `Applied the alternative to your stack. Previous stack saved in comparisons${saved ? "." : " for this session; browser storage is unavailable."}`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not apply the alternative.",
      );
    }
  }
  function exportComparison() {
    if (!comparison || !rates) return;
    const [first, second] = comparison.results;
    const rows: (string | number)[][] = [
      ["Metric", `Stack A: ${a.project.name}`, `Stack B: ${b.project.name}`],
      [
        "Estimate status",
        a.incomplete ? "Partial · usage data missing" : "Modeled inputs",
        b.incomplete ? "Partial · usage data missing" : "Modeled inputs",
      ],
      ["Alternative notes", a.description, b.description],
      ["Billing period", period, period],
      ...categoryRows.map((row) => [
        row.label + " USD / " + unit,
        ...comparison.results.map(
          (r) => categoryTotal(r.estimate, row.key) * multiplier,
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
        Field.cacheReadPercent,
        Field.cacheWritePercent,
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
              n.data.kind === Service.users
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
              n.data.kind === Service.users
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
    downloadFile(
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
        <FeatureBoundary>
          <AITaskComparison />
        </FeatureBoundary>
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
            Keep the services you want. Swap one or several, then compare the
            complete stack before applying your choices.
          </p>
        </div>
        <BillingPeriod className="comparison-period" />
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
      <PricingError />
      <div className="comparison-filters">
        <SelectField
          label="Show service choices"
          value={activeSource}
          options={[
            ...sourceOptions,
            ...billable.map((n) => ({
              value: n.id,
              label: nodeLabel(n),
              description: services[n.data.kind].name,
            })),
          ]}
          onChange={setSourceId}
        />
        <SelectField
          label="Replacement hosting"
          value={hosting}
          options={hostingOptions}
          onChange={(value) => setHosting(value as ReplacementHosting)}
        />
      </div>
      <p className="settings-hint" role="status">
        {billable.length} current services · {selected.length} selected swap
        {selected.length === 1 ? "" : "s"}. Filters only change the visible
        choices; they keep your selections.
        {!alternatives.length &&
          " No matched alternatives. All services are kept."}
      </p>
      {!!ranked.length && <details className="cost-plan">
        <summary>Lowest monthly costs · single replacements</summary>
        <p>Current stack {money(baseline)}/month. Preview replaces the comparison selections only. Verify capacity, pricing assumptions and compatibility.</p>
        {ranked.map(choice => {
          const source = billable.find(n => n.id === choice.sourceId)!;
          const difference = Math.round(baseline * 100) - Math.round(choice.total! * 100);
          return <p key={choice.id}>
            {nodeLabel(source)} → {choice.label} · {money(choice.total!)} per month · {difference === 0
              ? "same cost" : money(Math.abs(difference) / 100) + (difference > 0 ? " less" : " more")}{" "}
            <button className="button secondary" onClick={() => {
              setSelections({ [source.id]: choice.id });
              setLeft(ComparisonId.current);
              setRight(ComparisonId.custom);
            }}>Preview swap</button>
          </p>;
        })}
      </details>}
      <div className="comparison-swaps">
        {billable
          .filter((n) => activeSource === Filter.all || n.id === activeSource)
          .map((node) => {
            const choices = alternatives.filter((a) => a.sourceId === node.id);
            const visible = choices.filter(
              (a) =>
                a.id === selections[node.id] ||
                matchesHosting(a, hosting),
            );
            const primary = current.nodes.find(
              (n) => n.id === node.data.database?.primaryId,
            );
            return (
              <div className="comparison-swap" key={node.id}>
                <div className="comparison-swap-service">
                  <ServiceIcon kind={node.data.kind} small />
                  <span>
                    <strong>{nodeLabel(node)}</strong>
                    <small>
                      {services[node.data.kind].name} ·{" "}
                      {node.data.profile?.provider ??
                        services[node.data.kind].provider}
                    </small>
                  </span>
                </div>
                {visible.length ? (
                  <SelectField
                    label={`Replacement for ${nodeLabel(node)}`}
                    value={selections[node.id] ?? ""}
                    options={[
                      ...keepOptions,
                      ...visible.map((a) => ({
                        value: a.id,
                        label: a.label!,
                        description: a.incomplete
                          ? "Needs transfer or usage inputs"
                          : a.targetHost
                            ? "Dedicated host budget"
                            : managementLabels[
                                services[a.targetKind!].management
                              ],
                      })),
                    ]}
                    onChange={(value) => {
                      setSelections((s) => ({ ...s, [node.id]: value }));
                      setRight(ComparisonId.custom);
                    }}
                  />
                ) : (
                  <p className="settings-hint">
                    {primary && node.data.database?.role !== DatabaseRole.writer
                      ? `Follows ${nodeLabel(primary)} when its database family is swapped.`
                      : choices.length
                        ? "Keep current · no replacements match this hosting filter."
                        : "Keep current · no supported equivalent. Provider-specific resources are not removed automatically."}
                  </p>
                )}
              </div>
            );
          })}
      </div>
      {selected.length > 0 && (
        <button
          className="text-button"
          onClick={() => {
            setSelections({});
            setRight(ComparisonId.custom);
          }}
        >
          Keep all current services
        </button>
      )}
      {proposal.error && (
        <p className="pricing-error" role="alert">
          {proposal.error}
        </p>
      )}
      {usageIssues.length > 0 && (
        <div className="comparison-usage-warning" role="status">
          {usageIssues.map((issue) => (
            <p key={issue}>{issue}</p>
          ))}
          <button className="text-button" onClick={onConnections}>
            Edit transfer GB in Connections
          </button>
        </div>
      )}
      <div className="comparison-grid">
        {(alternatives.length || snapshots.length ? [a, b] : [a]).map(
          (option, index) => {
            const item = comparison?.results[index];
            const cheaper = !incomplete && comparison?.cheaper === index;
            const ids = option.project.nodes
              .filter((n) => n.data.kind !== Service.users)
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
                      label:
                        o.id === ComparisonId.custom
                          ? `Your selected alternative · ${selected.length} swap${selected.length === 1 ? "" : "s"}`
                          : `${o.id === ComparisonId.current ? "Current builder: " : ""}${o.project.name || "Untitled stack"}${o.id.startsWith(ComparisonId.savedPrefix) ? " (saved)" : ""}`,
                      description: o.description,
                      group:
                        o.id === ComparisonId.current
                          ? "Your current stack"
                          : o.id.startsWith(ComparisonId.savedPrefix)
                            ? "Saved architectures"
                            : "Your selected replacements",
                      icon: (
                        <ServiceIcon
                          kind={
                            o.project.nodes.find(
                              (n) => n.data.kind !== Service.users,
                            )?.data.kind ?? Service.users
                          }
                          small
                        />
                      ),
                      meta:
                        (o.incomplete ? "Needs usage data · " : "") +
                        [
                          ...new Set(
                            o.project.nodes
                              .filter((n) => n.data.kind !== Service.users)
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
                {option.id === ComparisonId.custom && selected.length > 0 ? (
                  <details className="comparison-description">
                    <summary>
                      Review {selected.length} replacement changes
                    </summary>
                    <p>{option.description}</p>
                  </details>
                ) : (
                  <p className="comparison-description">{option.description}</p>
                )}
                <div className="comparison-service-icons">
                  {ids.map((id) => (
                    <span key={id} title={nodeLabel(findNode(id))}>
                      <ServiceIcon kind={findNode(id).data.kind} />
                    </span>
                  ))}
                  {ids.length === 0 && (
                    <span className="comparison-empty">
                      No billable services
                    </span>
                  )}
                </div>
                <div className="comparison-price">
                  {item
                    ? money(item.estimate.total * multiplier)
                    : error
                      ? "Unavailable"
                      : "Loading…"}
                  <span>USD / {unit}</span>
                  {(option.incomplete ||
                    (index === 1 && usageIssues.length > 0)) && (
                    <small>Partial estimate · usage data missing</small>
                  )}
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
                              categoryTotal(item.estimate, row.key) *
                                multiplier,
                            )
                          : "—"}
                      </strong>
                    </div>
                  ))}
                </div>
                {item && (
                  <details className="comparison-network">
                    <summary>
                      Connection transfer costs ·{" "}
                      {money(
                        item.estimate.routes.reduce(
                          (sum, r) => sum + r.total,
                          0,
                        ) * multiplier,
                      )}{" "}
                      / {unit}
                    </summary>
                    <p>
                      Already included in Bandwidth. Each direction includes
                      source egress, destination ingress and gateway processing.
                      Viewer delivery is budgeted separately.
                    </p>
                    {item.estimate.routes
                      .filter(
                        (r) =>
                          r.total > 0 ||
                          r.classification.includes("Cross-provider"),
                      )
                      .map((route) => (
                        <div key={route.id}>
                          <strong>
                            {nodeLabel(findNode(route.source))} →{" "}
                            {nodeLabel(findNode(route.target))}
                          </strong>
                          <small>
                            {route.classification} · forward{" "}
                            {dataSize(route.forwardGB)} · return{" "}
                            {dataSize(route.returnGB)}
                          </small>
                          <span>
                            Egress {money(route.egress * multiplier)} · Ingress{" "}
                            {money(route.ingress * multiplier)} · Processing{" "}
                            {money(route.processing * multiplier)}
                          </span>
                        </div>
                      ))}
                  </details>
                )}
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
                          <small>
                            {services[findNode(id).data.kind].name} ·{" "}
                            {findNode(id).data.profile?.provider ??
                              services[findNode(id).data.kind].provider}
                          </small>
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
                {index === 1 && (
                  <button
                    className="button primary comparison-apply"
                    onClick={applyAlternative}
                    disabled={
                      (b.id === ComparisonId.custom &&
                        (!selected.length || !!proposal.error)) ||
                      b.id === ComparisonId.current
                    }
                  >
                    <Check size={15} />
                    Apply alternative to current stack
                  </button>
                )}
              </article>
            );
          },
        )}
      </div>
      {(alternatives.length > 0 || snapshots.length > 0) && (
        <div className="comparison-result" aria-live="polite">
          <span className="comparison-result-icon">
            <GitCompareArrows size={21} />
          </span>
          <div>
            {incomplete ? (
              <>
                <strong>
                  Complete the missing usage before judging savings.
                </strong>
                <p>
                  A partial estimate is not ranked as a cheaper replacement.
                </p>
              </>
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
                    {period === Period.yearly ? " · 12 equal months" : ""}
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
      )}
      {rates && !incomplete && (alternatives.length > 0 || snapshots.length > 0) && (
        <BreakEven key={JSON.stringify([a.id, b.id, selected])} left={a.project} right={b.project} workload={w} rates={rates} />
      )}
      <div className="comparison-actions">
        <button className="button secondary" onClick={onConnections}>
          Edit connection traffic & rates
        </button>
        <ToggleField
          label="Include eligible free allowances"
          checked={w.freeTier}
          onChange={(value) => changeUsage("freeTier", value)}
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
          {rates && snapshots.some((s) => s.quote) && (
            <details className="cost-plan">
              <summary>Historical monthly estimates</summary>
              <p>Saved usage and rate overrides stay fixed. Changes can reflect catalogue prices or calculation updates.</p>
              {snapshots.map(({ id, project, quote }) => {
                if (!quote) return null;
                const now = estimate(project, rates).total;
                const currentUnits = quote.units && captureUnits(project, rates);
                return (
                  <section key={id}><strong>{project.name || "Untitled stack"}</strong><br />
                    {quote.date} · {money(quote.monthly)} → now {money(now)} ({money(now - quote.monthly)} change)
                    {quote.units && currentUnits && <details>
                      <summary>Unit prices and allowances · saved → current</summary>
                      <p>Uses the saved workload and overrides. Tier schedules and network routes are excluded.</p>
                      {project.nodes.map(node => {
                        const old = quote.units?.[node.id];
                        if (!old || !Object.hasOwn(quote.units!, node.id)) return null;
                        const latest = currentUnits[node.id];
                        return <div key={node.id}><strong>{nodeLabel(node)}</strong>
                          <dl>{(Object.keys(rateLabels) as (keyof typeof rateLabels)[]).map(key => {
                            const before = old[key], after = latest?.[key];
                            if (before === undefined && after === undefined) return null;
                            return <div key={key}><dt>{rateLabels[key]}</dt><dd>
                              {before ?? "—"} → {after ?? "—"} {before !== after && <strong>Changed</strong>}
                            </dd></div>;
                          })}</dl>
                        </div>;
                      })}
                    </details>}
                    <form onSubmit={event => {
                      event.preventDefault();
                      const value = new FormData(event.currentTarget).get("actual");
                      const actual = value === "" ? undefined : Number(value);
                      if (actual !== undefined && (!Number.isFinite(actual) || actual < 0)) return;
                      if (updateSnapshots(snapshots.map(s => s.id === id ? { ...s, quote: { ...quote, actual } } : s)))
                        setNotice(actual === undefined ? "Invoice amount cleared." : "Invoice amount saved locally.");
                    }}>
                      <label>Actual monthly bill (USD)
                        <input className="form-control" type="number" name="actual" min={0} step={0.01}
                          placeholder="Clear to remove" defaultValue={quote.actual} />
                      </label>
                      <button className="button secondary">Save bill</button>
                    </form>
                    {quote.actual !== undefined && <p role="status">
                      Actual {money(quote.actual)} · {billVariance(quote.monthly, quote.actual)}
                    </p>}
                  </section>
                );
              })}
            </details>
          )}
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
                    if (left === snapshot.id) setLeft(ComparisonId.current);
                    if (right === snapshot.id) setRight(ComparisonId.custom);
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
          receives the full workload and its own eligible free allowances. Your
          alternative combines only the replacements you select. Other plans,
          identities, connections and traffic volumes are retained; a dedicated
          S3/CloudFront path may become direct delivery. Apply saves the
          previous stack in comparisons before updating your canvas. Saved
          architectures remain available for explicit selection. Compatibility,
          sizing, operational work and network access require review; a lower
          estimate does not establish equivalent features or performance.
        </p>
        <button className="text-button" onClick={onBuild}>
          Edit your stack
          <ArrowRight size={13} />
        </button>
      </div>
      {warning && (
        <p className="comparison-storage-warning" role="status">
          {warning}
        </p>
      )}
    </section>
  );
}
