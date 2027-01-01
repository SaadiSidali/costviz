import type { StackNode } from "../../models/model";
import { useMemo } from "react";
import { useWorkspace } from "../../store/workspace-store";
import { estimate } from "../../models/model";
import { money } from "../../utils/format";
import { allocated, fitHost, maxContainers, resourceKeys, resources, type Container } from "../../utils/containers";
import { NumberField, TextField } from "../shared/SettingsField";

export default function HostContainers({ node, onChange }: {
  node: StackNode;
  onChange: (node: StackNode) => void;
}) {
  const { containers = [], config } = node.data;
  const project = useWorkspace((s) => s.project);
  const rates = useWorkspace((s) => s.rates);
  const offer = useMemo(() => {
    const fitted = fitHost(node);
    if (!rates || !fitted) return;
    const nodes = project.nodes.map((n) => n.id === node.id ? fitted : n);
    const savings = estimate(project, rates).total - estimate({ ...project, nodes }, rates).total;
    if (savings >= 0.005) return { fitted, savings };
  }, [node, project, rates]);
  const save = (items: Container[]) =>
    onChange({ ...node, data: { ...node.data, containers: items } });
  const update = (index: number, patch: Partial<Container>) =>
    save(containers.map((item, i) => i === index ? { ...item, ...patch } : item));

  return (
    <details className="cost-plan">
      <summary>Shared host · {containers.length} containers</summary>
      <p>Allocations repeat on each host and add no separate charge. Include OS overhead as a reservation. Separate canvas services still incur their own costs.</p>
      <dl aria-live="polite">
        {resourceKeys.map((key) => {
          const used = allocated(containers, key);
          const left = Number((config[key] - used).toFixed(9));
          return (
            <div key={key}>
              <dt>{resources[key]}</dt>
              <dd>{used} / {config[key]} · {left < 0 ? "Over by " + -left : left + " free"}</dd>
            </div>
          );
        })}
      </dl>
      {offer && (
        <div>
          <strong>Potential savings · {money(offer.savings)}/mo</strong>
          <p>{resourceKeys.map((key) => offer.fitted.data.config[key] + " " + resources[key]).join(" · ")}</p>
          <p>Uses only listed reservations. Include all workloads, disk data and headroom before resizing this estimate.</p>
          <button className="button secondary" onClick={() => onChange(offer.fitted)}>Use suggested size</button>
        </div>
      )}
      {containers.map((item, i) => (
        <fieldset key={i} className="host-container">
          <legend>Container {i + 1}</legend>
          <TextField label="Name" maxLength={80} value={item.name} onChange={(name) => update(i, { name })} />
          {resourceKeys.map((key) => (
            <NumberField key={key} label={resources[key]} value={item[key]}
              onChange={(v) => update(i, { [key]: v })} />
          ))}
          <button className="button secondary" aria-label={"Remove " + item.name}
            onClick={() => save(containers.filter((_, j) => i !== j))}>Remove</button>
        </fieldset>
      ))}
      <button className="button secondary" disabled={containers.length >= maxContainers}
        onClick={() => save([...containers, { name: "App " + (containers.length + 1), vcpu: 0.25, ramGB: 0.5, diskGB: 1 }])}>
        Add container
      </button>
    </details>
  );
}
