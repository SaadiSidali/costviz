import { useState } from "react";
import { hoursPerMonth } from "../../config/values";
import { money, number } from "../../utils/format";
import { NumberField } from "../shared/SettingsField";

export function ownership(cloud: number, purchase: number, life: number, watts: number, tariff: number, other: number) {
  const kwh = watts * hoursPerMonth / 1000;
  const power = Math.round(kwh * tariff * 100);
  const running = power + Math.round(other * 100);
  const avoided = Math.round(cloud * 100) - running;
  const upfront = Math.round(purchase * 100);
  const payback = avoided > 0 ? Math.ceil(upfront / avoided) : null;
  return { kwh, power: power / 100, depreciation: purchase / life,
    monthly: (running + upfront / life) / 100, savings: (avoided * life - upfront) / 100, payback };
}

export default function Ownership({ cloud }: { cloud: number }) {
  const [purchase, setPurchase] = useState(1000);
  const [life, setLife] = useState(36);
  const [watts, setWatts] = useState(100);
  const [tariff, setTariff] = useState(0.15);
  const [other, setOther] = useState(0);
  const plan = ownership(cloud, purchase, life, watts, tariff, other);
  return <details className="cost-plan">
    <summary>Cloud vs. own hardware</summary>
    <p>Example inputs for replacing the whole stack at {money(cloud)}/month. Adjust for comparable capacity and uptime. This scenario stays separate from your estimate.</p>
    <NumberField label="Hardware and setup (USD)" value={purchase} step={0.01} onChange={setPurchase} />
    <NumberField label="Useful life (months)" value={life} min={1} max={240} step={1} onChange={setLife} />
    <NumberField label="Average watts including cooling" value={watts} max={1e6} onChange={setWatts} />
    <NumberField label="Electricity (USD/kWh)" value={tariff} max={100} onChange={setTariff} />
    <NumberField label="Network, backups and upkeep (USD/month)" value={other} step={0.01} onChange={setOther} />
    <dl aria-live="polite">
      <div><dt>Power · {number(plan.kwh)} kWh/month</dt><dd>{money(plan.power)}</dd></div>
      <div><dt>Depreciation/month</dt><dd>{money(plan.depreciation)}</dd></div>
      <div><dt>Ownership/month</dt><dd>{money(plan.monthly)}</dd></div>
      <div><dt>Savings over {life} months</dt><dd>{money(plan.savings)}</dd></div>
      <div><dt>Cash break-even</dt><dd>{plan.payback === null || plan.payback > life ? "Outside useful life" :
        plan.payback === 0 ? "Immediate" : "Month " + plan.payback}</dd></div>
    </dl>
    <p>Uses {hoursPerMonth} hours/month, constant usage and straight-line depreciation to zero. Cash break-even counts the purchase once upfront.</p>
  </details>;
}
