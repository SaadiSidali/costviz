import {
  providers,
  serviceIds,
  services,
  type Kind,
  type ServiceId,
} from "./catalog";
export const providerKinds: Record<(typeof providers)[number], Kind> = {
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
const subtitles: Partial<Record<ServiceId, string>> = {
  eks: "Managed cluster · EKS",
  r2: "Zero egress storage",
  postgres: "Relational database",
  cloudfront: "Content delivery network",
};
export const serviceSubtitle = (id: ServiceId) =>
  subtitles[id] ?? services[id].provider;
export const categories = [
  ...new Set(serviceIds.map((id) => services[id].category)),
];
