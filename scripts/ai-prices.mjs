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

const providers = { OpenAI: "openai", Anthropic: "anthropic", "Google AI": "gemini",
  DeepSeek: "deepseek", Mistral: "mistral", xAI: "xai" };

export function directPrices(model, feed) {
  const provider = model.service ?? providers[model.provider];
  const id = model.id.replace(/-(off)?peak$/, "").replace(/^mistral-small-4-0-26-03$/, "mistral-small-2603");
  const key = ["openai", "anthropic"].includes(provider) ? id : provider + "/" + id;
  const row = feed[key];
  assert(row && row.litellm_provider === provider, "Missing direct model: " + key);
  const base = model.id.endsWith("-offpeak") ? row.off_peak_pricing : row;
  assert(base, "Missing peak schedule: " + key);
  const tiers = Object.keys(base).filter(k => /^input_cost_per_token_above_\d+k_tokens$/.test(k));
  assert.equal(tiers.length, model.longContext ? 1 : 0, "Review long context: " + key);
  function update(rates, suffix = "") {
    const input = base["input_cost_per_token" + suffix];
    const fields = {
      inputToken: input,
      outputToken: base["output_cost_per_token" + suffix],
      cacheReadToken: base["cache_read_input_token_cost" + suffix],
      cacheWriteToken: ["openai", "anthropic"].includes(provider)
        ? base["cache_creation_input_token_cost" + suffix] : input,
      imageInputToken: base.input_cost_per_image_token ?? (provider === "gemini" ? input : undefined),
      imageOutputToken: base.output_cost_per_image_token,
    };
    for (const field of Object.keys(rates)) {
      if (field === "outputToken" && rates.imageOutputToken && provider === "openai" && rates[field] === 0) continue;
      rates[field] = amount(fields[field], 1e6, key + "/" + field + suffix);
    }
  }
  update(model.rates);
  if (model.longContext) {
    const threshold = Math.floor(model.longContext.fromInputTokens / 1000);
    update(model.longContext.rates, "_above_" + threshold + "k_tokens");
  }
}

export async function refreshDirect(original, additions, date) {
  const feed = JSON.parse(await getText("https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json"));
  const extra = additions.entries.filter(m => !["openrouter", "llama"].includes(m.service));
  for (const model of [...original.models, ...extra]) {
    const before = JSON.stringify([model.rates, model.longContext]);
    directPrices(model, feed);
    if (before !== JSON.stringify([model.rates, model.longContext])) console.log("Updated direct model", model.id);
    if (model.service) model.checkedAt = date;
    if (model.id === "mistral-small-4-0-26-03")
      model.note = "Standard global tier. Cached reads use the catalogue cache rate. Regional inference and tools are additional.";
  }
  original.checkedAt = date;
  original.note = "Direct API planning estimates via LiteLLM, USD per million tokens. Provider terms and cache eligibility require confirmation.";
  console.log("Direct model tiers checked via LiteLLM:", original.models.length + extra.length);
}
