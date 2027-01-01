import { expect, it } from "vitest";
import { contaboPrices, googlePrices, r2Prices } from "./provider-tables.mjs";

it("selects monthly USD rather than term discounts or other currencies", () => {
  const table = "<table>Plan Monthly contract 12-month contract <tr>Cloud VPS Plus 4 <td>€6.40 / $7.70 / £6.30</td> $5.20</tr></table>";
  expect(contaboPrices(table).get("Cloud VPS Plus 4")).toBe(7.7);
  expect(contaboPrices(table.replace("Monthly", "Annual")).size).toBe(0);
  expect(() => contaboPrices(table + table)).toThrow();
});

it("reads Iowa on-demand rates separately from discounts and HA", () => {
  const table = "Enterprise edition - General Purpose machine series Iowa (us-central1) Price (USD) vCPUs $0.04 / 1 hour $0.02 / 1 hour Memory $0.01 / 1 gibibyte hour HA vCPUs $0.09 / 1 hour HA Memory $0.03 / 1 gibibyte hour * Storage Iowa (us-central1) Price (USD) SSD storage capacity $0.000232877 / 1 gibibyte hour HA Storage Iowa (us-central1) Price (USD) SSD storage capacity $0.000465753 / 1 gibibyte hour Internet egress (not using Cloud Interconnect) $0.19/GiB";
  expect(googlePrices(table)).toEqual({ cpu: 0.04, ram: 0.01, haCpu: 0.09, haRam: 0.03, disk: 0.17, haDisk: 0.34, egress: 0.19 });
  expect(() => googlePrices(table.replace("Iowa", "London"))).toThrow();
  expect(() => googlePrices(table.replace("Storage Iowa", "Storage London"))).toThrow();
});

it("keeps R2 contracts separate until the transition and converts free operations", () => {
  const text = `keep the $0.015 / GB-month rate until March 15, 2027
|  | Standard storage | Infrequent Access storage |
| Egress (data transfer to Internet) | Free |
| Storage | $0.0185 / GB-month | $0.01 / GB-month |
| Class A Operations | $4.50 / million requests |
| Class B Operations | $0.36 / million requests |
| Storage | 10 GB-month / month |
| Class A Operations | 1 million requests / month |
| Class B Operations | 10 million requests / month |`;
  expect(r2Prices(text, "2027-03-14")).toMatchObject({ currentStorage: 0.015, freeReads: 1e7 });
  expect(r2Prices(text, "2027-03-15").currentStorage).toBe(0.0185);
  expect(() => r2Prices(text.replace("Standard", "Archive"), "2027-03-15")).toThrow();
});
