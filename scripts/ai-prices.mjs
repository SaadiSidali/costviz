import assert from "node:assert/strict";
import { getText } from "./provider-tables.mjs";

function amount(raw, multiplier, field) {
  assert(typeof raw === "number" || typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw), "Missing price: " + field);
  const value = Number(raw) * multiplier;
  assert(Number.isFinite(value) && value > 0, "Invalid price: " + field);
  return Number(value.toPrecision(12));
}

export function routerPrices(model, feed) {
  const matches = feed.data.filter((row) => row.id === model.id);
  assert.equal(matches.length, 1, "Missing or duplicate route: " + model.id);
  const { pricing } = matches[0];
  assert.equal(pricing.overrides?.length ?? 0, model.longContext ? 1 : 0, "Review tiers for " + model.id);
  const fields = { inputToken: "prompt", outputToken: "completion", cacheReadToken: "input_cache_read",
    cacheWriteToken: "input_cache_write", aiSearch: "web_search" };
  function read(rates, row) {
    for (const field of Object.keys(rates))
      rates[field] = amount(row[fields[field]], field === "aiSearch" ? 1 : 1e6, model.id + "/" + field);
  }
  read(model.rates, pricing);
  if (model.longContext) {
    const tier = pricing.overrides[0];
    assert.equal(tier.min_prompt_tokens, model.longContext.fromInputTokens, "Review threshold for " + model.id);
    read(model.longContext.rates, tier);
  }
}

export async function refreshRoutes(additions, date) {
  const feed = JSON.parse(await getText("https://openrouter.ai/api/v1/models"));
  const routes = additions.entries.filter((m) => ["openrouter", "llama"].includes(m.service));
  for (const model of routes) {
    const before = JSON.stringify([model.rates, model.longContext]);
    routerPrices(model, feed);
    if (before !== JSON.stringify([model.rates, model.longContext])) console.log("Updated route", model.id);
    model.checkedAt = date;
  }
  console.log("OpenRouter routes checked:", routes.length);
}
