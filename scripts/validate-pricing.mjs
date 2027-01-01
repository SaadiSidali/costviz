import assert from "node:assert/strict";

const key = (entry) => [entry.service, entry.id, entry.region].join("/");

export function validateRefresh(previous, next) {
  assert.equal(next.currency, "USD");
  assert(next.checkedAt >= previous.checkedAt, "Refresh would move the catalogue date backwards");
  const rows = new Map(next.entries.map((entry) => [key(entry), entry]));
  assert.equal(rows.size, next.entries.length, "Duplicate regional price");
  const changes = [];
  for (const prior of previous.entries) {
    const id = key(prior);
    const entry = rows.get(id);
    assert(entry, `Missing regional price: ${id}`);
    assert(entry.checkedAt >= prior.checkedAt, `Older review date: ${id}`);
    assert.deepEqual(Object.keys(entry.rates).sort(), Object.keys(prior.rates).sort(), `Changed billing units: ${id}`);
    for (const [field, before] of Object.entries(prior.rates)) {
      const after = entry.rates[field];
      assert(Number.isFinite(after) && after >= 0, `Invalid price: ${id}/${field}`);
      assert(!before || after > 0, `Previously positive rate became zero: ${id}/${field}`);
      if (before !== after) changes.push(`${id}/${field}: ${before} → ${after}`);
    }
  }
  assert.equal(rows.size, previous.entries.length, "Unexpected new regional prices. Review coverage before adding them.");
  return changes;
}
