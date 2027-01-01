import { type Billing, type ManagementMode, type Task, type ValueOf, ProviderName, hoursPerMonth } from "./values";
import referenceSnapshot from "../../public/provider-pricing.json";
import llmSnapshot from "../../public/llm-pricing.json";
import aiAdditions from "../../public/ai-additions.json";
export const regionalSnapshotDate = referenceSnapshot.checkedAt;
export const hostingProviders = [
  ProviderName.aws,
  ProviderName.azure,
  ProviderName.googleCloud,
  ProviderName.cloudflare,
  ProviderName.hetzner,
  ProviderName.contabo,
  ProviderName.custom,
] as const;
export const providers = [
  ...hostingProviders,
  ProviderName.openAI,
  ProviderName.anthropic,
  ProviderName.googleAI,
  ProviderName.deepSeek,
  ProviderName.mistral,
  ProviderName.xAI,
  ProviderName.openRouter,
] as const;
export type Provider = (typeof providers)[number];
export const regions: Record<Provider, string[]> = {
  AWS: ["us-east-1", "us-west-2", "eu-west-1"],
  Azure: ["eastus", "westus2", "westeurope"],
  "Google Cloud": ["us-central1", "us-east1", "europe-west1"],
  Cloudflare: ["global"],
  Hetzner: ["fsn1", "nbg1", "hel1", "ash", "hil", "sin"],
  Contabo: ["EU", "US", "Singapore"],
  "Custom host": ["custom"],
  OpenAI: ["global"],
  Anthropic: ["global"],
  "Google AI": ["global"],
  DeepSeek: ["global"],
  Mistral: ["global"],
  xAI: ["global"],
  OpenRouter: ["global"],
};
export const rateLabels = {
  monthly: "Base USD / month",
  hourly: "USD / instance hour",
  storage: "USD / GB-month",
  read: "USD / million reads",
  write: "USD / million writes",
  request: "USD / million requests",
  gbSecond: "USD / GB-second",
  cpuSecond: "USD / vCPU-second",
  egress: "Internet out USD / GB",
  ingress: "Data in USD / GB",
  processing: "Processing USD / GB",
  control: "Control plane USD / hour",
  worker: "USD / worker hour",
  freeStorage: "Included storage GB",
  freeReads: "Included reads",
  freeWrites: "Included writes",
  freeRequests: "Included requests",
  freeGBSeconds: "Included GB-seconds",
  freeCpuMs: "Included CPU milliseconds",
  freeEgress: "Included internet out GB",
  scanPerTB: "USD / TB scanned",
  inputToken: "USD / million uncached input tokens",
  outputToken: "USD / million output tokens (including reasoning)",
  cacheReadToken: "USD / million cached input tokens",
  cacheWriteToken: "USD / million cache-write input tokens",
  imageInputToken: "USD / million image input tokens",
  imageOutputToken: "USD / million generated image tokens",
  aiSearch: "USD / search operation",
  aiRequest: "USD / model request",
};
export type UnitRates = Record<keyof typeof rateLabels, number>;
export type Plan = {
  id: string;
  name: string;
  rates: Partial<UnitRates>;
  published?: boolean;
  note: string;
  legacy?: boolean;
  haIncluded?: boolean;
  minimumDiskGB?: number;
  llm?: {
    checkedAt: string;
    source?: string;
    creator?: string;
    vision?: boolean;
    contextTokens?: number;
    imagePresets?: { label: string; tokens: number }[];
    longContext?: { fromInputTokens: number; rates: Partial<UnitRates> };
  };
  references?: Record<
    string,
    {
      source: string;
      checkedAt: string;
      sku: string;
      effective: string;
      rates: Partial<UnitRates>;
    }
  >;
  resources?: { vcpu: number; ramGB: number; diskGB?: number };
};
export const defaultHostResources: NonNullable<Plan["resources"]> = {
  vcpu: 2,
  ramGB: 4,
};
type Definition = {
  name: string;
  short: string;
  provider: Provider;
  category: string;
  color: string;
  tint: string;
  icon: string;
  billing: Billing;
  plans: Plan[];
  source: string;
  movable?: boolean;
  management: Management;
};
export type Management = ValueOf<typeof ManagementMode>;
export const managementLabels: Record<Management, string> = {
  "self-hosted": "Self-hosted",
  managed: "Managed service",
  hybrid: "Managed control plane",
  research: "Architecture budget",
};
export const managementDescriptions: Record<Management, string> = {
  "self-hosted":
    "You operate the OS, application, patches and backups. Renting a VM or installing a database on it does not make the database managed.",
  managed:
    "The provider operates the service platform. You still manage your application, data, access policies and any backups outside the plan.",
  hybrid:
    "The provider operates the Kubernetes control plane. Worker capacity, workloads and their maintenance remain your responsibility unless separately covered.",
  research:
    "An architecture budget for a research system, not a purchasable managed service.",
};
export const managementGuidance: Record<
  Management,
  { use: string; tradeoff: string }
> = {
  managed: {
    use: "Choose when you want to ship quickly and spend less time operating infrastructure.",
    tradeoff:
      "Less platform maintenance; service limits, provider coupling and usage fees still matter.",
  },
  "self-hosted": {
    use: "Choose when you need OS-level control, custom software or want to use capacity you already operate.",
    tradeoff:
      "More control over capacity; you own patches, backups, monitoring and recovery. Budget your time too.",
  },
  hybrid: {
    use: "Choose when you need Kubernetes flexibility with a provider-operated control plane.",
    tradeoff:
      "The control plane is managed; workers, workloads, upgrades and their capacity still need attention.",
  },
  research: {
    use: "Choose to sketch a system-design idea and reserve an architecture budget.",
    tradeoff:
      "This is a conceptual building block, not a ready-to-buy hosted product.",
  },
};
const plan = (
  id: string,
  name: string,
  rates: Partial<UnitRates>,
  published = false,
  note = "Editable planning budget; verify the SKU, capacity and region with your provider.",
): Plan => ({ id, name, rates, published, note });
const legacy = (
  name: string,
  note = "Uses the linked published reference snapshot; infrastructure assumptions remain editable.",
): Plan[] => [
  {
    id: "default",
    name,
    rates: {},
    legacy: true,
    note,
  },
];
const hostPlans = (hourly = 0.025, storage = 0.115): Plan[] => [
  plan("small", "Small · 1 instance", { hourly, storage }),
  plan("production", "Production · larger instance", {
    hourly: hourly * 4,
    storage,
  }),
  plan("custom", "Custom / enterprise budget", { hourly: hourly * 8, storage }),
];
const colors: Record<Provider, [string, string]> = {
  AWS: ["#b47733", "#fff2df"],
  Azure: ["#087abc", "#e7f4ff"],
  "Google Cloud": ["#3879cc", "#edf3ff"],
  Cloudflare: ["#ce7431", "#fff0df"],
  Hetzner: ["#b92336", "#fff0f2"],
  Contabo: ["#24789b", "#eaf7fc"],
  "Custom host": ["#6260b5", "#efedff"],
  OpenAI: ["#147c66", "#e7f7f1"],
  Anthropic: ["#b56c4b", "#fff0e8"],
  "Google AI": ["#5876d6", "#eef0ff"],
  DeepSeek: ["#4266e8", "#edf1ff"],
  Mistral: ["#be631b", "#fff2e3"],
  xAI: ["#414456", "#eef0f5"],
  OpenRouter: ["#5e5a9c", "#efedff"],
};
export const providerColors = colors;
function service(
  name: string,
  provider: Provider,
  category: string,
  icon: string,
  billing: Billing,
  plans: Plan[],
  source: string,
  movable = false,
  management: Management = name.includes("research")
    ? "research"
    : billing === "cluster"
      ? "hybrid"
      : movable ||
          provider === "Custom host" ||
          (billing === "host" && category === "Compute")
        ? "self-hosted"
        : "managed",
): Definition {
  return {
    name,
    short: name.replace(/^(Amazon |Azure |Google |Cloudflare )/, ""),
    provider,
    category,
    icon: icon + ".svg",
    billing,
    plans,
    source,
    movable,
    management,
    color: colors[provider][0],
    tint: colors[provider][1],
  };
}
const aws = (slug: string) => `https://aws.amazon.com/${slug}/pricing/`;
const azure = (slug: string) =>
  `https://azure.microsoft.com/en-us/pricing/details/${slug}/`;
const gcp = (slug: string) => `https://cloud.google.com/${slug}/pricing`;
const engine = (
  name: string,
  icon: string,
  category: string,
  source: string,
  hourly = 0.025,
) =>
  service(
    name,
    "Custom host",
    category,
    icon,
    "host",
    hostPlans(hourly),
    source,
    true,
  );
const objectPlans = (
  standard: number,
  cool: number,
  egress: number,
  read: number,
  write: number,
): Plan[] => [
  plan("standard", "Standard / hot", {
    storage: standard,
    egress,
    read,
    write,
  }),
  plan(
    "cool",
    "Cool / nearline",
    {
      storage: cool,
      egress,
      read: read * 2,
      write: write * 2,
      processing: 0.01,
    },
    false,
    "Planning estimate includes a retrieval fee. Minimum retention, early deletion and minimum object size are excluded.",
  ),
  plan("custom", "Custom / enterprise budget", {
    storage: standard,
    egress,
    read,
    write,
  }),
];
const gatewayPlans = (hourly: number, processing: number): Plan[] => [
  plan("standard", "Standard", { hourly, processing }),
  plan("custom", "Custom / enterprise budget", { hourly, processing }),
];
const hostingPlan = (
  id: string,
  name: string,
  monthly: number,
  rates: Partial<UnitRates> = {},
  note = "Full-month USD planning budget, not a converted EUR quote. Included boot disk is in the base price; setup, tax, IPv4, licenses, backups and location surcharges need your own budget. You operate the OS and software.",
) =>
  plan(
    id,
    name,
    { monthly, hourly: 0, storage: 0, ingress: 0, ...rates },
    false,
    note,
  );
const hetznerTraffic = { egress: 0.0012, freeEgress: 20000 };
function llmPlans(provider: string): Plan[] {
  return llmSnapshot.models
    .filter((m) => m.provider === provider)
    .map((m) => {
      for (const rates of [m.rates, m.longContext?.rates]) {
        if (
          rates &&
          Object.entries(rates).some(
            ([key, value]) =>
              !Object.hasOwn(rateLabels, key) ||
              !Number.isFinite(value) ||
              value < 0,
          )
        )
          throw Error("Invalid LLM pricing snapshot.");
      }
      return {
        id: m.id,
        name: m.name,
        rates: m.rates,
        published: true,
        note: m.note,
        llm: {
          checkedAt: llmSnapshot.checkedAt,
          ...(m.longContext ? { longContext: m.longContext } : {}),
        },
      };
    });
}
export const catalog = {
  openrouter: service(
    "OpenRouter · frontier & Meta Llama",
    "OpenRouter",
    "AI & LLM",
    "openrouter",
    "llm",
    [],
    "https://openrouter.ai/api/v1/models",
  ),
  llama: service(
    "Meta Llama · hosted by OpenRouter",
    "OpenRouter",
    "AI & LLM",
    "meta",
    "llm",
    [],
    "https://openrouter.ai/meta-llama",
  ),
  chatgpt: service(
    "ChatGPT subscriptions",
    "OpenAI",
    "AI & LLM",
    "openai",
    "seats",
    [
      plan(
        "plus",
        "Plus · USD monthly seat",
        { monthly: 20 },
        true,
        "Consumer ChatGPT subscription, not API tokens. Usage caps and eligible credits vary. Taxes excluded; verify checkout.",
      ),
    ],
    "https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus",
  ),
  openai: service(
    "OpenAI API",
    "OpenAI",
    "AI & LLM",
    "openai",
    "llm",
    llmPlans("OpenAI"),
    "https://developers.openai.com/api/docs/pricing",
  ),
  anthropic: service(
    "Anthropic Claude API",
    "Anthropic",
    "AI & LLM",
    "anthropic",
    "llm",
    llmPlans("Anthropic"),
    "https://platform.claude.com/docs/en/about-claude/pricing",
  ),
  gemini: service(
    "Google Gemini API",
    "Google AI",
    "AI & LLM",
    "gemini",
    "llm",
    llmPlans("Google AI"),
    "https://aistudio.google.com/docs/pricing",
  ),
  deepseek: service(
    "DeepSeek API",
    "DeepSeek",
    "AI & LLM",
    "deepseek",
    "llm",
    llmPlans("DeepSeek"),
    "https://api-docs.deepseek.com/quick_start/pricing/",
  ),
  mistral: service(
    "Mistral API",
    "Mistral",
    "AI & LLM",
    "mistral",
    "llm",
    llmPlans("Mistral"),
    "https://docs.mistral.ai/inference/pricing",
  ),
  grok: service(
    "Grok API",
    "xAI",
    "AI & LLM",
    "grok",
    "llm",
    llmPlans("xAI"),
    "https://docs.grok.com/developers/pricing",
  ),
  hetznercloud: service(
    "Hetzner Cloud · shared x86",
    "Hetzner",
    "Compute",
    "hetzner",
    "host",
    [
      hostingPlan("small", "Cost-optimized · small budget", 5, hetznerTraffic),
      hostingPlan(
        "medium",
        "Regular performance · medium budget",
        10,
        hetznerTraffic,
      ),
      hostingPlan(
        "large",
        "Regular performance · large budget",
        20,
        hetznerTraffic,
      ),
    ],
    "https://www.hetzner.com/cloud/",
  ),
  hetznerarm: service(
    "Hetzner Cloud · Arm",
    "Hetzner",
    "Compute",
    "hetzner",
    "host",
    [
      hostingPlan("small", "Shared Arm · small budget", 5, hetznerTraffic),
      hostingPlan("medium", "Shared Arm · medium budget", 9, hetznerTraffic),
    ],
    "https://www.hetzner.com/cloud/",
  ),
  hetznerdedicatedcpu: service(
    "Hetzner Cloud · dedicated vCPU",
    "Hetzner",
    "Compute",
    "hetzner",
    "host",
    [
      hostingPlan("small", "Dedicated vCPU · small budget", 16, hetznerTraffic),
      hostingPlan(
        "medium",
        "Dedicated vCPU · medium budget",
        32,
        hetznerTraffic,
      ),
      hostingPlan("large", "Dedicated vCPU · large budget", 64, hetznerTraffic),
    ],
    "https://www.hetzner.com/cloud/",
  ),
  hetznerdedicated: service(
    "Hetzner Dedicated Root Server",
    "Hetzner",
    "Compute",
    "hetzner",
    "host",
    [
      hostingPlan("amd", "AMD root server budget", 55, { egress: 0 }),
      hostingPlan("intel", "Intel root server budget", 85, { egress: 0 }),
    ],
    "https://www.hetzner.com/dedicated-rootserver/",
  ),
  hetznermanaged: service(
    "Hetzner Managed Server",
    "Hetzner",
    "Compute",
    "hetzner",
    "host",
    [
      hostingPlan(
        "mc-entry",
        "MC · entry managed budget",
        45,
        { egress: 0 },
        "USD planning budget for provider-managed hosting/OS. Confirm supported applications, database scope, backups, setup fees and service terms; this is not a generic managed PostgreSQL SKU.",
      ),
      hostingPlan(
        "mc-production",
        "MC · production managed budget",
        90,
        { egress: 0 },
        "USD planning budget for provider-managed hosting/OS. Confirm supported applications, database scope and service terms.",
      ),
    ],
    "https://www.hetzner.com/managed-server/",
    false,
    "managed",
  ),
  hetznerobject: service(
    "Hetzner Object Storage",
    "Hetzner",
    "Storage",
    "hetzner",
    "object",
    [
      plan(
        "standard",
        "S3-compatible · base + usage budget",
        {
          monthly: 6,
          storage: 0.006,
          freeStorage: 1000,
          freeEgress: 1000,
          egress: 0.0012,
          ingress: 0,
        },
        false,
        "USD planning rates. Base allowance is shared across this account's buckets: 1 TB storage and 1 TB outbound. TB-hours, currency, tax and exact overage units require your quote.",
      ),
    ],
    "https://www.hetzner.com/storage/object-storage/",
  ),
  hetznerbox: service(
    "Hetzner Storage Box",
    "Hetzner",
    "Storage",
    "hetzner",
    "host",
    [
      hostingPlan(
        "bx11",
        "BX11 · 1 TB capacity budget",
        5,
        { egress: 0 },
        "Provider-operated backup storage, not a VM or S3 bucket. USD monthly capacity budget; no automatic upgrade when stored data exceeds the chosen tier.",
      ),
      hostingPlan(
        "bx21",
        "BX21 · 5 TB capacity budget",
        15,
        { egress: 0 },
        "USD budget for provider-operated backup storage; selected capacity does not automatically scale.",
      ),
      hostingPlan(
        "bx31",
        "BX31 · 10 TB capacity budget",
        30,
        { egress: 0 },
        "USD budget for provider-operated backup storage; selected capacity does not automatically scale.",
      ),
    ],
    "https://www.hetzner.com/storage/storage-box/",
  ),
  hetznervolume: service(
    "Hetzner Cloud Volume",
    "Hetzner",
    "Storage",
    "hetzner",
    "host",
    [
      plan("ssd", "SSD volume capacity budget", {
        storage: 0.055,
        ingress: 0,
        egress: 0,
      }),
    ],
    "https://www.hetzner.com/cloud/",
  ),
  hetznerlb: service(
    "Hetzner Load Balancer",
    "Hetzner",
    "Networking",
    "hetzner",
    "network",
    [
      hostingPlan(
        "lb11",
        "LB11 budget",
        6,
        { egress: 0.0012, freeEgress: 20000 },
        "USD planning budget for a provider-operated load balancer. Confirm included traffic, public IPv4 and location pricing.",
      ),
      hostingPlan(
        "lb21",
        "LB21 budget",
        18,
        { egress: 0.0012, freeEgress: 20000 },
        "USD planning budget for a provider-operated load balancer. Confirm included traffic, public IPv4 and location pricing.",
      ),
    ],
    "https://www.hetzner.com/cloud/",
  ),
  contabovps: service(
    "Contabo Cloud VPS",
    "Contabo",
    "Compute",
    "contabo",
    "host",
    [
      {
        ...hostingPlan("vps4", "Cloud VPS 4 budget", 7, { egress: 0 }),
        resources: { vcpu: 4, ramGB: 8, diskGB: 100 },
      },
      {
        ...hostingPlan("vps6", "Cloud VPS 6 budget", 10, { egress: 0 }),
        resources: { vcpu: 6, ramGB: 12, diskGB: 200 },
      },
      {
        ...hostingPlan("vps8", "Cloud VPS 8 budget", 18, { egress: 0 }),
        resources: { vcpu: 8, ramGB: 24, diskGB: 300 },
      },
    ],
    "https://contabo.com/en/vps/",
  ),
  contaboperformance: service(
    "Contabo Performance VPS",
    "Contabo",
    "Compute",
    "contabo",
    "host",
    [
      hostingPlan("small", "Performance · small budget", 15, { egress: 0 }),
      hostingPlan("medium", "Performance · medium budget", 30, { egress: 0 }),
      hostingPlan("large", "Performance · large budget", 60, { egress: 0 }),
    ],
    "https://contabo.com/en/vps-performance/",
  ),
  contabovds: service(
    "Contabo Cloud VDS",
    "Contabo",
    "Compute",
    "contabo",
    "host",
    [
      hostingPlan("s", "Cloud VDS S budget", 60, { egress: 0 }),
      hostingPlan("m", "Cloud VDS M budget", 80, { egress: 0 }),
      hostingPlan("l", "Cloud VDS L budget", 110, { egress: 0 }),
    ],
    "https://contabo.com/en/vps-dedicated/",
  ),
  contabodedicated: service(
    "Contabo Dedicated Server",
    "Contabo",
    "Compute",
    "contabo",
    "host",
    [
      hostingPlan("entry", "Bare metal · entry budget", 100, { egress: 0 }),
      hostingPlan("production", "Bare metal · production budget", 180, {
        egress: 0,
      }),
    ],
    "https://contabo.com/en/dedicated-servers/",
  ),
  contabostorage: service(
    "Contabo Storage VPS",
    "Contabo",
    "Storage",
    "contabo",
    "host",
    [
      hostingPlan("small", "Storage VPS · small budget", 10, { egress: 0 }),
      hostingPlan("large", "Storage VPS · large budget", 25, { egress: 0 }),
    ],
    "https://contabo.com/en/storage-vps/",
    false,
    "self-hosted",
  ),
  contaboobject: service(
    "Contabo Object Storage",
    "Contabo",
    "Storage",
    "contabo",
    "object",
    [
      plan(
        "capacity",
        "S3-compatible · capacity budget",
        {
          storage: 0.012,
          monthly: 3,
          freeStorage: 250,
          ingress: 0,
          egress: 0,
          read: 0,
          write: 0,
        },
        false,
        "USD capacity planning budget with an illustrative base tier and included capacity. The provider offers tiered storage with transfer included; edit the base, included GB and overage to match your actual tier. Existing Contabo customer account required. This is managed object storage, not a self-hosted S3 server.",
      ),
    ],
    "https://contabo.com/en/object-storage/",
  ),
  cloudwatch: service(
    "Amazon CloudWatch",
    "AWS",
    "Observability",
    "cloudwatch",
    "network",
    [
      plan(
        "logs",
        "Logs ingestion budget",
        { processing: 0.5, monthly: 10 },
        false,
        "Use Connections to enter ingested GB. Monthly budget covers retention, metrics and alarms; edit it for your usage.",
      ),
      plan("custom", "Custom monitoring budget", { monthly: 50 }),
    ],
    aws("cloudwatch"),
  ),
  nagios: engine("Nagios", "linux", "Observability", "https://www.nagios.org/"),
  statsd: service(
    "StatsD · metrics collector",
    "Custom host",
    "Observability",
    "linux",
    "host",
    [
      plan("embedded", "Co-located collector · no extra host", {}),
      ...hostPlans(),
    ],
    "https://github.com/statsd/statsd",
    true,
  ),
  graphite: engine(
    "Graphite",
    "linux",
    "Observability",
    "https://graphiteapp.org/",
  ),
  ipv4: service(
    "AWS Elastic IP / public IPv4",
    "AWS",
    "Networking",
    "vpc",
    "network",
    [plan("address", "Public IPv4 address budget", { hourly: 0.005 })],
    aws("vpc"),
  ),
  nutch: engine(
    "Apache Nutch crawler",
    "apache",
    "Search",
    "https://nutch.apache.org/",
    0.08,
  ),
  cfdns: service(
    "Cloudflare DNS",
    "Cloudflare",
    "DNS & discovery",
    "cloudflare",
    "requests",
    [
      plan("free", "Free DNS", {}),
      plan("pro", "Pro bundled zone budget", { monthly: 20 }),
      plan("business", "Business bundled zone budget", { monthly: 200 }),
    ],
    "https://www.cloudflare.com/plans/",
  ),
  cfcdn: service(
    "Cloudflare CDN",
    "Cloudflare",
    "Networking",
    "cloudflare",
    "object",
    [
      plan("free", "Free CDN budget", {}),
      plan("pro", "Pro bundled zone budget", { monthly: 20 }),
      plan("business", "Business bundled zone budget", { monthly: 200 }),
    ],
    "https://www.cloudflare.com/plans/",
  ),
  etcd: engine("etcd", "etcd", "DNS & discovery", "https://etcd.io/"),
  flockdb: service(
    "FlockDB · archived graph store",
    "Custom host",
    "Database",
    "twitter",
    "host",
    [
      plan(
        "legacy",
        "Legacy hosting budget",
        { hourly: 0.025, storage: 0.115 },
        false,
        "Archived Twitter graph database; this is an editable self-hosted infrastructure budget, not a managed offering.",
      ),
    ],
    "https://github.com/twitter-archive/flockdb",
    true,
  ),
  hazelcast: engine(
    "Hazelcast",
    "hazelcast",
    "Cache",
    "https://hazelcast.com/",
  ),
  ironmq: service(
    "IronMQ",
    "Custom host",
    "Messaging",
    "ironmq",
    "requests",
    [
      plan("standard", "Standard capacity budget", { monthly: 50 }),
      plan("enterprise", "Enterprise editable budget", { monthly: 200 }),
    ],
    "https://www.iron.io/mq",
  ),
  lucene: service(
    "Lucene · embedded search",
    "Custom host",
    "Search",
    "lucene",
    "host",
    [
      plan("embedded", "Embedded library · no extra host", {}),
      plan("dedicated", "Dedicated search host budget", {
        hourly: 0.08,
        storage: 0.115,
      }),
    ],
    "https://lucene.apache.org/",
    true,
  ),
  storm: engine(
    "Storm",
    "storm",
    "Analytics",
    "https://storm.apache.org/",
    0.1,
  ),
  redshift: service(
    "Amazon Redshift",
    "AWS",
    "Analytics",
    "redshift",
    "host",
    [
      plan("provisioned", "Provisioned warehouse budget", {
        hourly: 1.086,
        storage: 0.024,
      }),
      plan("serverless", "Serverless average capacity budget", {
        hourly: 1.5,
        storage: 0.024,
      }),
    ],
    aws("redshift"),
  ),
  bigquery: service(
    "Google BigQuery",
    "Google Cloud",
    "Analytics",
    "gcp",
    "warehouse",
    [
      plan("ondemand", "On-demand scan budget", {
        storage: 0.02,
        scanPerTB: 6.25,
      }),
      plan("capacity", "Capacity / slots monthly budget", {
        monthly: 2000,
        storage: 0.02,
      }),
    ],
    gcp("bigquery"),
  ),
  spanner: service(
    "Google Spanner",
    "Google Cloud",
    "Database",
    "gcp",
    "host",
    hostPlans(0.9, 0.3),
    gcp("spanner"),
  ),
  hdfs: engine(
    "Hadoop File System · HDFS",
    "hadoop",
    "Storage",
    "https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html",
    0.08,
  ),
  gfs: service(
    "Google File System · research model",
    "Custom host",
    "Storage",
    "gcp",
    "host",
    [
      plan(
        "architecture",
        "Distributed filesystem budget",
        { hourly: 0.08, storage: 0.08 },
        false,
        "GFS is an internal research system, not a purchasable cloud SKU. These editable host/disk rates model its architecture.",
      ),
    ],
    "https://research.google/pubs/the-google-file-system/",
    true,
  ),
  chubby: service(
    "Chubby · research model",
    "Custom host",
    "DNS & discovery",
    "gcp",
    "host",
    [
      plan(
        "architecture",
        "Coordination service budget",
        { hourly: 0.025, storage: 0.115 },
        false,
        "Chubby is an internal research system, not a purchasable SKU. This is an editable coordination-host budget; etcd and ZooKeeper are deployable alternatives.",
      ),
    ],
    "https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/",
    true,
  ),
  dapper: service(
    "Dapper · research tracing model",
    "Custom host",
    "Observability",
    "gcp",
    "host",
    [
      plan(
        "architecture",
        "Tracing infrastructure budget",
        { hourly: 0.025, storage: 0.115 },
        false,
        "Dapper is an internal research system, not a purchasable SKU. This models tracing host/storage capacity. Sampling and retained trace volume require your own budget.",
      ),
    ],
    "https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/",
    true,
  ),
  s3: service(
    "Amazon S3",
    "AWS",
    "Storage",
    "s3",
    "s3",
    [
      ...legacy("Standard · US East"),
      ...objectPlans(0.0125, 0.004, 0.09, 1, 10).slice(1),
    ],
    aws("s3"),
  ),
  r2: service(
    "Cloudflare R2",
    "Cloudflare",
    "Storage",
    "r2",
    "r2",
    [
      ...legacy("Standard · published snapshot"),
      plan("infrequent", "Infrequent Access budget", {
        storage: 0.01,
        read: 0.9,
        write: 9,
        processing: 0.01,
      }),
      plan("custom", "Custom budget", {
        storage: 0.0185,
        read: 0.36,
        write: 4.5,
      }),
    ],
    "https://developers.cloudflare.com/r2/pricing/",
  ),
  cloudfront: service(
    "CloudFront",
    "AWS",
    "Networking",
    "cloudfront",
    "cdn",
    [
      ...legacy("Pay as you go · US"),
      plan("custom", "Custom / enterprise budget", {
        egress: 0.085,
        request: 1,
      }),
    ],
    aws("cloudfront"),
  ),
  lambda: service(
    "AWS Lambda",
    "AWS",
    "Compute",
    "lambda",
    "lambda",
    [
      ...legacy("x86 · on demand"),
      plan("arm", "Arm budget", {
        request: 0.2,
        gbSecond: 0.0000133334,
        freeRequests: 1e6,
        freeGBSeconds: 400000,
      }),
    ],
    aws("lambda"),
  ),
  workers: service(
    "Cloudflare Workers",
    "Cloudflare",
    "Compute",
    "workers",
    "workers",
    [
      ...legacy("Workers Paid"),
      plan("custom", "Custom / enterprise budget", {
        monthly: 5,
        request: 0.3,
        cpuSecond: 0.00002,
        freeRequests: 1e7,
        freeCpuMs: 3e7,
      }),
    ],
    "https://developers.cloudflare.com/workers/platform/pricing/",
  ),
  postgres: service(
    "PostgreSQL",
    "Custom host",
    "Database",
    "postgres",
    "host",
    [
      ...legacy(
        "Self hosted · custom rates",
        "Illustrative host and disk rates, not a PostgreSQL vendor quote. Set your hosting and license budget here.",
      ),
      ...hostPlans(),
    ],
    "https://www.postgresql.org/",
    true,
  ),
  eks: service(
    "Kubernetes · AWS EKS",
    "AWS",
    "Compute",
    "kubernetes",
    "cluster",
    [
      ...legacy("Standard support"),
      plan("extended", "Extended support budget", {
        control: 0.6,
        worker: 0.0416,
        storage: 0.115,
      }),
    ],
    aws("eks"),
  ),
  ec2: service(
    "Amazon EC2",
    "AWS",
    "Compute",
    "ec2",
    "host",
    hostPlans(0.0208, 0.08),
    aws("ec2/on-demand"),
  ),
  fargate: service(
    "Amazon ECS on Fargate", "AWS", "Compute", "ec2", "host",
    [{ ...plan("always-on", "1 vCPU / 2 GB · always-on budget", { hourly: 0.0493704 }, false,
      "730 hours/month at US East Linux/x86 planning rates. Includes 20 GB ephemeral disk, not durable storage. Load balancing, public IPv4, logs and transfer are separate. Custom sizing is proportional, not SKU matching."),
      resources: { vcpu: 1, ramGB: 2, diskGB: 20 } }],
    aws("fargate"), false, "managed",
  ),
  containerapps: service(
    "Azure Container Apps", "Azure", "Compute", "azure-functions", "host",
    [{ ...plan("always-on", "1 vCPU / 2 GB · active capacity budget", { hourly: 0.108 }, false,
      "Editable active-capacity budget for 730 hours/month; verify region and consumption rates. Excludes free/idle discounts, requests, logs and transfer. Ephemeral disk is not durable storage; custom sizing is proportional."),
      resources: { vcpu: 1, ramGB: 2, diskGB: 20 } }],
    azure("container-apps"), false, "managed",
  ),
  cloudruninstance: service(
    "Google Cloud Run · always-on", "Google Cloud", "Compute", "gcp", "host",
    [{ ...plan("always-on", "1 vCPU / 2 GB · instance capacity budget", { hourly: 0.0792 }, false,
      "730 hours/month using Tier 1 instance CPU and memory rates, before free allowances. Ephemeral disk is not durable storage. Model WebSocket reconnections and task runtime limits in your application; custom sizing is proportional."),
      resources: { vcpu: 1, ramGB: 2, diskGB: 20 } }],
    gcp("run"), false, "managed",
  ),
  azurevm: service(
    "Azure Virtual Machines",
    "Azure",
    "Compute",
    "azure-vm",
    "host",
    [
      plan(
        "b1s",
        "B1s · Linux · East US",
        { hourly: 0.0104, storage: 0.1 },
        true,
        "VM hourly rate verified with Azure Retail Prices API. Disk is an editable estimate.",
      ),
      plan(
        "b2s",
        "B2s · Linux · East US",
        { hourly: 0.0416, storage: 0.1 },
        true,
        "VM hourly rate verified with Azure Retail Prices API. Disk is an editable estimate.",
      ),
      plan(
        "d2sv5",
        "D2s v5 · Linux · East US",
        { hourly: 0.096, storage: 0.1 },
        true,
        "VM hourly rate verified with Azure Retail Prices API. Disk is an editable estimate.",
      ),
    ],
    azure("virtual-machines/linux"),
  ),
  gce: service(
    "Google Compute Engine",
    "Google Cloud",
    "Compute",
    "gcp",
    "host",
    hostPlans(0.067, 0.1),
    gcp("compute/vm-instance"),
  ),
  functions: service(
    "Azure Functions",
    "Azure",
    "Compute",
    "azure-functions",
    "lambda",
    [
      plan("consumption", "Consumption budget", {
        request: 0.2,
        gbSecond: 0.000016,
        freeRequests: 1e6,
        freeGBSeconds: 400000,
      }),
      plan("premium", "Premium budget", {
        monthly: 150,
        request: 0.2,
        gbSecond: 0.000016,
      }),
    ],
    azure("functions"),
  ),
  cloudrun: service(
    "Google Cloud Run",
    "Google Cloud",
    "Compute",
    "gcp",
    "serverless",
    [
      plan("requests", "Request based budget", {
        request: 0.4,
        gbSecond: 0.0000025,
        cpuSecond: 0.000024,
      }),
      plan("instance", "Instance based budget", {
        monthly: 10,
        gbSecond: 0.000002,
        cpuSecond: 0.000018,
      }),
    ],
    gcp("run"),
  ),
  aks: service(
    "Azure Kubernetes Service",
    "Azure",
    "Compute",
    "azure-aks",
    "cluster",
    [
      plan("free", "Free control plane · paid workers", {
        control: 0,
        worker: 0.096,
        storage: 0.1,
      }),
      plan("standard", "Standard budget", {
        control: 0.1,
        worker: 0.096,
        storage: 0.1,
      }),
      plan("premium", "Premium budget", {
        control: 0.6,
        worker: 0.096,
        storage: 0.1,
      }),
    ],
    azure("kubernetes-service"),
  ),
  gke: service(
    "Google Kubernetes Engine",
    "Google Cloud",
    "Compute",
    "kubernetes",
    "cluster",
    [
      plan("standard", "Standard budget", {
        control: 0.1,
        worker: 0.067,
        storage: 0.1,
      }),
      plan(
        "autopilot",
        "Autopilot provisioned budget",
        { control: 0.1, worker: 0.1, storage: 0.1 },
        false,
        "Worker rate represents a provisioned resource budget. Pod vCPU, memory and ephemeral storage must be converted into that budget.",
      ),
    ],
    gcp("kubernetes-engine"),
  ),
  appserver: engine(
    "Application server / microservice",
    "nginx",
    "Compute",
    "https://github.com/donnemartin/system-design-primer#application-layer",
  ),
  azureblob: service(
    "Azure Blob Storage",
    "Azure",
    "Storage",
    "azure-storage",
    "object",
    objectPlans(0.0184, 0.01, 0.087, 0.4, 5),
    azure("storage/blobs"),
  ),
  gcs: service(
    "Google Cloud Storage",
    "Google Cloud",
    "Storage",
    "gcp",
    "object",
    objectPlans(0.02, 0.01, 0.12, 0.4, 5),
    gcp("storage"),
  ),
  ebs: service(
    "Amazon EBS",
    "AWS",
    "Storage",
    "ebs",
    "host",
    [
      plan("gp3", "gp3 storage budget", { storage: 0.08 }),
      plan(
        "io2",
        "io2 capacity budget",
        { storage: 0.125 },
        false,
        "Provisioned IOPS charges must be added to the monthly budget.",
      ),
    ],
    aws("ebs"),
  ),
  disk: service(
    "Azure Managed Disks",
    "Azure",
    "Storage",
    "azure-storage",
    "host",
    [
      plan("ssd", "SSD capacity budget", { storage: 0.1 }),
      plan("premium", "Premium capacity budget", { storage: 0.2 }),
    ],
    azure("managed-disks"),
  ),
  rds: service(
    "Amazon RDS",
    "AWS",
    "Database",
    "rds",
    "host",
    [
      plan(
        "postgres",
        "PostgreSQL · small instance budget",
        {
          hourly: 0.032,
          storage: 0.115,
        },
        false,
        "Choose for PostgreSQL-specific SQL, data types or extensions. Check supported extensions and engine versions; this is an editable managed-instance budget.",
      ),
      plan(
        "mysql",
        "MySQL · small instance budget",
        {
          hourly: 0.032,
          storage: 0.115,
        },
        false,
        "Choose for existing MySQL applications and ecosystem compatibility. Check engine versions and connection limits; this is an editable managed-instance budget.",
      ),
      plan(
        "oracle",
        "Oracle · license included budget",
        {
          hourly: 0.22,
          storage: 0.115,
        },
        false,
        "Choose for applications that depend on Oracle features. Licensing and supported editions can dominate cost; confirm the terms behind this license-included planning budget.",
      ),
      plan(
        "sqlserver",
        "SQL Server · license included budget",
        {
          hourly: 0.3,
          storage: 0.115,
        },
        false,
        "Choose for SQL Server, T-SQL and Microsoft-oriented applications. Match the edition and license terms to your workload; this license-included budget needs a provider quote.",
      ),
    ],
    aws("rds"),
  ),
  azurepg: service(
    "Azure Database for PostgreSQL",
    "Azure",
    "Database",
    "postgres",
    "host",
    hostPlans(0.04, 0.115),
    azure("postgresql/flexible-server"),
  ),
  azuremysql: service(
    "Azure Database for MySQL",
    "Azure",
    "Database",
    "mysql",
    "host",
    hostPlans(0.04, 0.115),
    azure("mysql"),
  ),
  azuresql: service(
    "Azure SQL Database",
    "Azure",
    "Database",
    "azure-sql",
    "host",
    hostPlans(0.08, 0.115),
    azure("azure-sql-database/single"),
  ),
  cloudsql: service(
    "Google Cloud SQL",
    "Google Cloud",
    "Database",
    "gcp",
    "host",
    [
      plan(
        "postgres",
        "PostgreSQL budget",
        { hourly: 0.05, storage: 0.17 },
        false,
        "Choose for PostgreSQL-specific SQL, data types or extensions. Check supported extensions and engine versions; this is an editable managed-instance budget.",
      ),
      plan(
        "mysql",
        "MySQL budget",
        { hourly: 0.05, storage: 0.17 },
        false,
        "Choose for existing MySQL applications and ecosystem compatibility. Check engine versions and connection limits; this is an editable managed-instance budget.",
      ),
      plan("sqlserver", "SQL Server budget", { hourly: 0.25, storage: 0.17 }),
    ],
    gcp("sql"),
  ),
  dynamodb: service(
    "Amazon DynamoDB",
    "AWS",
    "Database",
    "dynamodb",
    "requests",
    [
      plan("ondemand", "On demand budget", {
        storage: 0.25,
        read: 0.125,
        write: 0.625,
      }),
      plan("provisioned", "Provisioned capacity budget", {
        monthly: 25,
        storage: 0.25,
      }),
    ],
    aws("dynamodb"),
  ),
  cosmos: service(
    "Azure Cosmos DB",
    "Azure",
    "Database",
    "azure-cosmos",
    "requests",
    [
      plan(
        "serverless",
        "Serverless RU budget",
        { storage: 0.25, request: 1.25 },
        false,
        "Request rate assumes five request units per API call. Edit for your RU profile.",
      ),
      plan("provisioned", "Provisioned RU budget", {
        monthly: 24,
        storage: 0.25,
      }),
    ],
    azure("cosmos-db"),
  ),
  firestore: service(
    "Google Firestore",
    "Google Cloud",
    "Database",
    "gcp",
    "requests",
    [
      plan("native", "Native mode budget", {
        storage: 0.18,
        read: 0.6,
        write: 1.8,
      }),
      plan("custom", "Custom capacity budget", { monthly: 25, storage: 0.18 }),
    ],
    gcp("firestore"),
  ),
  bigtable: service(
    "Google Bigtable",
    "Google Cloud",
    "Database",
    "gcp",
    "host",
    hostPlans(0.65, 0.17),
    gcp("bigtable"),
  ),
  mysql: engine("MySQL", "mysql", "Database", "https://www.mysql.com/"),
  oracle: engine(
    "Oracle Database",
    "oracle",
    "Database",
    "https://www.oracle.com/database/",
    0.22,
  ),
  mongodb: engine(
    "MongoDB",
    "mongodb",
    "Database",
    "https://www.mongodb.com/pricing",
    0.08,
  ),
  couchdb: engine(
    "CouchDB",
    "couchdb",
    "Database",
    "https://couchdb.apache.org/",
  ),
  cassandra: engine(
    "Cassandra",
    "cassandra",
    "Database",
    "https://cassandra.apache.org/",
    0.08,
  ),
  hbase: engine(
    "HBase",
    "hbase",
    "Database",
    "https://hbase.apache.org/",
    0.08,
  ),
  neo4j: engine(
    "Neo4j",
    "neo4j",
    "Database",
    "https://neo4j.com/pricing/",
    0.08,
  ),
  redis: engine("Redis", "redis", "Cache", "https://redis.io/"),
  memcached: engine(
    "Memcached",
    "memcached",
    "Cache",
    "https://memcached.org/",
  ),
  elasticache: service(
    "Amazon ElastiCache",
    "AWS",
    "Cache",
    "elasticache",
    "host",
    hostPlans(0.034, 0),
    aws("elasticache"),
  ),
  azurecache: service(
    "Azure Managed Redis",
    "Azure",
    "Cache",
    "redis",
    "host",
    hostPlans(0.1, 0),
    azure("managed-redis"),
  ),
  memorystore: service(
    "Google Memorystore",
    "Google Cloud",
    "Cache",
    "redis",
    "host",
    hostPlans(0.049, 0),
    gcp("memorystore"),
  ),
  varnish: engine("Varnish", "varnish", "Cache", "https://varnish-cache.org/"),
  sqs: service(
    "Amazon SQS",
    "AWS",
    "Messaging",
    "sqs",
    "requests",
    [
      plan("standard", "Standard queue budget", {
        request: 0.4,
        freeRequests: 1e6,
      }),
      plan("fifo", "FIFO queue budget", { request: 0.5, freeRequests: 1e6 }),
    ],
    aws("sqs"),
  ),
  cfqueues: service(
    "Cloudflare Queues", "Cloudflare", "Messaging", "cloudflare", "cfqueues",
    [plan("paid", "Workers Paid · queue operation budget", { monthly: 5, request: 0.4, freeRequests: 1e6, ingress: 0, egress: 0 }, true,
      "Workers Paid account floor: $5/month, shared with modeled Workers. Includes 1M queue operations/month, then $0.40/M. Shared API requests represent billable queue operations, not messages: count writes, reads, deletes, retries and each 64 KB chunk (including metadata). Consumer CPU, account usage elsewhere and retention limits need review. Workers Free daily quotas are not modeled. Reviewed 2026-12-31.")],
    "https://developers.cloudflare.com/queues/platform/pricing/",
  ),
  servicebus: service(
    "Azure Service Bus",
    "Azure",
    "Messaging",
    "azure-servicebus",
    "requests",
    [
      plan("basic", "Basic budget", { request: 0.05 }),
      plan("standard", "Standard budget", { monthly: 10, request: 0.8 }),
      plan("premium", "Premium capacity budget", { monthly: 700 }),
    ],
    azure("service-bus"),
  ),
  pubsub: service(
    "Google Pub/Sub",
    "Google Cloud",
    "Messaging",
    "gcp",
    "network",
    gatewayPlans(0, 0.04),
    gcp("pubsub"),
  ),
  kafka: engine(
    "Kafka",
    "kafka",
    "Messaging",
    "https://kafka.apache.org/",
    0.08,
  ),
  rabbitmq: engine(
    "RabbitMQ",
    "rabbitmq",
    "Messaging",
    "https://www.rabbitmq.com/",
  ),
  celery: engine(
    "Celery task workers",
    "celery",
    "Messaging",
    "https://docs.celeryq.dev/",
  ),
  elasticsearch: engine(
    "Elasticsearch",
    "elasticsearch",
    "Search",
    "https://www.elastic.co/elasticsearch",
    0.08,
  ),
  solr: engine("Solr", "solr", "Search", "https://solr.apache.org/", 0.08),
  opensearch: service(
    "Amazon OpenSearch",
    "AWS",
    "Search",
    "opensearch",
    "host",
    hostPlans(0.1, 0.135),
    aws("opensearch-service"),
  ),
  azuresearch: service(
    "Azure AI Search",
    "Azure",
    "Search",
    "azure-search",
    "host",
    hostPlans(0.1, 0),
    azure("search"),
  ),
  hadoop: engine(
    "Hadoop / MapReduce",
    "hadoop",
    "Analytics",
    "https://hadoop.apache.org/",
    0.1,
  ),
  spark: engine(
    "Spark",
    "spark",
    "Analytics",
    "https://spark.apache.org/",
    0.1,
  ),
  route53: service(
    "Amazon Route 53",
    "AWS",
    "DNS & discovery",
    "route53",
    "requests",
    [
      plan("standard", "Standard hosted zone budget", {
        monthly: 0.5,
        request: 0.4,
      }),
      plan("routing", "Advanced routing budget", {
        monthly: 0.5,
        request: 0.7,
      }),
    ],
    aws("route53"),
  ),
  azuredns: service(
    "Azure DNS",
    "Azure",
    "DNS & discovery",
    "azure-dns",
    "requests",
    [
      plan("public", "Public zone budget", { monthly: 0.5, request: 0.4 }),
      plan("private", "Private zone budget", { monthly: 0.5, request: 0.4 }),
    ],
    azure("dns"),
  ),
  clouddns: service(
    "Google Cloud DNS",
    "Google Cloud",
    "DNS & discovery",
    "gcp",
    "requests",
    [
      plan("zone", "Managed zone budget", { monthly: 0.2, request: 0.4 }),
      plan("custom", "Custom budget", { monthly: 1, request: 0.4 }),
    ],
    gcp("dns"),
  ),
  consul: engine(
    "Consul",
    "consul",
    "DNS & discovery",
    "https://www.consul.io/",
  ),
  zookeeper: engine(
    "ZooKeeper",
    "zookeeper",
    "DNS & discovery",
    "https://zookeeper.apache.org/",
  ),
  nginx: engine(
    "NGINX reverse proxy",
    "nginx",
    "Networking",
    "https://nginx.org/",
  ),
  haproxy: engine(
    "HAProxy",
    "haproxy",
    "Networking",
    "https://www.haproxy.org/",
  ),
  elb: service(
    "Elastic Load Balancing",
    "AWS",
    "Networking",
    "elb",
    "network",
    [
      plan("alb", "Application LB budget", {
        hourly: 0.0225,
        processing: 0.008,
      }),
      plan("nlb", "Network LB budget", { hourly: 0.0225, processing: 0.006 }),
    ],
    aws("elasticloadbalancing"),
  ),
  azurelb: service(
    "Azure Load Balancer",
    "Azure",
    "Networking",
    "azure-lb",
    "network",
    gatewayPlans(0.025, 0.005),
    azure("load-balancer"),
  ),
  gcplb: service(
    "Google Cloud Load Balancing",
    "Google Cloud",
    "Networking",
    "gcp",
    "network",
    gatewayPlans(0.025, 0.008),
    gcp("vpc/network"),
  ),
  frontdoor: service(
    "Azure Front Door",
    "Azure",
    "Networking",
    "azure-frontdoor",
    "object",
    [
      plan("standard", "Standard budget", {
        monthly: 35,
        egress: 0.083,
        request: 0.9,
      }),
      plan("premium", "Premium budget", {
        monthly: 330,
        egress: 0.083,
        request: 0.9,
      }),
    ],
    azure("frontdoor"),
  ),
  cloudcdn: service(
    "Google Cloud CDN",
    "Google Cloud",
    "Networking",
    "gcp",
    "object",
    [
      plan("cdn", "Pay as you go budget", {
        egress: 0.08,
        request: 0.75,
        processing: 0.01,
      }),
      plan("custom", "Custom budget", {
        egress: 0.06,
        request: 0.75,
        processing: 0.01,
      }),
    ],
    gcp("cdn"),
  ),
  vpc: service(
    "Amazon VPC",
    "AWS",
    "Private network",
    "vpc",
    "vpc",
    [
      plan(
        "network",
        "VPC · no base charge",
        {},
        true,
        "VPC itself has no hourly charge. NAT, endpoints, VPN and data transfer are separate resources.",
      ),
    ],
    aws("vpc"),
  ),
  vnet: service(
    "Azure Virtual Network",
    "Azure",
    "Private network",
    "azure-vnet",
    "vpc",
    [
      plan(
        "network",
        "VNet · no base charge",
        {},
        true,
        "VNet itself has no base charge. Peering, gateways and data transfer can be billed.",
      ),
    ],
    azure("virtual-network"),
  ),
  gcpvpc: service(
    "Google VPC",
    "Google Cloud",
    "Private network",
    "gcp",
    "vpc",
    [
      plan(
        "network",
        "VPC · no base charge",
        {},
        true,
        "NAT, VPN, inter-zone and inter-region traffic are billed separately.",
      ),
    ],
    gcp("vpc/network"),
  ),
  nat: service(
    "AWS NAT Gateway",
    "AWS",
    "Private network",
    "vpc",
    "network",
    [
      plan(
        "standard",
        "US East NAT Gateway",
        { hourly: 0.045, processing: 0.045 },
        true,
        "Reference US East hourly and per-GB processing. Egress and cross-zone transfer are additional.",
      ),
    ],
    aws("vpc"),
  ),
  azurenat: service(
    "Azure NAT Gateway",
    "Azure",
    "Private network",
    "azure-vnet",
    "network",
    gatewayPlans(0.045, 0.045),
    azure("azure-nat-gateway"),
  ),
  gcpnat: service(
    "Google Cloud NAT",
    "Google Cloud",
    "Private network",
    "gcp",
    "network",
    gatewayPlans(0.044, 0.045),
    gcp("nat"),
  ),
  vpn: service(
    "AWS Site-to-Site VPN",
    "AWS",
    "Private network",
    "vpc",
    "network",
    gatewayPlans(0.05, 0),
    aws("vpn"),
  ),
  azurevpn: service(
    "Azure VPN Gateway",
    "Azure",
    "Private network",
    "azure-vnet",
    "network",
    gatewayPlans(0.19, 0),
    azure("vpn-gateway"),
  ),
  gcpvpn: service(
    "Google Cloud VPN",
    "Google Cloud",
    "Private network",
    "gcp",
    "network",
    gatewayPlans(0.05, 0),
    gcp("network-connectivity/vpn"),
  ),
  endpoint: service(
    "AWS PrivateLink endpoint",
    "AWS",
    "Private network",
    "vpc",
    "network",
    gatewayPlans(0.01, 0.01),
    aws("privatelink"),
  ),
  azureendpoint: service(
    "Azure Private Endpoint",
    "Azure",
    "Private network",
    "azure-vnet",
    "network",
    gatewayPlans(0.01, 0.01),
    azure("private-link"),
  ),
  gcpendpoint: service(
    "Google Private Service Connect",
    "Google Cloud",
    "Private network",
    "gcp",
    "network",
    gatewayPlans(0.01, 0.01),
    gcp("vpc/network"),
  ),
} satisfies Record<string, Definition>;
export type ServiceId = keyof typeof catalog;
export type Kind = ServiceId | "users";
for (const e of aiAdditions.entries) {
  const target = (catalog as Record<string, Definition>)[e.service];
  if (
    !target ||
    target.billing !== "llm" ||
    !/^https:\/\//.test(e.source) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(e.checkedAt) ||
    target.plans.some((p) => p.id === e.id)
  )
    throw Error("Invalid additional AI model.");
  for (const rates of [e.rates, e.longContext?.rates])
    if (
      rates &&
      Object.entries(rates).some(
        ([key, v]) =>
          !Object.hasOwn(rateLabels, key) ||
          typeof v !== "number" ||
          !Number.isFinite(v) ||
          v < 0,
      )
    )
      throw Error("Invalid additional AI price.");
  target.plans.push({
    id: e.id,
    name: e.name,
    rates: e.rates,
    published: true,
    note: e.note,
    llm: {
      checkedAt: e.checkedAt,
      source: e.source,
      creator: e.creator,
      vision: e.vision,
      ...(e.contextTokens ? { contextTokens: e.contextTokens } : {}),
      ...(e.longContext ? { longContext: e.longContext } : {}),
      ...(e.imagePresets ? { imagePresets: e.imagePresets } : {}),
    },
  });
}
for (const kind of ["openai", "anthropic", "gemini"] as const)
  for (const p of catalog[kind].plans) if (p.llm) p.llm.vision = true;
for (const amount of [100, 200, 500])
  catalog.chatgpt.plans.push(
    plan(
      `pro-${amount}`,
      `Pro ${amount} · editable USD seat budget`,
      { monthly: amount },
      false,
      "Planning USD budget for the Pro tier, not a verified local checkout quote. Country/currency/tax and included allowances differ. See https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers. API credits are not assumed.",
    ),
  );
if (referenceSnapshot.currency !== "USD")
  throw Error("Provider price currency must be USD.");
for (const entry of referenceSnapshot.entries) {
  const service = (catalog as Record<string, Definition>)[entry.service];
  if (
    !service ||
    !/^[a-zA-Z0-9_-]+$/.test(entry.id) ||
    !entry.region ||
    !entry.name ||
    !entry.sku ||
    !/^https:\/\//.test(entry.source) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(entry.checkedAt) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(entry.effective) ||
    Object.entries(entry.rates).some(
      ([key, value]) =>
        !Object.hasOwn(rateLabels, key) ||
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0,
    )
  )
    throw Error("Provider price snapshot is invalid.");
  const resources = "resources" in entry ? entry.resources : undefined;
  if (
    resources &&
    (!Number.isInteger(resources.vcpu) ||
      resources.vcpu < 1 ||
      !Number.isFinite(resources.ramGB) ||
      resources.ramGB <= 0 ||
      ("diskGB" in resources && (resources.diskGB ?? 0) < 0))
  )
    throw Error("Provider price capacity is invalid.");
  let selected = service.plans.find((p) => p.id === entry.id);
  if (!selected) {
    selected = {
      id: entry.id,
      name: entry.name,
      rates: entry.rates,
      note: entry.note,
      published: true,
      ...(resources ? { resources } : {}),
      ...("haIncluded" in entry ? { haIncluded: entry.haIncluded } : {}),
      ...("minimumDiskGB" in entry
        ? { minimumDiskGB: entry.minimumDiskGB }
        : {}),
    };
    service.plans.push(selected);
  }
  selected.references ??= Object.create(null) as NonNullable<
    Plan["references"]
  >;
  selected.references[entry.region] = {
    source: entry.source,
    checkedAt: entry.checkedAt,
    effective: entry.effective,
    sku: entry.sku,
    rates: entry.rates,
  };
}
for (const service of Object.values(catalog) as Definition[]) {
  const references = service.plans.filter(
    (p) =>
      p.references && p.id !== "standard-2027" &&
      Object.values(p.references).some((r) => r.effective <= r.checkedAt),
  );
  references.sort(
    (a, b) =>
      Number(a.haIncluded ?? false) - Number(b.haIncluded ?? false) ||
      Number(!a.id.startsWith("postgres")) -
        Number(!b.id.startsWith("postgres")) ||
      (a.rates.monthly ?? 0) +
        hoursPerMonth * (a.rates.hourly ?? 0) -
        ((b.rates.monthly ?? 0) + hoursPerMonth * (b.rates.hourly ?? 0)),
  );
  service.plans = [
    ...references,
    ...service.plans.filter((p) => !references.includes(p)),
  ];
}
export const serviceIds = Object.keys(catalog) as ServiceId[];
export const Service = Object.fromEntries([...serviceIds, "users"].map(id => [id, id])) as { readonly [K in Kind]: K };
export const services: Record<Kind, Definition> = {
  ...catalog,
  users: {
    name: "Your users",
    short: "Users",
    provider: "Custom host",
    category: "Traffic",
    color: "#6256db",
    tint: "#eeebff",
    icon: "",
    billing: "vpc",
    plans: [],
    source: "",
    management: "managed",
  },
};
export type ServiceProfile = {
  label: string;
  plan: string;
  provider: Provider;
  region: string;
  zone: string;
  network: string;
  standbyZone?: string;
  aiTask?: ValueOf<typeof Task>;
  viewerDelivery: boolean;
  rates: Partial<UnitRates>;
};
export function defaultProfile(kind: Kind): ServiceProfile {
  const s = services[kind];
  return {
    label: s.name,
    plan: s.plans[0]?.id ?? "",
    provider: s.provider,
    region: regions[s.provider][0],
    zone: s.billing === "llm" ? "provider-managed" : "a",
    network: s.billing === "llm" ? "" : "default",
    viewerDelivery: true,
    rates: {},
  };
}
export function profileOf(node: {
  data: { kind: Kind; profile?: ServiceProfile };
}): ServiceProfile {
  return node.data.profile ?? defaultProfile(node.data.kind);
}
export function planOf(kind: Kind, profile: ServiceProfile): Plan {
  return (
    services[kind].plans.find((p) => p.id === profile.plan) ??
    services[kind].plans[0]
  );
}

export function isBucket(kind: Kind) {
  const { category, billing } = services[kind];
  return category === "Storage" && ["s3","r2","object"].includes(billing);
}
