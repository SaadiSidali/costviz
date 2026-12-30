# LLM costs

The 17 model/tier references in `public/llm-pricing.json` were manually reviewed December 30, 2026. Values are USD per million tokens for direct-provider Standard/global text APIs, not chat subscriptions or reseller/Bedrock/Vertex/Azure quotes.

| Provider   | Choices                                | Official pricing                                                          |
| ---------- | -------------------------------------- | ------------------------------------------------------------------------- |
| OpenAI     | GPT-6.2 Sol, GPT-6 Luna, GPT-6.3 Astra | [API prices](https://developers.openai.com/api/docs/pricing)              |
| Anthropic  | Claude Sonnet 5.6, Haiku 5.5, Opus 5.6 | [Claude prices](https://platform.claude.com/docs/en/about-claude/pricing) |
| Google AI  | Gemini Hydrogen, Neon, Carbon          | [Gemini Developer API](https://aistudio.google.com/docs/pricing)          |
| DeepSeek   | Flash and V4 Pro, each peak/off-peak   | [DeepSeek prices](https://api-docs.deepseek.com/quick_start/pricing/)     |
| Mistral    | Large 4, Small 4                       | [Mistral prices](https://docs.mistral.ai/inference/pricing)               |
| xAI / Grok | Grok 4.7, Grok 4.3                     | [Grok prices](https://docs.grok.com/developers/pricing)                   |

Monthly calls = active users × LLM calls per user × node traffic share. Input/output tokens per call include system prompts, conversation history, retries, tool-result context and billable reasoning as applicable. Cache reads and writes are separate shares of input; their sum cannot exceed 100%. The remainder uses uncached input pricing. Writes replace ordinary input billing for those tokens; they are not added a second time. Each comparison receives the same full workload. Multiple nodes at 100% model calling every model; split percentages for alternative routes.

Long-context pricing applies to all tokens in a call at the stored input threshold, including cached prompt tokens. The threshold is 272,001 for the selected OpenAI models, 100,001 for Haiku, and 200,000 for the selected Grok models. Usage variation changes monthly calls, not prompt length, so it does not arbitrarily change the context tier. Explicit unit-price overrides take precedence over either tier. Check model-specific context/output limits; this calculator does not validate request feasibility or predict token counts.

OpenAI cache writes use the optional 30-minute rate; Claude writes use five-minute pricing. Gemini 4 currently uses implicit caching with base-priced misses/writes; its announced January 12, 2027 change requires another review. Cache eligibility, minimums, retention and hits are user assumptions, not guaranteed savings. Mistral Small has no listed cache discount and conservatively bills cached input at the ordinary input rate.

DeepSeek defaults to peak pricing. Off-peak plans require the documented UTC schedule and holiday eligibility. Use separate nodes with traffic shares for a mixed schedule. No scheduling behavior is inferred.

Tool/search invocation fees, audio/image/video, embeddings, retained cache storage, regional inference premiums, batch/priority/reserved tiers, tax, credits and subscription benefits are excluded. Add a monthly budget or override prices for those costs. Cloud-side transfer to an external API remains a separate connection cost; the LLM node has no invented per-GB outbound surcharge. A private line does not establish a private API endpoint.

To refresh, review the official pages, edit rates/thresholds/notes and `checkedAt`, then run `npm test` and a production build. `npm run pricing:refresh` covers the scoped infrastructure feeds and does not refresh this LLM file. API integrations, keys, tokenization calls and paid inference are unnecessary; all estimation runs locally. Provider logos and notices are in `public/icons/README.md`.
