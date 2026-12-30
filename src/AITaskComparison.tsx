import { useEffect, useState } from "react";
import { NumberField, SelectField } from "./SettingsField";
import { ServiceIcon } from "./ServiceIcon";
import { planHighlights } from "./service-choices";
import { services } from "./catalog";
import { aiBreakdown, aiTasks } from "./llm";
import {
  defaultSharedAITask,
  taskModels,
  sharedTaskProject,
  imageOutputBudget,
  parseSavedAITaskComparison,
} from "./ai-comparison";
import type { SharedAITask } from "./ai-comparison";
import { money, number } from "./model";
import type { Rates } from "./model";

const storageKey = "costviz:ai-task-comparison:v1";
function restoreTaskComparison() {
  const fallback = {
    spec: { ...defaultSharedAITask },
    left: "openai|gpt-image-2.6-sunburst",
    right: "gemini|gemini-nano-banana-3",
    overrides: [undefined, undefined] as [
      number | undefined,
      number | undefined,
    ],
  };
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    try {
      return parseSavedAITaskComparison(JSON.parse(raw));
    } catch {
      localStorage.setItem("costviz:ai-task-comparison:recovery", raw);
      return fallback;
    }
  } catch {
    return fallback;
  }
}

export default function AITaskComparison({
  rates,
  error,
  onRetry,
  onDownload,
}: {
  rates?: Rates;
  error?: string;
  onRetry: () => void;
  onDownload: (name: string, content: string, type: string) => void;
}) {
  const [initial] = useState(restoreTaskComparison);
  const [spec, setSpec] = useState<SharedAITask>(initial.spec);
  const [left, setLeft] = useState(initial.left),
    [right, setRight] = useState(initial.right);
  const [overrides, setOverrides] = useState<
    [number | undefined, number | undefined]
  >(initial.overrides);
  const [storageWarning, setStorageWarning] = useState("");
  const choices = taskModels(spec.task);
  const models = [
    choices.find((m) => m.id === left) ??
      choices.find((m) => m.kind === "openai") ??
      choices[0],
    choices.find((m) => m.id === right) ??
      choices.find((m) => m.kind === "gemini") ??
      choices[0],
  ];
  const resolvedLeft = models[0].id,
    resolvedRight = models[1].id;
  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          spec,
          left: resolvedLeft,
          right: resolvedRight,
          overrides: overrides.map((v) => v ?? null),
        }),
      );
    } catch {
      setStorageWarning(
        "This comparison is available for this session. Browser storage could not save it; export the CSV to retain its assumptions.",
      );
    }
  }, [spec, resolvedLeft, resolvedRight, overrides]);
  const results = models.map((m, i) => {
    const project = sharedTaskProject(m, spec, overrides[i]);
    return {
      project,
      budget: rates
        ? aiBreakdown(project.nodes[1], project.workload, rates)
        : undefined,
      mapping: spec.task === "image" ? imageOutputBudget(m, spec) : undefined,
    };
  });
  const totals = results.map((r) => r.budget?.total ?? 0),
    savings = Math.abs(totals[0] - totals[1]);
  const cheaper =
    !rates || Math.round(totals[0] * 100) === Math.round(totals[1] * 100)
      ? null
      : totals[0] < totals[1]
        ? 0
        : 1;
  const patch = (key: keyof SharedAITask, value: SharedAITask[typeof key]) => {
    setSpec((s) => ({ ...s, [key]: value }));
    if (["task", "size", "quality"].includes(key))
      setOverrides([undefined, undefined]);
  };
  const controls: [keyof SharedAITask, string, number, number][] = [
    ["inputTokens", "Prompt text tokens per attempt", 0, 1000000],
    ["outputTokens", "Text / reasoning output tokens per attempt", 0, 1000000],
    ["steps", "Attempts per requested result (include retries)", 1, 100],
    ["cacheRead", "Prompt text read from cache · %", 0, 100 - spec.cacheWrite],
    ["cacheWrite", "Prompt text written to cache · %", 0, 100 - spec.cacheRead],
  ];
  if (spec.task === "document")
    controls.push(
      ["pages", "Document pages per attempt", 0, 10000],
      ["pageTokens", "Text tokens per page", 0, 100000],
    );
  if (spec.task === "vision" || spec.task === "image")
    controls.push(
      [
        "inputImages",
        spec.task === "image"
          ? "Reference images per attempt (0 for creation)"
          : "Images analyzed per attempt",
        0,
        100,
      ],
      [
        "visualTokens",
        "Visual input tokens per image (planning assumption)",
        0,
        1000000,
      ],
    );
  controls.push(
    ["searches", "Search operations per attempt", 0, 100],
    ["searchPrice", "USD per search when no route price is listed", 0, 100],
    ["overhead", "Routing / funding overhead · % (assumption)", 0, 100],
  );
  function download() {
    if (!rates) return;
    const rows: (string | number)[][] = [
      ["Metric", "Model A", "Model B"],
      ["Model", models[0].plan.name, models[1].plan.name],
      ["Shared task specification", JSON.stringify(spec), JSON.stringify(spec)],
      ["Requested results", spec.count, spec.count],
      ["Total USD", ...totals],
      ["Model route", ...models.map((m) => services[m.kind].provider)],
      [
        "Price source",
        ...models.map((m) => m.plan.llm?.source ?? services[m.kind].source),
      ],
      ["Price review date", ...models.map((m) => m.plan.llm?.checkedAt ?? "")],
      [
        "Output mapping",
        ...results.map(
          (r) => r.mapping?.mapping ?? "Shared text / document / vision task",
        ),
      ],
      [
        "Image output tokens per image",
        ...results.map((r, i) => overrides[i] ?? r.mapping?.tokens ?? "N/A"),
      ],
      [
        "Image mapping source",
        ...results.map((r) => r.mapping?.source ?? "N/A"),
      ],
      [
        "Image token overrides",
        ...overrides.map((v) => (v === undefined ? "None" : String(v))),
      ],
      [
        "Caveat",
        "Quality labels differ across providers; equal visual quality is not established.",
        "Every side receives the full requested batch. No free account allowance or subscription benefit assumed.",
      ],
      [
        "Side",
        "Action",
        "Quantity for batch",
        "Unit",
        "USD per unit",
        "USD subtotal",
      ],
    ];
    results.forEach((r, i) =>
      r.budget?.rows
        .filter((row) => row.quantity > 0)
        .forEach((row) =>
          rows.push([
            i === 0 ? "A" : "B",
            row.action,
            row.quantity,
            row.unit,
            row.price,
            row.cost,
          ]),
        ),
    );
    onDownload(
      "cost-viz-ai-task-comparison.csv",
      rows
        .map((row) =>
          row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","),
        )
        .join("\r\n"),
      "text/csv;charset=utf-8",
    );
  }
  return (
    <section
      className="comparison ai-task-comparison"
      aria-labelledby="ai-compare-title"
    >
      <header className="comparison-heading">
        <div>
          <span className="eyebrow">ONE TASK · TWO MODELS</span>
          <h2 id="ai-compare-title">Compare the same AI task</h2>
          <p>
            Both models receive the full batch with the same inputs.
            Provider-specific billing units stay visible.
          </p>
        </div>
      </header>
      <div className="ai-shared-spec">
        <SelectField
          label="Task to compare"
          value={spec.task}
          options={aiTasks}
          onChange={(v) => {
            patch("task", v as SharedAITask["task"]);
            setSpec((s) => ({
              ...s,
              task: v as SharedAITask["task"],
              outputTokens: v === "image" ? 0 : 500,
              inputImages: v === "vision" ? 1 : 0,
            }));
          }}
        />
        <NumberField
          label={
            spec.task === "image"
              ? "Images to generate"
              : "Task runs to compare"
          }
          value={spec.count}
          min={0}
          max={1000000}
          step={1}
          onChange={(v) => patch("count", v)}
        />
        {spec.task === "image" && (
          <>
            <SelectField
              label="Shared image size"
              value={spec.size}
              options={[
                {
                  value: "1024",
                  label: "1K square · 1024 × 1024",
                  description:
                    "Exact shared dimensions for both image generators.",
                },
                {
                  value: "2048",
                  label: "2K square · 2048 × 2048",
                  description:
                    "Exact shared dimensions; provider-specific output tokens change automatically.",
                },
              ]}
              onChange={(v) => patch("size", v as SharedAITask["size"])}
            />
            <SelectField
              label="Shared quality target"
              value={spec.quality}
              options={["low", "medium", "high", "xhigh", "max"].map((q) => ({
                value: q,
                label: q[0].toUpperCase() + q.slice(1),
                description:
                  "Applied where the provider exposes this quality setting. Review the mapping in each card.",
              }))}
              onChange={(v) => patch("quality", v as SharedAITask["quality"])}
            />
          </>
        )}
      </div>
      <details className="ai-shared-assumptions">
        <summary>Shared prompt, retries & extra actions</summary>
        <div className="config-fields">
          {controls.map(([key, label, min, max]) => (
            <NumberField
              key={key}
              label={label}
              value={spec[key] as number}
              min={min}
              max={max}
              step={
                ["searchPrice", "overhead", "cacheRead", "cacheWrite"].includes(
                  key,
                )
                  ? "any"
                  : 1
              }
              onChange={(v) => patch(key, v)}
            />
          ))}
        </div>
        <p className="config-caption">
          One requested image per attempt. Additional attempts are billed on
          both sides. Include history/tool results in prompt text and billed
          reasoning in text output. The batch is independent of your stack's
          user sliders. Media token estimates are planning assumptions.
        </p>
      </details>
      {spec.task === "image" && (
        <p className="database-note">
          Same dimensions and requested quality target, with provider-specific
          mappings. Google has no equivalent low/medium/high quality selector in
          the listed price schedule; its native image budget stays
          resolution-based. This compares costs, not equal visual quality. Only
          the two exact square sizes supported by both mappings are offered.
          Size/quality changes reset custom output-token overrides.
        </p>
      )}
      {error && (
        <div className="pricing-error" role="alert">
          <p>{error}</p>
          <button className="button secondary" onClick={onRetry}>
            Retry pricing
          </button>
        </div>
      )}
      <div className="comparison-grid">
        {models.map((m, i) => {
          const r = results[i];
          return (
            <article
              key={i}
              className={`comparison-card ${cheaper === i ? "lower-estimate" : ""}`}
              aria-label={`AI model ${i === 0 ? "A" : "B"}`}
            >
              <div className="comparison-card-top">
                <span>MODEL {i === 0 ? "A" : "B"}</span>
                {cheaper === i && (
                  <span className="cheaper-badge">Lower planning budget</span>
                )}
              </div>
              <SelectField
                label={`AI model ${i === 0 ? "A" : "B"}`}
                value={m.id}
                options={choices.map((c) => ({
                  value: c.id,
                  label: c.plan.name,
                  meta: planHighlights(c.plan),
                  description: c.plan.note,
                  group: services[c.kind].provider,
                  icon: <ServiceIcon kind={c.kind} small />,
                }))}
                onChange={(v) => {
                  (i === 0 ? setLeft : setRight)(v);
                  setOverrides((o) =>
                    i === 0 ? [undefined, o[1]] : [o[0], undefined],
                  );
                }}
              />
              <p className="config-caption">
                {services[m.kind].name} · {number(spec.count)} requested{" "}
                {spec.task === "image" ? "images" : "results"} ·{" "}
                {number(spec.count * spec.steps)} billable attempts
              </p>
              <div className="comparison-price">
                {r.budget ? money(r.budget.total) : "Unavailable"}
                <span>USD / full batch</span>
              </div>
              <p className="pricing-reference">
                {r.budget
                  ? (spec.count
                      ? r.budget.total / spec.count
                      : 0
                    ).toLocaleString("en-US", {
                      style: "currency",
                      currency: "USD",
                      maximumFractionDigits: 6,
                    })
                  : "Unavailable"}{" "}
                / requested result
              </p>
              {r.mapping && (
                <>
                  <p className="config-caption">
                    <strong>{r.mapping.mapping}</strong>
                    <br />
                    {number(overrides[i] ?? r.mapping.tokens)} output image
                    tokens / image ·{" "}
                    {overrides[i] === undefined
                      ? "Published calculator / resolution mapping"
                      : "Custom planning override"}
                    <br />
                    <a href={r.mapping.source} target="_blank" rel="noreferrer">
                      Size / quality source ↗
                    </a>
                  </p>
                  <details>
                    <summary>Override this model's output token budget</summary>
                    <NumberField
                      label={`Model ${i === 0 ? "A" : "B"} output tokens per image`}
                      value={overrides[i] ?? r.mapping.tokens}
                      min={0}
                      max={1000000}
                      step={1}
                      onChange={(v) =>
                        setOverrides((o) => (i === 0 ? [v, o[1]] : [o[0], v]))
                      }
                    />
                    <button
                      className="text-button"
                      onClick={() =>
                        setOverrides((o) =>
                          i === 0 ? [undefined, o[1]] : [o[0], undefined],
                        )
                      }
                    >
                      Restore published mapping
                    </button>
                  </details>
                </>
              )}
              <div className="ai-action-list">
                {r.budget?.rows
                  .filter((row) => row.quantity > 0 && row.cost > 0)
                  .map((row) => (
                    <div key={row.action}>
                      <strong>{row.action}</strong>
                      <span>
                        {number(row.quantity)} {row.unit} × $
                        {row.price.toLocaleString("en-US", {
                          maximumFractionDigits: 9,
                        })}
                      </span>
                      <b>{money(row.cost)}</b>
                    </div>
                  ))}
              </div>
              <p className="config-caption">
                Rates reviewed {m.plan.llm?.checkedAt}.{" "}
                <a
                  href={m.plan.llm?.source ?? services[m.kind].source}
                  target="_blank"
                  rel="noreferrer"
                >
                  Model price source ↗
                </a>
              </p>
            </article>
          );
        })}
      </div>
      <div className="comparison-actions">
        <strong aria-live="polite">
          {rates
            ? cheaper === null
              ? "Same displayed total."
              : `${models[cheaper].plan.name} costs ${money(savings)} less for this batch.`
            : "Pricing unavailable."}
        </strong>
        <button
          className="button secondary"
          disabled={!rates}
          onClick={download}
        >
          Export AI task comparison
        </button>
      </div>
      <p className="comparison-note">
        This is a planning estimate. Equal token counts or quality labels do not
        establish equal image quality, accuracy, latency or capability. No
        inference is run. Taxes, subscription credits, storage and unconfigured
        tools are excluded.
      </p>
      {storageWarning && <p role="status">{storageWarning}</p>}
    </section>
  );
}
