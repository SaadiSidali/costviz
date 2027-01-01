import { expect, it } from "vitest";
import { routerPrices } from "./ai-prices.mjs";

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
