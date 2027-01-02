import { useState } from "react";
import { money, number } from "../../utils/format";
import { NumberField } from "../shared/SettingsField";

type Strategy = { restore: number; lag: number; monthly: number };

export function recovery(strategy: Strategy, incidents: number, lossPerHour: number, rto: number, rpo: number) {
  const minutes = Math.min(365 * 1440, strategy.restore * incidents);
  const exposure = minutes / 60 * lossPerHour;
  return {
    minutes, exposure, annual: strategy.monthly * 12 + exposure,
    availability: (1 - minutes / (365 * 1440)) * 100,
    meetsTime: strategy.restore <= rto, meetsData: strategy.lag <= rpo,
  };
}

export default function Recovery() {
  const [incidents, setIncidents] = useState(2);
  const [loss, setLoss] = useState(0);
  const [rto, setRto] = useState(60);
  const [rpo, setRpo] = useState(15);
  const [plans, setPlans] = useState({
    "Active-passive": { restore: 60, lag: 15, monthly: 0 },
    "Active-active": { restore: 5, lag: 1, monthly: 0 },
  });
  return <details className="cost-plan">
    <summary>Disaster recovery comparison</summary>
    <p>Example scenarios for a 365-day year. Replace the assumptions with measured failover times, replication lag and incremental costs. These inputs stay separate from the stack bill.</p>
    <NumberField label="Outages per year" value={incidents} step={1} onChange={setIncidents} />
    <NumberField label="Downtime cost (USD/hour)" value={loss} step={0.01} onChange={setLoss} />
    <NumberField label="Recovery time objective (minutes)" value={rto} onChange={setRto} />
    <NumberField label="Recovery point objective (minutes of data loss)" value={rpo} onChange={setRpo} />
    {Object.entries(plans).map(([name, plan]) => {
      const update = (patch: Partial<Strategy>) => setPlans(previous => ({
        ...previous, [name]: { ...plan, ...patch },
      }));
      const result = recovery(plan, incidents, loss, rto, rpo);
      return <fieldset className="host-container" key={name}>
        <legend>{name}</legend>
        <NumberField label="Downtime per outage (minutes)" value={plan.restore} onChange={restore => update({ restore })} />
        <NumberField label="Potential data loss (minutes)" value={plan.lag} onChange={lag => update({ lag })} />
        <NumberField label="Extra infrastructure (USD/month)" step={0.01} value={plan.monthly} onChange={monthly => update({ monthly })} />
        <p role="status">RTO {result.meetsTime ? "met" : "missed"} · RPO {result.meetsData ? "met" : "missed"}</p>
        <dl>
          <div><dt>Downtime/year</dt><dd>{number(result.minutes)} min</dd></div>
          <div><dt>Estimated availability</dt><dd>{result.availability.toFixed(5)}%</dd></div>
          <div><dt>Downtime exposure/year</dt><dd>{money(result.exposure)}</dd></div>
          <div><dt>Extra cost + exposure/year</dt><dd>{money(result.annual)}</dd></div>
        </dl>
      </fieldset>;
    })}
    <p>Assumes non-overlapping outages of equal duration. Availability excludes other causes of downtime. Data loss is assessed separately from costs.</p>
  </details>;
}
