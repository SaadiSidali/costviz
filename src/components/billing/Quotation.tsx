import { useState } from "react";
import type { Estimate, Project, Rates } from "../../models/model";
import { openReport } from "./PrintReport";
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

export default function Quotation({ project, result, rates }: { project: Project; result: Estimate; rates: Rates }) {
  const base = result.total;
  const [recipient, setRecipient] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [credit, setCredit] = useState(0);
  const [tax, setTax] = useState(0);
  const [currency, setCurrency] = useState("USD");
  const [rate, setRate] = useState(0);
  const quote = monthlyQuote(base, discount, credit, tax);
  const converted = currency !== "USD" && rate > 0
    ? new Intl.NumberFormat("en-US", { style: "currency", currency }).format(quote.total * rate) : "";
  const rows = [
    ["Base estimate", money(base)],
    ["Discount (" + discount + "%)", "−" + money(quote.reduction)],
    ["Credit applied", "−" + money(quote.applied)],
    ["Taxable subtotal", money(quote.subtotal)],
    ["Tax (" + tax + "%)", money(quote.vat)],
    ["Monthly total (USD)", money(quote.total)],
    ...(currency !== "USD" ? [["Total (" + currency + " at " + rate + " per USD)", converted || "Enter a positive rate"]] : []),
  ];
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
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <label>Prepared for (optional)<input className="form-control" maxLength={120} value={recipient}
      onChange={event => setRecipient(event.target.value)} /></label>
    <button className="button secondary" disabled={currency !== "USD" && !converted}
      onClick={() => setBlocked(!openReport({ project, result, rates, quotation: {
        recipient: recipient.trim(), rows, date: new Date().toLocaleDateString(),
      } }))}>Print / PDF / HTML quote</button>
    {blocked && <p role="alert">Allow pop-ups to preview the quote.</p>}
  </details>;
}
