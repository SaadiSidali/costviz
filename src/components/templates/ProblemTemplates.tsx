import { ArrowUpRight, Check, ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import { Service } from "../../config/catalog";
import {
  architectureVariants,
  breakdownProblems,
  breakdownReviewDate,
  breakdownSource,
  makeBreakdownProject,
} from "../../config/system-design-templates";
import { cloudOptions, initialProblem } from "../../config/templates";
import type { Project, Rates } from "../../models/model";
import { estimate } from "../../models/model";
import { money } from "../../utils/format";
import { ServiceIcon } from "../services/ServiceIcon";
import { SelectField } from "../shared/SettingsField";

export default function ProblemTemplates({
  selected,
  onChoose,
  rates,
}: {
  selected: string | undefined;
  onChoose: (project: Project | null) => void;
  rates?: Rates;
}) {
  const [problemId, setProblemId] = useState<string>(initialProblem);
  const [cloud, setCloud] = useState<(typeof cloudOptions)[number]["value"]>(
    cloudOptions[0].value,
  );
  const problem = breakdownProblems.find((p) => p.id === problemId)!;
  const choices = useMemo(
    () =>
      ["vps", "hybrid", cloud].map((variant) => {
        const tier = architectureVariants.find((v) => v.id === variant)!;
        const project = makeBreakdownProject(problemId, tier.id);
        return {
          tier,
          project,
          cost: rates ? estimate(project, rates).total : null,
        };
      }),
    [problemId, cloud, rates],
  );
  return (
    <section
      className="problem-templates"
      aria-labelledby="problem-templates-title"
    >
      <h3 id="problem-templates-title">Hello Interview problems</h3>
      <p className="settings-hint">
        {breakdownProblems.length} free breakdowns · 3 tiers · separate AWS,
        Azure and Google Cloud starters. Access checked {breakdownReviewDate}.
        Original Costviz architectures; Premium-only designs are excluded.
      </p>
      <div className="problem-template-filters">
        <SelectField
          label="System design problem"
          value={problemId}
          options={breakdownProblems.map((p) => ({
            value: p.id,
            label: p.name,
            meta: p.difficulty,
            description: p.summary,
          }))}
          onChange={(id) => {
            setProblemId(id);
            onChoose(null);
          }}
        />
        <SelectField
          label="Managed cloud provider"
          value={cloud}
          options={cloudOptions}
          onChange={(id) => {
            setCloud(id as typeof cloud);
            onChoose(null);
          }}
        />
      </div>
      <p className="problem-source">
        {problem.summary}{" "}
        <a href={breakdownSource(problem)} target="_blank" rel="noreferrer">
          Read free breakdown <ExternalLink size={12} />
        </a>
      </p>
      <div className="template-grid problem-tier-grid">
        {choices.map(({ tier, project, cost }, index) => (
          <button
            key={tier.id}
            className={`template-card ${selected === project.name ? "chosen" : ""}`}
            onClick={() => onChoose(project)}
            aria-pressed={selected === project.name}
          >
            <span className="eyebrow">TIER {index + 1}</span>
            <strong>{tier.name}</strong>
            <span className="problem-template-cost">
              {cost === null ? "Pricing unavailable" : `${money(cost)} / month`}
            </span>
            <p>{tier.description}</p>
            <span className="template-icons">
              {[
                ...new Set(
                  project.nodes
                    .filter((n) => n.data.kind !== Service.users)
                    .map((n) => n.data.kind),
                ),
              ]
                .slice(0, 4)
                .map((kind) => (
                  <ServiceIcon key={kind} kind={kind} small />
                ))}
            </span>
            <span className="template-select">
              {selected === project.name ? "Selected" : "Choose template"}
              {selected === project.name ? (
                <Check size={15} />
              ) : (
                <ArrowUpRight size={15} />
              )}
            </span>
          </button>
        ))}
      </div>
      <div className="problem-template-notes">
        <p>
          <strong>Design:</strong> {problem.design}
        </p>
        <p>
          <strong>When to upgrade:</strong> {problem.upgrade}
        </p>
        <p>
          <strong>Shared workload:</strong> 1,000 monthly users, 100 API calls
          per user;
          {problem.objects
            ? ` 5 downloads per user, ${choices[0].project.workload.fileMB} MB each, 100 GB of files and 1,000 uploads.`
            : " no file downloads."}{" "}
          Every tier uses these same editable MVP assumptions. Free allowances
          are off.
        </p>
        <p>
          <strong>Budget limits:</strong> Single VPS components share one host
          bill and its disk; file bytes live on that disk. No offsite backup or
          failover is included in that tier. Clear shared software's zero rate
          overrides if moving it to a separate host. Managed API capacity starts
          at two always-on containers; workers have a separate capacity budget.
          SQL starts at 20 GB or the plan minimum, with an HA plan in the
          managed cloud tier where available. These are starter budgets, not
          capacity or availability guarantees, and not a globally
          cheapest-provider claim.
        </p>
        <p>
          Connections include illustrative API and database payloads; other
          backend, replication, queue and processing traffic needs review.
          Backups, observability, domains, taxes, managed-database public IPv4,
          payment/maps/SMS fees and extra sandbox/encoding capacity need
          separate budgets. Browser estimates do not deploy infrastructure.
          Loading replaces the current canvas and workload.
        </p>
      </div>
    </section>
  );
}
