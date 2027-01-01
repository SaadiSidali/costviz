import { test } from "vitest";
import assert from "node:assert/strict";
import { validateRefresh } from "./validate-pricing.mjs";

const previous = {
  currency: "USD", checkedAt: "2026-12-01",
  entries: [{ service: "rds", id: "micro", region: "us-east-1",
    checkedAt: "2026-12-01", rates: { hourly: 0.02, ingress: 0 } }],
};
test("reports changed prices and ignores date-only changes", () => {
  const next = structuredClone(previous);
  next.checkedAt = "2027-01-01";
  assert.deepEqual(validateRefresh(previous, next), []);
  next.entries[0].rates.hourly = 0.03;
  assert.deepEqual(validateRefresh(previous, next), ["rds/micro/us-east-1/hourly: 0.02 → 0.03"]);
});
test("rejects missing, duplicate, stale, zero and malformed replacements", () => {
  for (const change of [
    (p) => p.entries.pop(),
    (p) => p.entries.push(p.entries[0]),
    (p) => p.entries[0].checkedAt = "2020-01-01",
    (p) => p.entries[0].rates.hourly = 0,
    (p) => p.entries[0].rates.hourly = NaN,
    (p) => delete p.entries[0].rates.ingress,
  ]) {
    const next = structuredClone(previous);
    change(next);
    assert.throws(() => validateRefresh(previous, next));
  }
});
