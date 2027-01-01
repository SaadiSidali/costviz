import { CheckCheck, Globe2, Layers3, Settings2 } from "lucide-react";
import type { Plan, UnitRates } from "../../config/catalog";
import {
  managementGuidance,
  managementLabels,
  providers,
  regions,
  serviceIds,
  services,
} from "../../config/catalog";
import { providerKinds } from "../../config/service-library";
import { Filter, hoursPerMonth, ManagementMode } from "../../config/values";
import { money } from "../../utils/format";

import { ServiceIcon } from "./ServiceIcon";

export const providerChoices = providers.map((provider) => ({
  value: provider,
  label: provider,
  icon: <ServiceIcon kind={providerKinds[provider]} small />,
  meta: `${serviceIds.filter((id) => services[id].provider === provider).length} services in the catalogue`,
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
      `${money((rates.monthly ?? 0) + hoursPerMonth * (rates.hourly ?? 0))}/mo base`,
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

export const providerFilters = [
  {
    value: Filter.allProviders,
    label: "All providers",
    icon: <Globe2 size={19} />,
    description:
      "Explore all providers, then compare their plans with the same usage.",
  },
  ...providerChoices,
];
export const managementFilters = [
  {
    value: Filter.all,
    label: "Managed & self-hosted",
    icon: <Layers3 size={19} />,
    description:
      "Explore both approaches. Managed services reduce platform maintenance; self-hosting gives you more operational control.",
  },
  ...Object.values(ManagementMode).map((mode) => ({
    value: mode,
    label: managementLabels[mode],
    icon:
      mode === ManagementMode.managed ? (
        <CheckCheck size={19} />
      ) : (
        <Settings2 size={19} />
      ),
    description: `${managementGuidance[mode].use} ${managementGuidance[mode].tradeoff}`,
  })),
];
