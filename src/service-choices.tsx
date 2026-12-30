import { providers, regions, services } from "./catalog";
import type { Kind, Plan, UnitRates } from "./catalog";
import { money } from "./model";
import { ServiceIcon } from "./ServiceIcon";

const providerKinds: Record<(typeof providers)[number], Kind> = {
  AWS: "ec2",
  Azure: "azurevm",
  "Google Cloud": "gce",
  Cloudflare: "workers",
  Hetzner: "hetznercloud",
  Contabo: "contabovps",
  "Custom host": "postgres",
  OpenAI: "openai",
  Anthropic: "anthropic",
  "Google AI": "gemini",
  DeepSeek: "deepseek",
  Mistral: "mistral",
  xAI: "grok",
  OpenRouter: "openrouter",
};
export const providerChoices = providers.map((provider) => ({
  value: provider,
  label: provider,
  icon: <ServiceIcon kind={providerKinds[provider]} small />,
  meta: `${Object.values(services).filter((s) => s.provider === provider && s.name !== "Your users").length} services in the catalogue`,
  description: `Reference regions: ${regions[provider].join(" · ")}. Select a service and plan to set its actual deployment.`,
}));

export function planHighlights(
  plan: Plan,
  rates: Partial<UnitRates> = plan.rates,
): string {
  const parts: string[] = [];
  if (rates.imageOutputToken !== undefined)
    parts.push(`$${rates.imageOutputToken} / 1M generated image tokens`);
  if (rates.inputToken !== undefined)
    parts.push(
      `$${rates.inputToken} input · $${rates.outputToken} output / 1M tokens`,
    );
  if (plan.llm?.creator) parts.push(`Creator: ${plan.llm.creator}`);
  if (rates.cacheReadToken !== undefined)
    parts.push(`$${rates.cacheReadToken} cached input / 1M`);
  if (plan.resources) {
    parts.push(`${plan.resources.vcpu} vCPU · ${plan.resources.ramGB} GB RAM`);
    if (plan.resources.diskGB) parts.push(`${plan.resources.diskGB} GB SSD`);
  }
  if (rates.monthly !== undefined || rates.hourly !== undefined)
    parts.push(
      `${money((rates.monthly ?? 0) + 730 * (rates.hourly ?? 0))}/mo base`,
    );
  if (rates.storage !== undefined && rates.storage > 0)
    parts.push(`$${rates.storage}/GB-month`);
  if (rates.egress !== undefined)
    parts.push(
      rates.egress === 0
        ? "No internet egress fee"
        : `$${rates.egress}/GB internet out`,
    );
  return (
    parts.join(" · ") ||
    (plan.published || plan.legacy
      ? "Reference rates + editable assumptions"
      : "Editable planning budget")
  );
}
