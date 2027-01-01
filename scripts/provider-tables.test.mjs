import { expect, it } from "vitest";
import { contaboPrices } from "./provider-tables.mjs";

it("selects monthly USD rather than term discounts or other currencies", () => {
  const table = "<table>Plan Monthly contract 12-month contract <tr>Cloud VPS Plus 4 <td>€6.40 / $7.70 / £6.30</td> $5.20</tr></table>";
  expect(contaboPrices(table).get("Cloud VPS Plus 4")).toBe(7.7);
  expect(contaboPrices(table.replace("Monthly", "Annual")).size).toBe(0);
  expect(() => contaboPrices(table + table)).toThrow();
});
