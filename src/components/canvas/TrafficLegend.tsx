import {
  ArrowRight,
  ArrowLeft,
  Globe2,
  LockKeyhole,
  Pause,
  Play,
  Route,
  Settings2,
  X,
} from "lucide-react";
import type { TrafficFlowEdge } from "./TrafficEdge";
import { flowTitle } from "../../utils/canvas/traffic-flow";
import RichSelect from "../shared/RichSelect";
import { money } from "../../utils/format";

export default function TrafficLegend({
  active,
  onToggle,
  edges,
  trace,
  onTrace,
}: {
  active: boolean;
  onToggle: () => void;
  edges: TrafficFlowEdge[];
  trace: string;
  onTrace: (id: string) => void;
}) {
  const data = edges.find((e) => e.id === trace)?.data;
  const flow = data?.flow;
  if (!edges.length) return null;
  return (
    <>
      <div className="flow-toolbar">
        <RichSelect
          label="Trace a connection"
          value={trace}
          onChange={onTrace}
          options={[
            {
              value: "",
              label: "All routes",
              icon: <Route size={17} />,
              description: "Show every connection on the canvas.",
            },
            ...edges.map((e) => {
              const f = e.data!.flow;
              return {
                value: e.id,
                icon: f.internet ? (
                  <Globe2 size={16} />
                ) : (
                  <LockKeyhole size={16} />
                ),
                label:
                  f.source +
                  (f.forward && f.back
                    ? " ⇄ "
                    : f.back
                      ? " ← "
                      : f.forward
                        ? " → "
                        : " · ") +
                  f.target,
                description: flowTitle(f),
              };
            }),
          ]}
        />
        {trace && (
          <button aria-label="Show all routes" onClick={() => onTrace("")}>
            <X size={17} />
          </button>
        )}
        <button
          aria-label={active ? "Pause traffic" : "Resume traffic"}
          title={active ? "Pause traffic" : "Resume traffic"}
          onClick={onToggle}
        >
          {active ? <Pause size={16} /> : <Play size={16} />}
        </button>
        {flow && data && (
          <section className="flow-detail" aria-live="polite">
            <header>
              {flow.internet ? <Globe2 size={15} /> : <LockKeyhole size={15} />}{" "}
              {data.providerBoundary.trafficLabel}{" "}
              <button aria-label="Edit route traffic" onClick={data.onInspect}>
                <Settings2 size={15} />
              </button>
            </header>
            <div>
              <ArrowRight size={16} />{" "}
              <span>
                {flow.source} → {flow.target}
              </span>
              <b>{flow.forward || "–"}</b>
            </div>
            <div>
              <ArrowLeft size={16} />{" "}
              <span>
                {flow.target} → {flow.source}
              </span>
              <b>{flow.back || "–"}</b>
            </div>
            <small>
              {flow.modeled
                ? "Workload estimate · illustrative flow"
                : !flow.forward && !flow.back
                  ? "No traffic entered · edit route to add GB"
                  : "Monthly transfer · " + money(data.traffic?.total ?? 0)}
            </small>
          </section>
        )}
      </div>
      <details className="traffic-legend">
        <summary>
          Flow key{" "}
          <span>
            <ArrowRight size={15} /> Forward <ArrowLeft size={15} /> Return
          </span>
        </summary>
        <p>
          Blue arrows travel from source to destination. Orange arrows travel
          back. A solid blue line crosses the internet, green stays private.
          Dotted gray links have no modeled activity.
        </p>
        <p>
          Choose a route above to isolate it and see both directions. Open
          Connections for ingress rates, egress and processing costs.
        </p>
        <small>
          Arrows illustrate monthly estimates, not live traffic. Workload
          previews do not add charges.
        </small>
      </details>
    </>
  );
}
