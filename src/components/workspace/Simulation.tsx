import { useState } from "react";
import { useWorkspace } from "../../store/workspace-store";
import { simulate } from "../../utils/canvas/simulation";
import { number } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";
import { NumberField } from "../shared/SettingsField";

export default function Simulation() {
  const project = useWorkspace((s) => s.project);
  const [requests, setRequests] = useState(100);
  const [limits, setLimits] = useState<Record<string, number>>({});
  const load = simulate(project, requests, limits);
  return (
    <div className="cost-plan">
      <NumberField label="Incoming requests per second" value={requests} onChange={setRequests} />
      <p>Traffic splits equally among next-hop services on shortest paths from the audience. Back edges and same-level links are ignored. Limits cap forwarded traffic. Zero means unlimited.</p>
      <p>This session-only scenario leaves the bill unchanged.</p>
      {project.nodes.filter((n) => n.id !== "users").map((n) => {
        const value = load.get(n.id);
        const limit = limits[n.id] ?? 0;
        return (
          <fieldset key={n.id} className="host-container">
            <legend>{nodeLabel(n)}</legend>
            <strong>{value === undefined ? "No audience path" : number(value) + " requests/s"}</strong>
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
