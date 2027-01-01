import type { Provider, ServiceProfile } from "../config/catalog";

const googleZones: Record<string, string[]> = {
  "us-central1": ["a", "b", "c", "f"],
  "us-east1": ["b", "c", "d"],
  "europe-west1": ["b", "c", "d"],
};
export function canonicalZone(
  p: Pick<ServiceProfile, "provider" | "region" | "zone">,
): string {
  if (p.provider === "AWS" && /^[a-f]$/.test(p.zone)) return p.region + p.zone;
  if (p.provider === "Google Cloud" && /^[a-f]$/.test(p.zone))
    return p.region + "-" + p.zone;
  if (p.provider === "Azure" && /^[abc]$/.test(p.zone))
    return String(p.zone.charCodeAt(0) - 96);
  return p.zone;
}
export function zoneChoices(provider: Provider, region: string) {
  if (
    [
      "OpenAI",
      "Anthropic",
      "Google AI",
      "DeepSeek",
      "Mistral",
      "xAI",
      "OpenRouter",
    ].includes(provider)
  )
    return [
      {
        value: "provider-managed",
        label: "Provider-managed API",
        meta: "No customer AZ selected",
        description:
          "Direct API pricing. Custom placement requires a supported regional endpoint and a separate quote; no private deployment is implied.",
      },
    ];
  if (provider === "AWS")
    return (
      region === "us-east-1"
        ? ["a", "b", "c", "d", "e", "f"]
        : region === "us-west-2"
          ? ["a", "b", "c", "d"]
          : ["a", "b", "c"]
    ).map((suffix) => ({
      value: region + suffix,
      label: region + suffix,
      meta: "Availability-zone name",
      description:
        "Account-mapped AZ name; verify available zones in your AWS account. Different accounts can map the same name to different physical zones.",
    }));
  if (provider === "Google Cloud" && googleZones[region])
    return googleZones[region].map((suffix) => ({
      value: region + "-" + suffix,
      label: region + "-" + suffix,
      meta: "Google Cloud zone",
      description:
        "A zone in this region. Product and machine-type availability must still be checked.",
    }));
  if (provider === "Azure")
    return ["1", "2", "3"].map((zone) => ({
      value: zone,
      label: `${region} · zone ${zone}`,
      meta: "Logical availability zone",
      description:
        "Zone numbering is subscription-specific. Check support for this product and SKU; not every region supports zone-redundant deployment.",
    }));
  if (["Hetzner", "Contabo", "Cloudflare"].includes(provider))
    return [
      {
        value: "a",
        label: "Provider location · no AZ selected",
        meta: "No independent AZ guarantee",
        description:
          "A location is not proof of separate failure domains. Use a different documented location or a custom label; verify physical separation with the provider.",
      },
    ];
  return ["a", "b", "c"].map((zone) => ({
    value: zone,
    label: `${zone} · custom failure domain`,
    meta: "Planning label",
    description:
      "Define failure domains for infrastructure you operate. No provider availability guarantee is implied.",
  }));
}
