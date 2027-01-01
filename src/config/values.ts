export type ValueOf<T> = T[keyof T];

export const Billing = {
  s3: "s3",
  r2: "r2",
  cdn: "cdn",
  lambda: "lambda",
  workers: "workers",
  host: "host",
  cluster: "cluster",
  object: "object",
  requests: "requests",
  cfqueues: "cfqueues",
  network: "network",
  serverless: "serverless",
  warehouse: "warehouse",
  llm: "llm",
  seats: "seats",
  vpc: "vpc",
} as const;
export type Billing = ValueOf<typeof Billing>;

export const ManagementMode = {
  managed: "managed",
  selfHosted: "self-hosted",
  hybrid: "hybrid",
  research: "research",
} as const;
export const DatabaseRole = {
  writer: "writer",
  replica: "read-replica",
  standby: "standby",
} as const;
export type ReplicaRole = Exclude<
  ValueOf<typeof DatabaseRole>,
  typeof DatabaseRole.writer
>;
export const Task = {
  chat: "chat",
  coding: "coding",
  document: "document",
  vision: "vision",
  image: "image",
} as const;
export const Period = { monthly: "monthly", yearly: "yearly" } as const;
export type Period = ValueOf<typeof Period>;
export const periodMonths: Record<Period, number> = { monthly: 1, yearly: 12 };
export const hoursPerMonth = 730;
export const View = { diagram: "2d", scene: "3d" } as const;
export type View = ValueOf<typeof View>;
export const Panel = {
  services: "services",
  usage: "usage",
  costs: "costs",
  comparison: "comparison",
  config: "config",
  connections: "connections",
  templates: "templates",
  pricing: "pricing",
  help: "help",
  view: "view",
} as const;
export type Panel = ValueOf<typeof Panel>;
export type Tool =
  | typeof Panel.services
  | typeof Panel.usage
  | typeof Panel.costs;
export type Dialog = Exclude<
  Panel,
  Tool | typeof Panel.config | typeof Panel.comparison
>;
export const GroupLevel = {
  provider: "provider",
  region: "region",
  network: "network",
  zone: "zone",
} as const;
export const Direction = { forward: "forward", return: "return" } as const;
export const Pattern = { both: "both", idle: "idle" } as const;
export const Charge = {
  paid: "paid",
  free: "free",
  unknown: "unknown",
} as const;
export const RoutePurpose = { replication: "replication" } as const;
export const ComparisonId = {
  savedPrefix: "saved:",
  current: "current",
  custom: "custom",
} as const;
export const Filter = { all: "all", allProviders: "All services" } as const;
export const StorageKey = {
  project: "costviz:project:v1",
  versionPrefix: "costviz:version:v1:",
  recovery: "costviz:recovery",
  comparisons: "costviz:comparisons:v1",
  comparisonRecovery: "costviz:comparisons:recovery",
  comparisonMode: "costviz:comparison-mode",
  aiDraft: "costviz:ai-task-comparison:v1",
  aiLibrary: "costviz:ai-task-library:v1",
  aiDraftRecovery: "costviz:ai-task-comparison:recovery",
  aiLibraryRecovery: "costviz:ai-task-library:recovery",
  view: "costviz:view-settings:v1",
  panel: (id: string, compact: boolean) =>
    `costviz:panel:${id}:${compact ? "compact" : "desktop"}:v1`,
} as const;
export const compactWidth = 900;
export const compactQuery = `(max-width: ${compactWidth - 1}px)`;
export const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
export const ProjectLimits = {
  nameLength: 80,
  aiNameLength: 100,
  nodes: 256,
  edges: 2048,
} as const;
export const RouteMode = {
  auto: "auto",
  private: "private",
  public: "public",
} as const;
export const ProviderName = {
  aws: "AWS",
  azure: "Azure",
  googleCloud: "Google Cloud",
  cloudflare: "Cloudflare",
  hetzner: "Hetzner",
  contabo: "Contabo",
  custom: "Custom host",
  openAI: "OpenAI",
  anthropic: "Anthropic",
  googleAI: "Google AI",
  deepSeek: "DeepSeek",
  mistral: "Mistral",
  xAI: "xAI",
  openRouter: "OpenRouter",
} as const;
export const globalRegion = "global";
export const comparisonMode = { tasks: "task", stacks: "stacks" } as const;

export const Key = {
  enter: "Enter",
  escape: "Escape",
  up: "ArrowUp",
  down: "ArrowDown",
  home: "Home",
  end: "End",
  tab: "Tab",
  space: " ",
  commands: "k",
} as const;
export const NodeChange = {
  position: "position",
  dimensions: "dimensions",
  add: "add",
  remove: "remove",
} as const;
export const Field = {
  stackReplicas: "stackReplicas",
  aiSearchPrice: "aiSearchPrice",
  aiOverheadPercent: "aiOverheadPercent",
  diskGB: "diskGB",
  cacheReadPercent: "cacheReadPercent",
  cacheWritePercent: "cacheWritePercent",
  size: "size",
  quality: "quality",
} as const;
export const serviceDragType = "application/costviz";
export const mousePointer = "mouse";

export const panelWidth = {
  services: 238,
  usage: 430,
  costs: 286,
  comparison: 960,
  config: 370,
  connections: 470,
} as const;
export const delayMs = {
  saveDraft: 400,
  savePanel: 200,
  notice: 6500,
  fit: 120,
  resize: 100,
  fitAnimation: 250,
  pricingRetry: 1000,
} as const;
