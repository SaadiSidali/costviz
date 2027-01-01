import { useEffect, useState } from "react";
import {
  aiTasks,
  comparisonFields,
  draftOptions,
  imageSizeOptions,
  maximums,
  qualityOptions,
  taskDefaults,
} from "../../config/ai";
import { services } from "../../config/catalog";
import { Field, ProjectLimits, StorageKey, Task } from "../../config/values";
import type {
  AIComparisonEntry,
  NamedAIComparison,
  SharedAITask,
} from "../../utils/ai/ai-comparison";
import {
  compatibleComparisonEntries,
  defaultComparisonEntries,
  defaultSharedAITask,
  parseNamedAIComparisons,
  parseSavedAITaskComparison,
  rankedTaskModels,
  saveNamedAIComparison,
  taskModels,
} from "../../utils/ai/ai-comparison";
import { downloadFile } from "../../utils/downloads";
import { money, number } from "../../utils/format";
import PricingError from "../billing/PricingError";
import { ServiceIcon } from "../services/ServiceIcon";
import { NumberField, SelectField, TextField } from "../shared/SettingsField";

import { useWorkspace } from "../../store/workspace-store";
import { planHighlights } from "../services/service-choices";

function restoreTaskLibrary() {
  const fallback = { activeId: null, items: [] } as ReturnType<
    typeof parseNamedAIComparisons
  >;
  try {
    const raw = localStorage.getItem(StorageKey.aiLibrary);
    if (!raw) return { ...fallback, warning: "" };
    try {
      return { ...parseNamedAIComparisons(JSON.parse(raw)), warning: "" };
    } catch {
      localStorage.setItem(StorageKey.aiLibraryRecovery, raw);
      return {
        ...fallback,
        warning:
          "Saved comparisons could not be restored. Their original data is backed up in this browser.",
      };
    }
  } catch {
    return {
      ...fallback,
      warning:
        "Browser storage is unavailable. Named comparisons are available for this session only.",
    };
  }
}
function restoreTaskComparison() {
  const fallback = {
    spec: { ...defaultSharedAITask },
    models: defaultComparisonEntries(defaultSharedAITask.task),
  };
  try {
    const raw = localStorage.getItem(StorageKey.aiDraft);
    if (!raw) return fallback;
    try {
      return parseSavedAITaskComparison(JSON.parse(raw));
    } catch {
      localStorage.setItem(StorageKey.aiDraftRecovery, raw);
      return fallback;
    }
  } catch {
    return fallback;
  }
}

export default function AITaskComparison() {
  const rates = useWorkspace((s) => s.rates);
  const [initialLibrary] = useState(restoreTaskLibrary);
  const [initial] = useState(
    () =>
      initialLibrary.items.find((item) => item.id === initialLibrary.activeId)
        ?.comparison ?? restoreTaskComparison(),
  );
  const [saved, setSaved] = useState<NamedAIComparison[]>(initialLibrary.items);
  const [activeId, setActiveId] = useState<string | null>(
    initialLibrary.activeId,
  );
  const [name, setName] = useState(
    initialLibrary.items.find((item) => item.id === initialLibrary.activeId)
      ?.name ?? "",
  );
  const [presetNotice, setPresetNotice] = useState(initialLibrary.warning);
  const [deleted, setDeleted] = useState<NamedAIComparison | null>(null);
  const [spec, setSpec] = useState<SharedAITask>(initial.spec);
  const [entries, setEntries] = useState<AIComparisonEntry[]>(initial.models);
  const [storageWarning, setStorageWarning] = useState("");
  const active = saved.find((item) => item.id === activeId);
  const choices = taskModels(spec.task);
  useEffect(() => {
    try {
      localStorage.setItem(
        StorageKey.aiDraft,
        JSON.stringify({
          spec,
          models: entries.map((e) => ({
            ...e,
            tokenOverride: e.tokenOverride ?? null,
          })),
        }),
      );
    } catch {
      setStorageWarning(
        "This comparison is available for this session. Browser storage could not save it; export the CSV to retain its assumptions.",
      );
    }
  }, [spec, entries]);
  useEffect(() => {
    if (activeId)
      setSaved((items) =>
        items.map((item) =>
          item.id === activeId
            ? {
                ...item,
                comparison: {
                  spec: { ...spec },
                  models: entries.map((e) => ({ ...e })),
                },
              }
            : item,
        ),
      );
  }, [activeId, spec, entries]);
  useEffect(() => {
    try {
      localStorage.setItem(
        StorageKey.aiLibrary,
        JSON.stringify({ activeId, items: saved }),
      );
    } catch {
      setStorageWarning(
        "Browser storage could not save named comparisons. They remain available for this session; export CSV to retain your assumptions.",
      );
    }
  }, [saved, activeId]);
  function loadPreset(id: string) {
    if (!id) {
      setActiveId(null);
      setName("");
      setPresetNotice(
        "Working draft detached. Saved comparisons keep their settings.",
      );
      return;
    }
    const item = saved.find((item) => item.id === id);
    if (!item) return;
    const restored = parseSavedAITaskComparison(item.comparison);
    setActiveId(id);
    setSpec(restored.spec);
    setEntries(restored.models);
    setName(item.name);
    setPresetNotice(
      `Loaded “${item.name}”. Changes to its settings save automatically.`,
    );
  }
  function savePreset(asNew: boolean) {
    const id = asNew ? crypto.randomUUID() : activeId;
    if (!id) return;
    try {
      setSaved(
        saveNamedAIComparison(saved, id, name, { spec, models: entries }),
      );
      setActiveId(id);
      setName(name.trim());
      setPresetNotice(
        asNew
          ? `Saved “${name.trim()}”.`
          : `Renamed comparison to “${name.trim()}”.`,
      );
    } catch {
      setPresetNotice(
        "Could not save comparison. Use a unique name between 1 and 100 characters. Existing saved comparisons were kept.",
      );
    }
  }
  function deletePreset() {
    if (!active) return;
    setDeleted(active);
    setSaved((items) => items.filter((item) => item.id !== active.id));
    setActiveId(null);
    setName("");
    setPresetNotice(
      `Deleted “${active.name}”. Its settings remain in the working draft.`,
    );
  }
  function undoDelete() {
    if (!deleted) return;
    try {
      setSaved(
        saveNamedAIComparison(
          saved,
          deleted.id,
          deleted.name,
          deleted.comparison,
        ),
      );
      setDeleted(null);
      setPresetNotice("Deleted comparison restored.");
    } catch {
      setPresetNotice(
        "Could not restore: another comparison now uses that name. Rename it first.",
      );
    }
  }
  const results = rankedTaskModels(entries, spec, rates);
  const minimum = results[0].budget?.total;
  const lowest = results.filter(
    (r) =>
      r.budget &&
      minimum !== undefined &&
      Math.round(r.budget.total * 100) === Math.round(minimum * 100),
  );
  const remaining = choices.filter(
    (c) => !entries.some((e) => e.modelId === c.id),
  );
  function addModels(all = false) {
    const additions = all ? remaining : remaining.slice(0, 1);
    setEntries((e) => [
      ...e,
      ...additions.map((m) => ({ key: crypto.randomUUID(), modelId: m.id })),
    ]);
  }
  function updateEntry(key: string, patch: Partial<AIComparisonEntry>) {
    setEntries((e) =>
      e.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }
  const patch = (key: keyof SharedAITask, value: SharedAITask[typeof key]) => {
    if (spec[key] === value) return;
    setSpec((s) => ({ ...s, [key]: value }));
    if (key === Field.size || key === Field.quality)
      setEntries((e) => e.map((row) => ({ ...row, tokenOverride: undefined })));
  };
  const controls = comparisonFields(spec);
  function download() {
    if (!rates) return;
    const rows: (string | number)[][] = [
      ["Saved comparison", active ? `Name: ${active.name}` : "Working draft"],
      ["Metric", ...results.map((_, i) => `Rank ${i + 1}`)],
      ["Model", ...results.map((r) => r.model.plan.name)],
      ["Model ID", ...results.map((r) => r.model.id)],
      ["Shared task specification", ...results.map(() => JSON.stringify(spec))],
      ["Requested results", ...results.map(() => spec.count)],
      ["Total USD", ...results.map((r) => r.budget!.total)],
      [
        "More than lowest USD",
        ...results.map((r) => r.budget!.total - minimum!),
      ],
      ["Model route", ...results.map((r) => services[r.model.kind].provider)],
      [
        "Price source",
        ...results.map(
          ({ model: m }) => m.plan.llm?.source ?? services[m.kind].source,
        ),
      ],
      [
        "Price review date",
        ...results.map(({ model: m }) => m.plan.llm?.checkedAt ?? ""),
      ],
      [
        "Output mapping",
        ...results.map(
          (r) => r.mapping?.mapping ?? "Shared text / document / vision task",
        ),
      ],
      [
        "Image output tokens per image",
        ...results.map(
          (r) => r.entry.tokenOverride ?? r.mapping?.tokens ?? "N/A",
        ),
      ],
      [
        "Image mapping source",
        ...results.map((r) => r.mapping?.source ?? "N/A"),
      ],
      [
        "Image token overrides",
        ...results.map((r) =>
          r.entry.tokenOverride === undefined
            ? "None"
            : String(r.entry.tokenOverride),
        ),
      ],
      [
        "Caveat",
        ...results.map(
          () =>
            "Quality labels differ across providers; equal visual quality is not established. Every model receives the full batch; account allowances and subscriptions excluded.",
        ),
      ],
      [
        "Model ID",
        "Action",
        "Quantity for batch",
        "Unit",
        "USD per unit",
        "USD subtotal",
      ],
    ];
    results.forEach((r) =>
      r.budget?.rows
        .filter((row) => row.quantity > 0)
        .forEach((row) =>
          rows.push([
            r.model.id,
            row.action,
            row.quantity,
            row.unit,
            row.price,
            row.cost,
          ]),
        ),
    );
    downloadFile(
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
          <span className="eyebrow">ONE TASK · MULTIPLE MODELS</span>
          <h2 id="ai-compare-title">Compare the same AI task</h2>
          <p>
            Every model receives the full batch with the same inputs.
            Automatically sorted cheapest first. Provider-specific billing units
            stay visible.
          </p>
        </div>
      </header>
      <section className="ai-preset-library" aria-label="Named AI comparisons">
        <h3>Your AI comparisons</h3>
        <div className="config-fields">
          <SelectField
            label="Saved AI comparison"
            value={activeId ?? ""}
            options={[
              ...draftOptions,
              ...saved.map((item) => ({
                value: item.id,
                label: item.name,
                meta: `${aiTasks.find((task) => task.value === item.comparison.spec.task)?.label} · ${item.comparison.models.length} models`,
                description: `${number(item.comparison.spec.count)} requested results · ${item.comparison.spec.steps} attempts per result. All settings and model overrides are restored.`,
              })),
            ]}
            onChange={(id) => {
              if (id !== (activeId ?? "")) loadPreset(id);
            }}
          />
          <TextField
            label="Comparison name"
            value={name}
            allowEmpty
            maxLength={ProjectLimits.aiNameLength}
            placeholder="e.g. Product images, Support chat, Coding"
            hint="Use a unique name. Save a new comparison, or rename the selected one."
            onChange={setName}
          />
        </div>
        <div className="comparison-actions">
          <button className="button secondary" onClick={() => savePreset(true)}>
            Save as new comparison
          </button>
          <button
            className="button secondary"
            disabled={!active}
            onClick={() => savePreset(false)}
          >
            Rename
          </button>
          <button
            className="button secondary"
            disabled={!active}
            onClick={deletePreset}
          >
            Delete saved comparison
          </button>
          {deleted && (
            <button className="button secondary" onClick={undoDelete}>
              Undo delete
            </button>
          )}
        </div>
        <p className="config-caption">
          {active
            ? "Changes to this named comparison save automatically in this browser."
            : "This working draft is saved locally. Give it a name to keep it as a separate comparison."}{" "}
          Save as new comparison makes an independent copy. Prices use the
          current catalogue when loaded.
        </p>
        {presetNotice && <p role="status">{presetNotice}</p>}
        {storageWarning && <p role="status">{storageWarning}</p>}
      </section>
      <div className="ai-shared-spec">
        <SelectField
          label="Task to compare"
          value={spec.task}
          options={aiTasks}
          onChange={(v) => {
            if (v === spec.task) return;
            const task = v as SharedAITask["task"];
            setSpec((s) => ({ ...s, ...taskDefaults(task) }));
            setEntries((entries) => compatibleComparisonEntries(entries, task));
          }}
        />
        <NumberField
          label={
            spec.task === Task.image
              ? "Images to generate"
              : "Task runs to compare"
          }
          value={spec.count}
          min={0}
          max={maximums.count}
          step={1}
          onChange={(v) => patch("count", v)}
        />
        {spec.task === Task.image && (
          <>
            <SelectField
              label="Shared image size"
              value={spec.size}
              options={imageSizeOptions}
              onChange={(v) => patch(Field.size, v as SharedAITask["size"])}
            />
            <SelectField
              label="Shared quality target"
              value={spec.quality}
              options={qualityOptions}
              onChange={(v) =>
                patch(Field.quality, v as SharedAITask["quality"])
              }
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
          every model. Include history/tool results in prompt text and billed
          reasoning in text output. The batch is independent of your stack's
          user sliders. Media token estimates are planning assumptions.
        </p>
      </details>
      {spec.task === Task.image && (
        <p className="database-note">
          Same dimensions and requested quality target, with provider-specific
          mappings. Google has no equivalent low/medium/high quality selector in
          the listed price schedule; its native image budget stays
          resolution-based. This compares costs, not equal visual quality. Only
          the two exact square sizes supported by both mappings are offered.
          Size/quality changes reset custom output-token overrides.
        </p>
      )}
      <PricingError />
      <div className="comparison-actions">
        <strong>{entries.length} models · cheapest to most expensive</strong>
        <button
          className="button secondary"
          disabled={!remaining.length}
          onClick={() => addModels()}
        >
          Add model
        </button>
        <button
          className="button secondary"
          disabled={!remaining.length}
          onClick={() => addModels(true)}
        >
          Add all compatible models
        </button>
      </div>
      <div
        className="ai-ranking"
        role="region"
        aria-label="AI model cost ranking"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Model</th>
              <th scope="col">Batch cost</th>
              <th scope="col">Above lowest</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={r.entry.key}>
                <td>{rates ? i + 1 : "—"}</td>
                <th scope="row">
                  <ServiceIcon kind={r.model.kind} small />
                  {r.model.plan.name}
                  <small>
                    {services[r.model.kind].provider}
                    {r.entry.tokenOverride !== undefined
                      ? " · custom token budget"
                      : ""}
                  </small>
                </th>
                <td>{r.budget ? money(r.budget.total) : "Unavailable"}</td>
                <td>
                  {r.budget && minimum !== undefined
                    ? money(r.budget.total - minimum)
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="comparison-grid">
        {results.map((r, i) => {
          const m = r.model,
            override = r.entry.tokenOverride,
            isLowest = lowest.some((row) => row.entry.key === r.entry.key);
          return (
            <article
              key={r.entry.key}
              className={`comparison-card ${isLowest ? "lower-estimate" : ""}`}
              aria-label={`Comparison model: ${m.plan.name}`}
            >
              <div className="comparison-card-top">
                <span>{rates ? `RANK ${i + 1}` : "UNRANKED"}</span>
                {isLowest && (
                  <span className="cheaper-badge">
                    {lowest.length > 1
                      ? "Joint lowest budget"
                      : "Lowest planning budget"}
                  </span>
                )}
                <button
                  className="text-button"
                  aria-label={`Remove ${m.plan.name}`}
                  disabled={entries.length <= 2}
                  onClick={() =>
                    setEntries((e) =>
                      e.filter((row) => row.key !== r.entry.key),
                    )
                  }
                >
                  Remove
                </button>
              </div>
              <SelectField
                label={`Model at rank ${i + 1}`}
                value={m.id}
                options={choices
                  .filter(
                    (c) =>
                      c.id === m.id || !entries.some((e) => e.modelId === c.id),
                  )
                  .map((c) => ({
                    value: c.id,
                    label: c.plan.name,
                    meta: planHighlights(c.plan),
                    description: c.plan.note,
                    group: services[c.kind].provider,
                    icon: <ServiceIcon kind={c.kind} small />,
                  }))}
                onChange={(v) => {
                  updateEntry(r.entry.key, {
                    modelId: v,
                    tokenOverride: undefined,
                  });
                }}
              />
              <p className="config-caption">
                {services[m.kind].name} · {number(spec.count)} requested{" "}
                {spec.task === Task.image ? "images" : "results"} ·{" "}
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
                    {number(override ?? r.mapping.tokens)} output image tokens /
                    image ·{" "}
                    {override === undefined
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
                      label={`${m.plan.name} output tokens per image`}
                      value={override ?? r.mapping.tokens}
                      min={0}
                      max={maximums.visualTokens}
                      step={1}
                      onChange={(v) =>
                        updateEntry(r.entry.key, { tokenOverride: v })
                      }
                    />
                    <button
                      className="text-button"
                      onClick={() =>
                        updateEntry(r.entry.key, { tokenOverride: undefined })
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
          {minimum === undefined
            ? "Pricing unavailable."
            : lowest.length > 1
              ? `${lowest.length} models share the lowest displayed budget of ${money(minimum)}.`
              : `${results[0].model.plan.name} has the lowest batch budget: ${money(minimum)}.`}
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
    </section>
  );
}
