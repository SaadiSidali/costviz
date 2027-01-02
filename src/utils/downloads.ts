import { nodeLabel } from "./pricing/billing";
import { managementLabels } from "../config/catalog";
import { aiBreakdown } from "./ai/llm";
import type { Estimate, Project, Rates, Workload } from "../models/model";
import { estimateRange, services } from "../models/model";

export function downloadFile(name: string, content: string | Blob, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadStack(project: Project) {
  downloadFile(
    "cost-viz-stack.json",
    JSON.stringify(project, null, 2),
    "application/json",
  );
}

export function downloadEstimate(
  project: Project,
  rates: Rates,
  result: Estimate,
  range: ReturnType<typeof estimateRange>,
) {
  const w = project.workload;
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
    ...(w.monthlyBudget ? [["Monthly budget (USD)", String(w.monthlyBudget)]] : []),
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
        aiBreakdown(n, w, rates)
          .rows.filter((r) => r.quantity > 0)
          .map((r) => [
            `${nodeLabel(n)} · ${r.action}`,
            r.quantity,
            r.unit,
            r.price,
            r.cost,
          ]),
      ),
    ["Pricing snapshot", rates.checkedAt],
    ["Region", rates.region],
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
}
