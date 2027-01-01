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

export default function BreakEven({ left, right, workload, rates }: {
  left: Project; right: Project; workload: Workload; rates: Rates;
}) {
  const [open, setOpen] = useState(false);
  const [migration, setMigration] = useState(0);
  if (!open) return <button className="button secondary" onClick={() => setOpen(true)}>Explore break-even</button>;
  const difference = (users: number) => {
    const shared = { ...workload, users };
    const cents = (p: Project) => Math.round(estimate({ ...p, workload: shared }, rates).total * 100);
    return cents(left) - cents(right);
  };
  const max = Math.max(1000, 2 * workload.users);
  const range = crossover(difference, max);
  const saving = difference(workload.users) / 100;
  return (
    <section className="cost-plan">
      <button className="button secondary" onClick={() => setOpen(false)}>Hide break-even</button>
      <p>{range ? "The cheaper stack switches between " + number(range[0]) + " and " + number(range[1]) + " users."
        : "No change of cost leader detected."} Sampled 41 active-user levels from 0 to {number(max)} with fixed capacity. Narrow crossings may be missed.</p>
      <NumberField label="One-time migration from left to right (USD)" value={migration} step={0.01} onChange={setMigration} />
      <p>{saving > 0 ? money(saving) + " saved monthly at current usage. Payback in " + Math.ceil(Math.round(migration * 100) / Math.round(saving * 100)) + " full months."
        : "Moving to the right stack gives no monthly savings at current usage."}</p>
    </section>
  );
}
