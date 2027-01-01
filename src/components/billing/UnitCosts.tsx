import type { Estimate } from "../../models/model";
import { limits } from "../../config/defaults";
import { useWorkspace } from "../../store/workspace-store";
import { NumberField } from "../shared/SettingsField";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 8,
});

export function unitCost(total: number, count: number) {
  if (!count) return "—";
  const cost = total / count;
  return cost > 0 && cost < 1e-8 ? "< $0.00000001" : usd.format(cost);
}

export default function UnitCosts({ result }: { result: Estimate }) {
  const w = useWorkspace((s) => s.project.workload);
  const change = useWorkspace((s) => s.changeUsage);
  return (
    <details className="cost-plan">
      <summary>Unit economics</summary>
      <p>Monthly stack cost divided by each volume. Zero volume shows a dash.</p>
      {(["transactions", "customers"] as const).map((key) => (
        <NumberField key={key} label={key === "customers" ? "Paying customers" : "Monthly transactions"}
          value={w[key]} step={1} max={limits[key][1]} onChange={(v) => change(key, v)} />
      ))}
      <dl>
        {Object.entries({
          "Active user": w.users, "API request": result.apiRequests,
          Transaction: w.transactions, Customer: w.customers,
        }).map(([label, count]) => (
          <div key={label}><dt>{label}</dt><dd>{unitCost(result.total, count)}</dd></div>
        ))}
      </dl>
    </details>
  );
}
