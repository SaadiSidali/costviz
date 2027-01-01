import { expect, it } from "vitest";
import prices from "../../public/provider-pricing.json";
import snapshot from "../../public/pricing.json";
import { defaultProfile, services } from "../config/catalog";
import { isPlanning, unitRates } from "../utils/pricing/billing";
import { estimate, makeNode, makeProject, parseRates } from "../models/model";
const rates = parseRates(snapshot);
it("binds every imported SKU to its exact regional rates and provenance", () => {
  expect(prices.entries.length).toBeGreaterThan(90);
  expect(
    new Set(
      prices.entries.map(
        (p) => services[p.service as keyof typeof services].provider,
      ),
    ),
  ).toEqual(
    new Set([
      "AWS",
      "Azure",
      "Google Cloud",
      "Hetzner",
      "Contabo",
      "Cloudflare",
    ]),
  );
  for (const quote of prices.entries) {
    const n = makeNode(quote.service as keyof typeof services, { x: 0, y: 0 });
    n.data.profile = {
      ...defaultProfile(n.data.kind),
      plan: quote.id,
      region: quote.region,
    };
    expect(unitRates(n, rates)).toEqual(quote.rates);
    expect(
      services[n.data.kind].plans.find((p) => p.id === quote.id)?.references?.[
        quote.region
      ].sku,
    ).toBe(quote.sku);
    for (const rate of Object.values(quote.rates))
      expect(Number.isFinite(rate) && rate >= 0).toBe(true);
  }
});
it("uses region-specific RDS prices, flags unknown regions and preserves custom overrides", () => {
  const n = makeNode("rds", { x: 0, y: 0 });
  n.data.profile = defaultProfile("rds");
  n.data.profile.plan = "postgres-t4g-micro";
  const hourly = (region: string) => prices.entries.find((row) =>
    row.service === "rds" && row.id === "postgres-t4g-micro" && row.region === region)!.rates.hourly;
  expect(unitRates(n, rates).hourly).toBe(hourly("us-east-1"));
  n.data.profile.region = "eu-west-1";
  expect(isPlanning(n)).toBe(false);
  expect(unitRates(n, rates).hourly).toBe(hourly("eu-west-1"));
  n.data.profile.region = "unpriced-region";
  expect(isPlanning(n)).toBe(true);
  n.data.profile.region = "constructor";
  expect(isPlanning(n)).toBe(true);
  n.data.profile.rates.hourly = 0.05;
  expect(unitRates(n, rates).hourly).toBe(0.05);
});
it("bills published disk minimums and separates current R2 from future subscription pricing", () => {
  const p = makeProject("blank"),
    n = makeNode("rds", { x: 0, y: 0 });
  n.data.config.diskGB = 0;
  p.nodes.push(n);
  expect(estimate(p, rates).items[0].storage).toBeCloseTo(20 * unitRates(n, rates).storage!);
  expect(defaultProfile("r2").plan).toBe("default");
  expect(rates.r2.storage).toBeGreaterThan(0);
  const r2 = makeNode("r2", { x: 0, y: 0 });
  r2.data.profile = { ...defaultProfile("r2"), plan: "standard-2027" };
  const reference = prices.entries.find(row => row.id === "standard-2027")!;
  expect(unitRates(r2, rates).storage).toBe(reference.rates.storage);
  expect(isPlanning(r2)).toBe(reference.effective > reference.checkedAt);
});
