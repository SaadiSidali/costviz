import { useState } from "react";
import { ProjectLimits } from "../../config/values";
import { allocationKeys, type AllocationKey, type Estimate, type Project } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { money } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";
import { NumberField, SelectField, TextField } from "../shared/SettingsField";

export function labelSelection(project: Project, key: AllocationKey, label: string) {
  return {
    ...project, nodes: project.nodes.map(n => n.selected && n.id !== "users" ? {
      ...n, data: { ...n.data, allocation: { ...n.data.allocation, [key]: label.trim() } },
    } : n),
  };
}

export function allocate(project: Project, result: Estimate, key: AllocationKey) {
  const totals = new Map<string, number>();
  const tags = new Map(project.nodes.map(n => [n.id, n.data.allocation?.[key] ?? ""]));
  for (const item of result.items) {
    const label = tags.get(item.id) ?? "";
    totals.set(label, (totals.get(label) ?? 0) + item.total);
  }
  return totals;
}

export default function Allocation({ project, result }: { project: Project; result: Estimate }) {
  const [key, setKey] = useState<AllocationKey>("Environment");
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState(false);
  const setProject = useWorkspace(s => s.setProject);
  const readOnly = useWorkspace(s => s.readOnly);
  const count = project.nodes.filter(n => n.selected && n.id !== "users").length;
  const budgets = project.environmentBudgets ?? {};
  const totals = open ? allocate(project, result, key) : new Map<string, number>();
  return <details className="cost-plan" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Cost allocation & environment budgets</summary>
    {open && <>
      <SelectField label="Group monthly costs by" value={key} options={allocationKeys.map(value => ({ value, label: value }))}
        onChange={value => { setKey(value as AllocationKey); setLabel(""); }} />
      <p>Assign one label per service in each view. Labels and budgets are saved with the stack.</p>
      <dl>{[...totals].map(([label, total]) => <div key={label}>
        <dt>{label || "Unassigned"}</dt><dd>{money(total)}</dd>
      </div>)}</dl>
      <fieldset className="host-container" disabled={readOnly}>
        {count > 0 ? <>
          <TextField key={key} label={key + " for " + count + " selected services"} value={label}
            maxLength={60} allowEmpty onChange={setLabel} />
          <button className="button secondary" onClick={() => {
            if (label.trim()) setProject(p => labelSelection(p, key, label));
          }}>Apply to selection</button>
          <button className="button secondary" onClick={() => setProject(p => labelSelection(p, key, ""))}>
            Clear {key.toLowerCase()} on selection
          </button>
        </> : <p>Ctrl/Cmd-click services to edit several labels together.</p>}
        {key === "Environment" && [...new Set([...totals.keys(), ...Object.keys(budgets)])]
          .filter(Boolean).map(label => {
            if (!Object.hasOwn(budgets, label) && Object.keys(budgets).length >= ProjectLimits.nodes)
              return <p key={label}>Clear an old budget before adding {label}.</p>;
            const budget = Object.hasOwn(budgets, label) ? budgets[label] : 0;
            const total = Math.round((totals.get(label) ?? 0) * 100) / 100;
            return <div key={label}>
              <NumberField label={label + " budget (USD, 0 disables)"} value={budget} step={0.01} onChange={value => setProject(p => {
                const next = { ...p.environmentBudgets, [label]: value };
                if (!value) delete next[label];
                return { ...p, environmentBudgets: next };
              })} />
              {!!budget && <p role="status">{money(Math.abs(budget - total))} {total > budget ? "over budget" : "remaining"}</p>}
            </div>;
          })}
        {project.nodes.filter(n => n.id !== "users").map(n => <TextField key={key + ":" + n.id}
          label={nodeLabel(n) + " · " + n.id} allowEmpty maxLength={60} placeholder={key}
          value={n.data.allocation?.[key] ?? ""} onChange={value => setProject(p => ({
            ...p, nodes: p.nodes.map(node => node.id === n.id ? {
              ...node, data: { ...node.data, allocation: { ...node.data.allocation, [key]: value.trim() } },
            } : node),
          }))} />)}
      </fieldset>
    </>}
  </details>;
}
