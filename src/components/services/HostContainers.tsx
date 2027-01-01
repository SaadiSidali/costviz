import type { StackNode } from "../../models/model";
import { allocated, maxContainers, resourceKeys, resources, type Container } from "../../utils/containers";
import { NumberField, TextField } from "../shared/SettingsField";

export default function HostContainers({ node, onChange }: {
  node: StackNode;
  onChange: (node: StackNode) => void;
}) {
  const { containers = [], config } = node.data;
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
