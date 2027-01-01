import { expect, it } from "vitest";
import { routerPrices, directPrices } from "./ai-prices.mjs";

it("converts route token prices but keeps per-search charges in USD", () => {
  const model = { id: "test", rates: { inputToken: 2, aiSearch: 1 },
    longContext: { fromInputTokens: 120, rates: { inputToken: 2 } } };
  const pricing = { prompt: "0.000003", web_search: "0.01",
    overrides: [{ min_prompt_tokens: 120, prompt: "0.000005" }] };
  const feed = { data: [{ id: "test", pricing }] };
  routerPrices(model, feed);
  expect(model.rates).toEqual({ inputToken: 3, aiSearch: 0.01 });
  expect(model.longContext.rates.inputToken).toBe(5);
  expect(() => routerPrices(model, { data: [] })).toThrow();
  pricing.prompt = "0";
  expect(() => routerPrices(model, feed)).toThrow();
});

it("selects DeepSeek off-peak prices and rejects other providers", () => {
  const model = { id: "deepseek-flash-offpeak", provider: "DeepSeek",
    rates: { inputToken: 1, cacheWriteToken: 1 } };
  const row = { litellm_provider: "deepseek", input_cost_per_token: 0.000002,
    off_peak_pricing: { input_cost_per_token: 0.0000015 } };
  const feed = { "deepseek/deepseek-flash": row };
  directPrices(model, feed);
  expect(model.rates).toEqual({ inputToken: 1.5, cacheWriteToken: 1.5 });
  row.litellm_provider = "other";
  expect(() => directPrices(model, feed)).toThrow();
});

it("preserves image-only output and rejects incomplete image prices", () => {
  const model = { service: "openai", id: "image", rates: { outputToken: 0, imageOutputToken: 4 } };
  const image = { litellm_provider: "openai", output_cost_per_image_token: 0.00003 };
  directPrices(model, { image });
  expect(model.rates).toEqual({ outputToken: 0, imageOutputToken: 30 });
  image.output_cost_per_image_token = -1;
  expect(() => directPrices(model, { image })).toThrow();
});
