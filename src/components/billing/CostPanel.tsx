import { ArrowDown, ArrowUpRight, CircleHelp, Download } from "lucide-react";
import { useMemo } from "react";
import { categoryRows, categoryTotal } from "../../config/cost-categories";
import { Period, periodMonths } from "../../config/values";
import type { Estimate } from "../../models/model";
import { estimateRange } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { diagramDrawio, diagramMermaid, diagramPng, diagramSvg, markdownReport } from "../../utils/canvas/diagram-export";
import { downloadEstimate, downloadFile, downloadStack } from "../../utils/downloads";
import { composeManifest, kubernetesManifest } from "../../utils/manifest-export";
import { money } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";
import { ServiceIcon } from "../services/ServiceIcon";
import { limits } from "../../config/defaults";
import { NumberField, ToggleField } from "../shared/SettingsField";
import PurchaseOptions from "./PurchaseOptions";
import Allocation from "./Allocation";
import Quotation from "./Quotation";
import Ownership from "./Ownership";
import Growth from "./Growth";
import UnitCosts from "./UnitCosts";
import BillingPeriod from "./BillingPeriod";
import { openReport } from "./PrintReport";
import PricingError from "./PricingError";

export function budgetStatus(budget: number, total: number) {
  const remaining = Math.round(budget * 100) - Math.round(total * 100);
  if (remaining < 0) return money(-remaining / 100) + " over monthly budget";
  if (remaining === 0) return "Monthly budget reached";
  return money(remaining / 100) + " left this month";
}

export default function CostPanel({
  result,
  configure,
  onPricing,
}: {
  result: Estimate | null;
  configure: (id: string) => void;
  onPricing: () => void;
}) {
  const period = useWorkspace((s) => s.period);
  const error = useWorkspace((s) => s.pricingError);
  const project = useWorkspace((s) => s.project);
  const rates = useWorkspace((s) => s.rates);
  const setNotice = useWorkspace((s) => s.setNotice);
  const changeUsage = useWorkspace((s) => s.changeUsage);
  const w = project.workload;
  const range = useMemo(
    () => (rates ? estimateRange(project, rates) : null),
    [project, rates],
  );
  const multiplier = periodMonths[period];
  function exportEstimate() {
    if (!result || !range || !rates) return;
    downloadEstimate(project, rates, result, range);
    setNotice("Estimate exported with pricing and usage assumptions.");
  }
  const costCategories = result
    ? categoryRows.map((row) => ({
        ...row,
        value: categoryTotal(result, row.key),
      }))
    : [];

  return (
    <div className="workspace-costs">
      <div className="cost-period">
        <span>PLANNING ESTIMATE</span>
        <BillingPeriod />
      </div>
      <div className="workspace-cost-total" aria-live="polite">
        {result
          ? money(result.total * multiplier)
          : error
            ? "Unavailable"
            : "Calculating…"}
      </div>
      <p className="workspace-cost-unit">
        USD / {period === Period.monthly ? "month" : "year"}
      </p>
      <div className="workspace-cost-range">
        <span>Expected range</span>
        <strong>
          {range
            ? money(range.low * multiplier) +
              " – " +
              money(range.high * multiplier)
            : "—"}
        </strong>
        <small>
          ±{w.uncertainty}% traffic variation
          {period === Period.yearly ? " · 12 equal months" : ""}
        </small>
      </div>
      <PricingError />
      <div className="cost-budget">
        <NumberField
          label="Monthly budget (USD, 0 disables)"
          value={w.monthlyBudget}
          max={limits.monthlyBudget[1]}
          step={limits.monthlyBudget[2]}
          onChange={(value) => changeUsage("monthlyBudget", value)}
        />
        <div role="status">
          {result && w.monthlyBudget > 0 && (
            <strong>{budgetStatus(w.monthlyBudget, result.total)}</strong>
          )}
        </div>
      </div>
      {rates && <Growth project={project} rates={rates} />}
      {result && <UnitCosts result={result} />}
      {result && <Allocation project={project} result={result} />}
      {result && rates && <Quotation project={project} result={result} rates={rates} />}
      {result && <PurchaseOptions result={result} />}
      {result && <Ownership cloud={result.total} />}
      <div className="cost-bar" aria-label="Cost by category">
        {costCategories
          .filter((category) => category.value > 0)
          .map((category) => (
            <div
              key={category.label}
              title={category.label + ": " + money(category.value * multiplier)}
              style={{ flex: category.value, background: category.color }}
            />
          ))}
      </div>
      <div className="cost-legend">
        {costCategories.map((category) => (
          <span key={category.label}>
            <i style={{ background: category.color }} />
            {category.label}
          </span>
        ))}
      </div>
      <div className="breakdown-list">
        {result?.items.map((item) => (
          <button
            key={item.id}
            onClick={() => configure(item.id)}
            className="breakdown-row"
          >
            <ServiceIcon kind={item.kind} small />
            <span>
              {nodeLabel(project.nodes.find((n) => n.id === item.id)!)}
            </span>
            <strong>{money(item.total * multiplier)}</strong>
          </button>
        ))}
        {result?.items.length === 0 && (
          <p className="empty-breakdown">
            Add a service to see its estimated cost.
          </p>
        )}
      </div>
      <ToggleField
        label="Include eligible free allowances"
        checked={w.freeTier}
        onChange={(checked) => changeUsage("freeTier", checked)}
      />
      <div className="workspace-export-actions">
        <button
          className="button secondary"
          disabled={!result}
          onClick={exportEstimate}
        >
          <Download size={14} />
          Estimate CSV
        </button>
        <button
          className="button secondary"
          onClick={() => downloadStack(project)}
        >
          Stack JSON
          <ArrowDown size={13} />
        </button>
      </div>
      <details className="cost-plan">
        <summary>More export formats</summary>
        {project.nodes.some(n => n.data.containers?.length) && <>
          <p>Container drafts only. Review images, storage, networking and host placement before deploying.</p>
          <button className="button secondary" onClick={async () => {
            try { downloadFile("compose.yaml", await composeManifest(project), "application/yaml"); }
            catch { setNotice("Could not create the Compose draft."); }
          }}>Compose draft</button>
          <button className="button secondary" onClick={async () => {
            try { downloadFile("deployments.yaml", await kubernetesManifest(project), "application/yaml"); }
            catch { setNotice("Could not create the Kubernetes draft."); }
          }}>Kubernetes draft</button>
        </>}
        <button className="button secondary" disabled={!result} onClick={async () => {
          if (!result) return;
          try { downloadFile("costviz-diagram.png", await diagramPng(project, result), "image/png"); }
          catch { setNotice("PNG export failed. Try Diagram SVG."); }
        }}><Download size={14} /> Diagram PNG</button>
        <button className="button secondary" disabled={!result}
          onClick={() => result && downloadFile("costviz-report.md", markdownReport(project, result), "text/markdown")}>
          <Download size={14} /> Markdown
        </button>
        <button className="button secondary"
          onClick={() => downloadFile("costviz-diagram.drawio", diagramDrawio(project), "application/xml")}>
          <Download size={14} /> Draw.io
        </button>
        <button className="button secondary"
          onClick={() => downloadFile("costviz-diagram.mmd", diagramMermaid(project), "text/plain")}>
          <Download size={14} /> Mermaid
        </button>
      </details>
      <button className="button secondary" disabled={!result}
        onClick={() => result && downloadFile("costviz-diagram.svg", diagramSvg(project, result), "image/svg+xml")}>
        <Download size={14} /> Diagram SVG
      </button>
      <button className="button secondary" disabled={!result || !rates}
        onClick={() => {
          if (result && rates && !openReport({ project, result, rates }))
            setNotice("Allow pop-ups to open the printable report.");
        }}>Print / PDF / HTML report</button>
      <button className="workspace-assumptions" onClick={onPricing}>
        <CircleHelp size={14} />
        Pricing & assumptions
        <ArrowUpRight size={12} />
      </button>
    </div>
  );
}
