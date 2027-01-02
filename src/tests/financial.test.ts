import { purchaseCost } from "../components/billing/PurchaseOptions";
import { allocate, labelSelection } from "../components/billing/Allocation";
import { cheapestSwaps, billVariance, captureUnits } from "../components/comparison/Comparison";
import { monthlyQuote } from "../components/billing/Quotation";
import { ownership } from "../components/billing/Ownership";
import { priceReview } from "../utils/pricing/billing";
import { defaultProfile } from "../config/catalog";
import { crossover, migrationReturn } from "../components/comparison/BreakEven";
import { atUsers, forecast } from "../components/billing/Growth";
import rates from "../../public/pricing.json";
import { estimate, parseRates } from "../models/model";
import { expect, it } from "vitest";
import { profitability, unitCost } from "../components/billing/UnitCosts";
import { makeProject, parseProject, parseComparisons } from "../models/model";

it("limits purchase discounts to eligible spend and charges unused commitments", () => {
  expect(purchaseCost(150, 100, 100, "reserved", 600, 12, 0, 0)).toBe(100);
  expect(purchaseCost(150, 100, 50, "savings", 0, 12, 0.1, 0)).toBe(123);
  expect(purchaseCost(150, 100, 50, "spot", 0, 12, 0, 20)).toBe(110);
  expect(purchaseCost(150, 100, 50, "spot", 0, 12, 0, 100)).toBe(150);
});

it("ranks only priced, complete swaps matching the selected service", () => {
  const entry = { project: makeProject("edge"), sourceId: "bucket", description: "", id: "one", total: 1 };
  const choices = [entry, { ...entry, total: 2, sourceId: "other" },
    { ...entry, total: 3, incomplete: true }, { ...entry, total: undefined }];
  expect(cheapestSwaps(choices, "bucket", "all")).toEqual([entry]);
  expect(cheapestSwaps(choices, "all", "all")).toHaveLength(2);
});

it("changes one allocation dimension across selected services only", () => {
  const project = makeProject("aws");
  project.nodes.slice(0, 3).forEach(n => n.selected = true);
  project.nodes[1].data.allocation = { Team: "Web" };
  const updated = labelSelection(project, "Environment", " Production ");
  expect(updated.nodes[0].data.allocation).toBeUndefined();
  expect(updated.nodes[1].data.allocation).toEqual({ Team: "Web", Environment: "Production" });
  expect(updated.nodes[2].data.allocation?.Environment).toBe("Production");
  expect(updated.nodes[3].data.allocation).toBeUndefined();
  expect(project.nodes[1].data.allocation).toEqual({ Team: "Web" });
});

it("reconciles service allocations and validates saved budgets", () => {
  const project = makeProject("aws");
  project.nodes[1].data.allocation = { Team: "Edge", Environment: "Production" };
  project.environmentBudgets = { Production: 100 };
  const restored = parseProject(project);
  const result = estimate(restored, parseRates(rates));
  const teams = allocate(restored, result, "Team");
  expect(teams.has("Edge")).toBe(true);
  expect(teams.has("")).toBe(true);
  expect([...teams.values()].reduce((a,b) => a+b, 0)).toBeCloseTo(result.total);
  expect(restored.environmentBudgets).toEqual(project.environmentBudgets);
  expect(() => parseProject({ ...project, environmentBudgets: { Production: -1 } })).toThrow();
});

it("keeps per-service price history independent of later changes and drops invalid rates", () => {
  const project = makeProject("aws");
  const snapshot = parseRates(structuredClone(rates));
  const units = captureUnits(project, snapshot);
  const original = snapshot.s3.storage;
  const quote = { date: "2026-12-01", monthly: 100, units };
  const saved = parseComparisons([{ id: "saved:cost", project, quote }])[0];
  snapshot.s3.storage += 1;
  expect(saved.quote?.units?.s3.storage).toBe(original);
  expect(captureUnits(project, snapshot).s3.storage).toBe(original + 1);
  units.s3.storage = -1;
  expect(parseComparisons([{ id: "saved:cost", project, quote }])[0].quote?.units?.s3.storage).toBeUndefined();
});

it("preserves zero bills and measures variance against the original quote", () => {
  const saved = { id: "saved:bill", project: makeProject("edge"), quote: { date: "2026-12-01", monthly: 100, actual: 0 } };
  expect(parseComparisons([saved])[0].quote?.actual).toBe(0);
  saved.quote.actual = -1;
  expect(parseComparisons([saved])[0].quote?.actual).toBeUndefined();
  expect(billVariance(100, 75)).toContain("25.0%) below");
  expect(billVariance(0, 5)).toBe("$5.00 above the original estimate");
  expect(billVariance(1.999, 2)).toContain("Matches");
});

it("caps credits and applies tax after discounts and credits", () => {
  expect(monthlyQuote(100, 15, 5, 19)).toEqual({ reduction: 15, applied: 5, subtotal: 80, vat: 15.2, total: 95.2 });
  expect(monthlyQuote(10, 50, 100, 10)).toMatchObject({ applied: 5, total: 0 });
  expect(monthlyQuote(9.99, 10, 0, 5).total).toBe(9.44);
});

it("counts hardware once and uses cash savings for payback", () => {
  expect(ownership(110, 900, 30, 100, 0.1, 2.7)).toEqual({
    kwh: 73, power: 7.3, depreciation: 30, monthly: 40, savings: 2100, payback: 9,
  });
  expect(ownership(10, 900, 30, 100, 0.1, 2.7).payback).toBeNull();
});

it("calculates migration payback in cents and avoids undefined returns", () => {
  expect(migrationReturn(2500, 10000, 12)).toEqual({ net: 200, payback: 4, roi: 200 });
  expect(migrationReturn(3333, 10000, 3).payback).toBe(4);
  expect(migrationReturn(-100, 0, 12)).toEqual({ net: -12, payback: null, roi: null });
});

it("flags old references and overrides independently of the base review date", () => {
  const node = makeProject("aws").nodes.find(n => n.data.kind === "s3")!;
  const snapshot = { ...parseRates(rates), checkedAt: "2026-01-01" };
  const postgres = makeProject("aws").nodes.find(n => n.data.kind === "postgres")!;
  expect(priceReview(postgres, snapshot, new Date("2026-01-02"))).toMatchObject({
    status: "Project host rates", checked: undefined, review: true,
  });
  expect(priceReview(node, snapshot, new Date("2026-04-01"))).toMatchObject({ age: 90, review: true });
  node.data.profile = { ...defaultProfile("s3"), rates: { storage: 0.1 } };
  expect(priceReview(node, snapshot, new Date("2026-01-02"))).toMatchObject({ status: "Custom rates", review: true });
});

it("preserves original monthly estimates without losing stacks to corrupt quote data", () => {
  const saved = { id: "saved:quote", project: makeProject("edge") };
  const quote = { date: "2026-12-01", monthly: 90 };
  expect(parseComparisons([{ ...saved, quote }])[0].quote).toEqual(quote);
  expect(parseComparisons([{ ...saved, quote: { ...quote, monthly: -1 } }])[0]).toEqual(saved);
});

it("brackets changes in the cheaper architecture across ties", () => {
  expect(crossover((users) => users - 100, 400)).toEqual([90, 110]);
  expect(crossover((users) => users, 400)).toBeUndefined();
});

it("shows gross losses and leaves margin undefined without revenue", () => {
  expect(profitability(10, 5, 60)).toEqual({ revenue: 50, profit: -10, margin: -20 });
  expect(profitability(0, 10, 20).margin).toBeNull();
});

it("keeps small unit costs visible and skips undefined ratios", () => {
  expect(unitCost(1, 100000)).toBe("$0.00001");
  expect(unitCost(10, 0)).toBe("—");
  const project = makeProject("edge");
  project.workload.customers = 42;
  project.workload.transactions = 123;
  expect(parseProject(project).workload).toEqual(project.workload);
});

it("reprices user volume without changing the working project", () => {
  const project = makeProject("edge");
  const original = project.workload.users;
  const snapshot = parseRates(rates);
  expect(atUsers(project, snapshot, original).cost).toBe(estimate(project, snapshot).total);
  expect(atUsers(project, snapshot, 0).cost).toBeLessThan(atUsers(project, snapshot, 1e6).cost);
  expect(project.workload.users).toBe(original);
});

it("compounds growth after the baseline month and reprices each month", () => {
  const project = makeProject("edge");
  project.workload.users = 100;
  const snapshot = parseRates(rates);
  const points = forecast(project, snapshot, 10, 36);
  expect(points).toHaveLength(36);
  expect(points.slice(0, 3).map((p) => p.users)).toEqual([100, 110, 121]);
  expect(forecast(project, snapshot, -100, 12)[1]).toEqual(atUsers(project, snapshot, 0));
});
