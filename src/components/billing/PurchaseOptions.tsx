import { useState } from "react";
import type { Estimate } from "../../models/model";
import { money } from "../../utils/format";
import { hoursPerMonth } from "../../config/values";
import { NumberField, SelectField } from "../shared/SettingsField";

export function purchaseCost(base: number, eligible: number, discount: number, plan: string,
  upfront: number, months: number, commitment: number, fallback: number) {
  const discounted = eligible * (1 - discount / 100);
  const replacement = plan === "reserved" ? discounted + upfront / months
    : plan === "savings" ? Math.max(discounted, commitment * hoursPerMonth)
    : discounted + (eligible - discounted) * fallback / 100;
  return base - eligible + replacement;
}

export default function PurchaseOptions({ result }: { result: Estimate }) {
  const [plan, setPlan] = useState("reserved");
  const [discount, setDiscount] = useState(0);
  const [share, setShare] = useState(0);
  const [upfront, setUpfront] = useState(0);
  const [months, setMonths] = useState(12);
  const [commitment, setCommitment] = useState(0);
  const [fallback, setFallback] = useState(0);
  const compute = result.items.reduce((sum, item) => sum + item.compute, 0);
  const eligible = compute * share / 100;
  const total = purchaseCost(result.total, eligible, discount, plan, upfront, months, commitment, fallback);
  if (!compute) return null;
  return <details className="cost-plan">
    <summary>Compute purchase options</summary>
    <p>Enter your provider terms. Only include eligible on-demand charges from the {money(compute)} monthly compute category. This preview leaves the canvas unchanged.</p>
    <SelectField label="Pricing model" value={plan} onChange={value => { setPlan(value); setDiscount(0); }}
      options={[{ value: "reserved", label: "Reserved instances" }, { value: "savings", label: "Savings plan" },
        { value: "spot", label: "Spot with on-demand fallback" }]} />
    <NumberField label="Eligible share of compute (%)" value={share} max={100} onChange={setShare} />
    <NumberField label="Discount on recurring charges (%)" value={discount} max={100} onChange={setDiscount} />
    {plan === "reserved" && <>
      <NumberField label="Total upfront payment (USD)" value={upfront} step={0.01} onChange={setUpfront} />
      <NumberField label="Reservation term (months)" value={months} min={1} max={120} step={1} onChange={setMonths} />
      <p>Upfront costs are spread over the term. Enter 100% discount for a fully prepaid reservation.</p>
    </>}
    {plan === "savings" && <>
      <NumberField label="Hourly commitment (USD)" value={commitment} onChange={setCommitment} />
      <p>Assumes even usage across {hoursPerMonth} hours. The commitment is a minimum spend, including unused hours.</p>
    </>}
    {plan === "spot" && <>
      <NumberField label="Eligible usage falling back to full price (%)" value={fallback} max={100} onChange={setFallback} />
      <p>Excludes interruption recovery and retries.</p>
    </>}
    <dl aria-live="polite">
      <div><dt>Eligible spend</dt><dd>{money(eligible)}</dd></div>
      <div><dt>Adjusted stack/month</dt><dd>{money(total)}</dd></div>
      <div><dt>Monthly savings</dt><dd>{money(result.total - total)}</dd></div>
    </dl>
  </details>;
}
