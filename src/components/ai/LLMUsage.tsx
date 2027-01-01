import { llmLabels as labels, limits } from "../../config/defaults";
import { Field } from "../../config/values";
import { compact } from "../../utils/format";
import { NumberField } from "../shared/SettingsField";

import type { Workload } from "../../models/model";
import { llmUsage } from "../../utils/ai/llm";

export default function LLMUsage({
  workload,
  onChange,
}: {
  workload: Workload;
  onChange: (field: keyof typeof labels, value: number) => void;
}) {
  const u = llmUsage(workload);
  return (
    <section className="llm-usage">
      <h3>LLM usage · shared across comparisons</h3>
      <div className="config-fields">
        {Object.entries(labels).map(([field, label]) => (
          <NumberField
            key={field}
            label={label}
            value={workload[field as keyof typeof labels]}
            min={0}
            max={
              field === Field.cacheReadPercent
                ? 100 - workload.cacheWritePercent
                : field === Field.cacheWritePercent
                  ? 100 - workload.cacheReadPercent
                  : limits[field as keyof typeof labels][1]
            }
            step={1}
            onChange={(value) => onChange(field as keyof typeof labels, value)}
          />
        ))}
      </div>
      <p className="config-caption">
        <strong>
          {compact(u.calls)} base tasks · {compact(u.input)} input ·{" "}
          {compact(u.output)} output tokens / month
        </strong>
        <br />
        Include system prompts, history, retries and reasoning in your averages.
        Cached reads and writes are disjoint shares of total input, not extra
        tokens. Cache eligibility and hits are assumptions. Each AI node
        receives its selected share of this workload.
      </p>
    </section>
  );
}
