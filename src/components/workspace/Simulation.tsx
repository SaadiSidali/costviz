import { useMemo, useState } from "react";
import { useWorkspace } from "../../store/workspace-store";
import { criticalPaths, simulate } from "../../utils/canvas/simulation";
import { number } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";
import { NumberField, ToggleField } from "../shared/SettingsField";

export default function Simulation() {
  const project = useWorkspace((s) => s.project);
  const failures = useMemo(() => criticalPaths(project), [project]);
  const [requests, setRequests] = useState(100);
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [offline, setOffline] = useState(new Set<string>());
  const baseline = simulate(project, requests, limits);
  const load = offline.size ? simulate(project, requests, limits, offline) : baseline;
  return (
    <div className="cost-plan">
      <NumberField label="Incoming requests per second" value={requests} onChange={setRequests} />
      <p>Traffic splits equally among next-hop services on shortest paths from the audience. Back edges and same-level links are ignored. Limits cap forwarded traffic. Zero means unlimited.</p>
      <p>Offline services are removed from routing. Remaining paths share the load, assuming automatic rerouting. Reachability alone cannot guarantee application availability.</p>
      {offline.size > 0 && <button className="button secondary" onClick={() => setOffline(new Set())}>Restore all services</button>}
      <details>
        <summary>Single points of failure · {failures.size}</summary>
        <p>Each finding removes one service from the healthy graph and lists other services that lose every path from the audience. Check whether an independent route or failover is needed.</p>
        {project.nodes.filter((n) => failures.has(n.id)).map((n) => (
          <p key={n.id}><strong>{nodeLabel(n)}</strong> isolates {project.nodes
            .filter((target) => failures.get(n.id)!.includes(target.id)).map(nodeLabel).join(", ")}</p>
        ))}
      </details>
      <p>This session-only scenario leaves the bill unchanged.</p>
      {project.nodes.filter((n) => n.id !== "users").map((n) => {
        const value = load.get(n.id);
        const before = baseline.get(n.id);
        const failed = offline.has(n.id);
        const limit = limits[n.id] ?? 0;
        return (
          <fieldset key={n.id} className="host-container">
            <legend>{nodeLabel(n)}</legend>
            <ToggleField label="Simulate outage" checked={failed} onChange={(checked) => {
              const next = new Set(offline);
              if (checked) next.add(n.id);
              else next.delete(n.id);
              setOffline(next);
            }} />
            <strong>{failed ? "Offline" : value === undefined
              ? before === undefined ? "No audience path" : "Lost audience path"
              : number(value) + " requests/s"}</strong>
            {before !== undefined && before !== value && <p>Healthy baseline · {number(before)} requests/s</p>}
            {value !== undefined && limit > 0 && value > limit &&
              <p role="status">Bottleneck · {number(value - limit)} requests/s above capacity</p>}
            <NumberField label="Capacity (requests/s)" value={limit}
              onChange={(v) => setLimits({ ...limits, [n.id]: v })} />
          </fieldset>
        );
      })}
    </div>
  );
}
