import { useState } from "react";
import { estimate, type Project, type Rates, type Workload } from "../../models/model";
import { money, number } from "../../utils/format";
import { NumberField } from "../shared/SettingsField";

export function crossover(costDifference: (users: number) => number, max: number) {
  let last = 0;
  let sign = 0;
  for (let i = 0; i <= 40; i++) {
    const users = Math.round(max * i / 40);
    const next = Math.sign(costDifference(users));
    if (!next) continue;
    if (sign && sign !== next) return [last, users];
    last = users;
    sign = next;
  }
}

export function migrationReturn(monthlyCents: number, upfrontCents: number, months: number) {
  const net = monthlyCents * months - upfrontCents;
  return {
    net: net / 100,
    payback: monthlyCents > 0 ? Math.ceil(upfrontCents / monthlyCents) : null,
    roi: upfrontCents ? net / upfrontCents * 100 : null,
  };
}

export default function BreakEven({ left, right, workload, rates }: {
  left: Project; right: Project; workload: Workload; rates: Rates;
}) {
  const [open, setOpen] = useState(false);
  const [migration, setMigration] = useState(0);
  const [rate, setRate] = useState(0);
  const [hours, setHours] = useState(0);
  const [leftHours, setLeftHours] = useState(0);
  const [rightHours, setRightHours] = useState(0);
  const [months, setMonths] = useState(12);
  if (!open) return <button className="button secondary" onClick={() => setOpen(true)}>Explore break-even</button>;
  const difference = (users: number) => {
    const shared = { ...workload, users };
    const cents = (p: Project) => Math.round(estimate({ ...p, workload: shared }, rates).total * 100);
    return cents(left) - cents(right) + Math.round(leftHours * rate * 100) - Math.round(rightHours * rate * 100);
  };
  const max = Math.max(1000, 2 * workload.users);
  const range = crossover(difference, max);
  const saving = difference(workload.users);
  const upfront = Math.round(migration * 100) + Math.round(hours * rate * 100);
  const { net, payback, roi } = migrationReturn(saving, upfront, months);
  return (
    <section className="cost-plan">
      <button className="button secondary" onClick={() => setOpen(false)}>Hide break-even</button>
      <p>{range ? "The cheaper stack switches between " + number(range[0]) + " and " + number(range[1]) + " users."
        : "No change of cost leader detected."} Sampled 41 active-user levels from 0 to {number(max)} with fixed capacity. Narrow crossings may be missed.</p>
      <p>Compare a move from left to right at constant usage. Inputs apply only to this comparison.</p>
      <NumberField label="Engineering rate (USD/hour)" value={rate} max={100000} step={0.01} onChange={setRate} />
      <NumberField label="Left maintenance hours/month" value={leftHours} max={100000} onChange={setLeftHours} />
      <NumberField label="Right maintenance hours/month" value={rightHours} max={100000} onChange={setRightHours} />
      <NumberField label="One-time migration hours" value={hours} max={100000} onChange={setHours} />
      <NumberField label="Other one-time migration costs (USD)" value={migration} step={0.01} onChange={setMigration} />
      <NumberField label="Evaluation period (months)" value={months} min={1} max={120} step={1} onChange={setMonths} />
      <div aria-live="polite">
        <p>Upfront {money(upfront / 100)} · Monthly savings including maintenance {money(saving / 100)}</p>
        <p>{payback === null ? "No monthly savings" : payback === 0 ? "Immediate payback" : "Payback in " + payback + " full months"}</p>
        <p>Net savings over {months} months {money(net)} · ROI {roi === null ? "undefined with no upfront cost" : number(roi) + "%"}</p>
      </div>
    </section>
  );
}
