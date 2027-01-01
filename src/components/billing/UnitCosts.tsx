import type { Estimate } from "../../models/model";
import { money } from "../../utils/format";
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

export function profitability(customers: number, price: number, costs: number) {
  const revenue = customers * price;
  const profit = revenue - costs;
  return { revenue, profit, margin: revenue ? (profit / revenue) * 100 : null };
}

export default function UnitCosts({ result }: { result: Estimate }) {
  const w = useWorkspace((s) => s.project.workload);
  const change = useWorkspace((s) => s.changeUsage);
  const { revenue, profit, margin } = profitability(w.customers, w.subscriptionPrice, result.total + w.directCosts);
  return (
    <details className="cost-plan">
      <summary>Unit economics & gross margin</summary>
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
      <h3>Monthly SaaS profitability</h3>
      <NumberField label="USD per paying customer" step={0.01} value={w.subscriptionPrice}
        onChange={(v) => change("subscriptionPrice", v)} />
      <NumberField label="Other monthly direct costs (USD)" step={0.01} value={w.directCosts}
        onChange={(v) => change("directCosts", v)} />
      <dl aria-live="polite">
        <div><dt>Revenue</dt><dd>{money(revenue)}</dd></div>
        <div><dt>Gross profit</dt><dd>{money(profit)}</dd></div>
        <div><dt>Gross margin</dt><dd>{margin === null ? "—" : margin.toFixed(1) + "%"}</dd></div>
      </dl>
      <p>Gross profit deducts the stack estimate and other direct costs from subscription revenue.</p>
    </details>
  );
}
