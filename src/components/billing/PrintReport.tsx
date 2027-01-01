import { createRoot } from "react-dom/client";
import { categoryRows, categoryTotal } from "../../config/cost-categories";
import { profileOf, regionalSnapshotDate } from "../../config/catalog";
import type { Project, Estimate, Rates } from "../../models/model";
import { diagramSvg } from "../../utils/canvas/diagram-export";
import { money, number } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";

type Report = { project: Project; result: Estimate; rates: Rates };

export function PrintReport({ project, result, rates }: Report) {
  const w = project.workload;
  const nodes = new Map(project.nodes.map((node) => [node.id, node]));
  return (
    <main>
      <style>{`
        body { margin: 5%; color: #15243d; font: 14px/1.5 Arial, sans-serif; overflow-wrap: anywhere; }
        button { float: right; padding: 10px; cursor: pointer; }
        h1, h2 { line-height: 1.2; }
        strong { color: #176558; }
        img { display: block; width: 100%; height: auto; max-height: 52vh; object-fit: contain; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { text-align: right; padding: 7px 3px; border-bottom: 1px solid #dae1eb; }
        tr { break-inside: avoid; }
        tr > :first-child { text-align: left; width: 25%; }
        small { display: block; font-weight: normal; }
        @media print {
          button { display: none; }
          body { margin: 0; }
          table { font-size: 9pt; }
          h2 { break-after: avoid; }
          img { max-height: 45vh; }
        }
      `}</style>
      <button onClick={(event) => event.currentTarget.ownerDocument.defaultView?.print()}>Print / Save as PDF</button>
      <p>CostViz · Base snapshot {rates.checkedAt} · Regional refresh {regionalSnapshotDate}</p>
      <h1>{project.name || "Untitled stack"}</h1>
      <h2><strong>{money(result.total)} / month</strong> · USD planning estimate</h2>
      <p>{number(w.users)} users · {number(result.apiRequests)} API requests · {number(result.downloads)} downloads · {number(w.storageGB)} GB stored</p>
      <p>Eligible free allowances {w.freeTier ? "included" : "excluded"} · {w.monthlyBudget ? money(w.monthlyBudget) + " monthly budget" : "No monthly budget"}</p>
      <img alt="Architecture diagram" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(diagramSvg(project, result))} />
      <h2>Monthly charges by service</h2>
      <table>
        <thead><tr><th>Service</th>{categoryRows.map((row) => <th key={row.key}>{row.label}</th>)}<th>Total</th></tr></thead>
        <tbody>
          {result.items.map((item) => {
            const node = nodes.get(item.id)!;
            const profile = profileOf(node);
            return <tr key={item.id}>
              <th scope="row">{nodeLabel(node)}<small>{profile.provider} · {profile.region}</small></th>
              {categoryRows.map(({ key }) => <td key={key}>{money(item[key])}</td>)}
              <td>{money(item.total)}</td>
            </tr>;
          })}
          <tr><th scope="row">Total</th>{categoryRows.map(({ key }) => <td key={key}>{money(categoryTotal(result, key))}</td>)}<th>{money(result.total)}</th></tr>
        </tbody>
      </table>
      <p>Based on configured plans, prices and usage. Check provider terms, discounts, tax and unmodeled charges before purchasing.</p>
    </main>
  );
}

export function openReport(report: Report) {
  const preview = window.open("", "_blank");
  if (!preview) return false;
  preview.opener = null;
  preview.document.title = "CostViz · " + report.project.name;
  createRoot(preview.document.body).render(<PrintReport {...report} />);
  return true;
}
