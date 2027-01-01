import { aiTasks, workflowFields } from "../../config/ai";
import { planOf, profileOf, services } from "../../config/catalog";
import { configLimits } from "../../config/defaults";
import { Field, Task } from "../../config/values";
import { aiBreakdown, aiTaskOf } from "../../utils/ai/llm";
import { compact, money, number } from "../../utils/format";
import { NumberField, SelectField } from "../shared/SettingsField";

import type {
  Rates,
  ServiceConfig,
  StackNode,
  Workload,
} from "../../models/model";

export default function AIWorkflow({
  node,
  workload,
  rates,
  onChange,
}: {
  node: StackNode;
  workload: Workload;
  rates?: Rates;
  onChange: (node: StackNode) => void;
}) {
  const p = profileOf(node),
    s = services[node.data.kind],
    plan = planOf(node.data.kind, p),
    c = node.data.config,
    t = aiTaskOf(node);
  const config = (key: keyof ServiceConfig, value: number) =>
    onChange({
      ...node,
      data: { ...node.data, config: { ...c, [key]: value } },
    });
  const detail = rates ? aiBreakdown(node, workload, rates) : undefined;
  const fields = workflowFields(t, plan.rates.aiSearch === undefined);
  return (
    <section className="ai-workflow">
      <h3>What are you planning to do?</h3>
      <SelectField
        label="AI task"
        value={t}
        options={aiTasks
          .filter(
            (o) =>
              o.value !== Task.vision || s.plans.some((x) => x.llm?.vision),
          )
          .filter(
            (o) =>
              o.value !== Task.image ||
              s.plans.some((x) => x.rates.imageOutputToken !== undefined),
          )}
        onChange={(value) => {
          const next = s.plans.find((x) =>
            value === Task.image
              ? x.rates.imageOutputToken !== undefined
              : value === Task.vision
                ? x.llm?.vision && x.rates.imageOutputToken === undefined
                : x.rates.imageOutputToken === undefined,
          );
          if (!next) return;
          const needsPlan =
            (value === Task.image) !==
              (plan.rates.imageOutputToken !== undefined) ||
            (value === Task.vision && !plan.llm?.vision);
          onChange({
            ...node,
            data: {
              ...node.data,
              profile: {
                ...p,
                aiTask: value as NonNullable<typeof p.aiTask>,
                ...(needsPlan ? { plan: next.id, rates: {} } : {}),
              },
              config: {
                ...c,
                ...(value === Task.vision && c.aiInputImages === 0
                  ? { aiInputImages: 1 }
                  : {}),
                ...(value === Task.image && needsPlan
                  ? {
                      aiImageOutputTokens:
                        next.llm?.imagePresets?.[0]?.tokens ?? 1120,
                    }
                  : {}),
              },
            },
          });
        }}
      />
      <p className="config-caption">
        {aiTasks.find((o) => o.value === t)?.description} Task selection can
        switch to a compatible model within this service; shared token
        assumptions stay yours.
      </p>
      {!s.plans.some((x) => x.rates.imageOutputToken !== undefined) && (
        <p className="database-note">
          This service has no image-generation plan. Image understanding returns
          text; it does not create images. Add an OpenAI or Google Gemini image
          model to create images.
        </p>
      )}
      <div className="config-fields">
        {fields.map(([key, label]) => (
          <NumberField
            key={key}
            label={label}
            value={c[key]}
            min={configLimits[key][0]}
            max={configLimits[key][1]}
            step={
              key === Field.aiSearchPrice || key === Field.aiOverheadPercent
                ? "any"
                : 1
            }
            onChange={(v) => config(key, v)}
          />
        ))}
      </div>
      {t === Task.image && !!plan.llm?.imagePresets?.length && (
        <SelectField
          label="Image output size preset"
          value={String(c.aiImageOutputTokens)}
          options={[
            ...plan.llm.imagePresets.map((x) => ({
              value: String(x.tokens),
              label: x.label,
              description:
                "Sets image output tokens. Text prompt, references and reasoning remain separately billed.",
            })),
            ...(!plan.llm.imagePresets.some(
              (x) => x.tokens === c.aiImageOutputTokens,
            )
              ? [
                  {
                    value: String(c.aiImageOutputTokens),
                    label: "Custom image-token budget",
                    description: "Your editable size/quality token assumption.",
                  },
                ]
              : []),
          ]}
          onChange={(v) => config("aiImageOutputTokens", Number(v))}
        />
      )}
      <p className="database-note">
        Prompt text excludes the document/image inputs added above. Visual
        tokens depend on resolution, detail and tokenizer; use the provider
        calculator or measured usage. Include search results and tool schemas in
        prompt text. This planner estimates actions; it does not perform them.
      </p>
      {detail && (
        <>
          <h3>Estimated actions & monthly charges</h3>
          <p>
            {compact(detail.tasks)} tasks × {c.aiSteps} steps ={" "}
            <strong>{compact(detail.calls)} model calls / month</strong>.{" "}
            {number(detail.promptTokens)} total input tokens per step, including
            media/documents.{" "}
            {detail.longContext
              ? "Long-context prices apply."
              : "Base context prices apply."}
          </p>
          {plan.llm?.contextTokens &&
            detail.promptTokens + workload.outputTokens >
              plan.llm.contextTokens && (
              <p className="database-note">
                Input plus expected output exceeds this route's listed context.
                Reduce the workload or choose another model; this budget is not
                a valid request configuration.
              </p>
            )}
          <div className="ai-action-list">
            {detail.rows
              .filter(
                (r) =>
                  r.quantity > 0 && (r.cost > 0 || r.action.includes("image")),
              )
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
          <p className="pricing-reference">
            {(detail.tasks ? detail.total / detail.tasks : 0).toLocaleString(
              "en-US",
              { style: "currency", currency: "USD", maximumFractionDigits: 6 },
            )}{" "}
            / task ·{" "}
            {money(detail.tasks ? (detail.total / detail.tasks) * 1000 : 0)} /
            1K tasks · <strong>{money(detail.total)} / month</strong>
          </p>
        </>
      )}
      <p className="config-caption">
        {plan.llm?.creator && `Model creator: ${plan.llm.creator}. `}Billed
        route: {s.provider}. Prices reviewed {plan.llm?.checkedAt}.{" "}
        <a href={plan.llm?.source ?? s.source} target="_blank" rel="noreferrer">
          Model pricing source ↗
        </a>
        . Taxes, OCR/retrieval/storage, execution sandboxes and unsupported
        modalities need separate budgets. Overhead is an editable assumption,
        not an automatic provider surcharge.
      </p>
    </section>
  );
}
