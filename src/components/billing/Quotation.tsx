import { useState } from "react";
import { money } from "../../utils/format";
import { NumberField, SelectField } from "../shared/SettingsField";

export function monthlyQuote(base: number, discount: number, credit: number, tax: number) {
  const cents = Math.round(base * 100);
  const reduction = Math.round(cents * discount / 100);
  const applied = Math.min(cents - reduction, Math.round(credit * 100));
  const subtotal = cents - reduction - applied;
  const vat = Math.round(subtotal * tax / 100);
  return { reduction: reduction / 100, applied: applied / 100, subtotal: subtotal / 100,
    vat: vat / 100, total: (subtotal + vat) / 100 };
}

export default function Quotation({ base }: { base: number }) {
  const [discount, setDiscount] = useState(0);
  const [credit, setCredit] = useState(0);
  const [tax, setTax] = useState(0);
  const [currency, setCurrency] = useState("USD");
  const [rate, setRate] = useState(0);
  const quote = monthlyQuote(base, discount, credit, tax);
  const converted = currency !== "USD" && rate > 0
    ? new Intl.NumberFormat("en-US", { style: "currency", currency }).format(quote.total * rate) : "";
  return <details className="cost-plan">
    <summary>Monthly quotation</summary>
    <p>Apply a negotiated discount, then credit, then tax to the remaining balance. This scenario leaves provider prices unchanged.</p>
    <NumberField label="Negotiated discount (%)" value={discount} max={100} step={0.01} onChange={setDiscount} />
    <NumberField label="Monthly credit (USD)" value={credit} step={0.01} onChange={setCredit} />
    <NumberField label="Tax or VAT (%)" value={tax} max={100} step={0.01} onChange={setTax} />
    <SelectField label="Quote currency" value={currency} onChange={value => { setCurrency(value); setRate(0); }}
      options={["USD","DZD","EUR","GBP","CAD","JPY","INR","AUD","AED","SAR"].map(value => ({ value, label: value }))} />
    {currency !== "USD" && <NumberField key={currency} label={currency + " per USD (enter your rate)"}
      value={rate} max={1e6} onChange={setRate} />}
    <dl aria-live="polite">
      <div><dt>Base estimate</dt><dd>{money(base)}</dd></div>
      <div><dt>Discount</dt><dd>−{money(quote.reduction)}</dd></div>
      <div><dt>Credit applied</dt><dd>−{money(quote.applied)}</dd></div>
      <div><dt>Taxable subtotal</dt><dd>{money(quote.subtotal)}</dd></div>
      <div><dt>Tax</dt><dd>{money(quote.vat)}</dd></div>
      <div><dt>Monthly total (USD)</dt><dd>{money(quote.total)}</dd></div>
      {currency !== "USD" && <div><dt>Total ({currency})</dt><dd>{converted || "Enter a positive rate"}</dd></div>}
    </dl>
  </details>;
}
