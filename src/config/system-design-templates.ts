import { defaultProfile, services } from "./catalog";
import type { ServiceId } from "./catalog";
import { defaultWorkload, makeNode, makeProject } from "../models/model";
import type { Project, StackNode } from "../models/model";
import { defaultRoute } from "../utils/pricing/network";

export const breakdownReviewDate = "2026-12-30";
export const breakdownIndex = "https://www.hellointerview.com/learn/system-design/in-a-hurry/problem-breakdowns";
const sourceRoot = "https://www.hellointerview.com/learn/system-design/problem-breakdowns/";
export const architectureVariants = [
  { id: "vps", name: "Single VPS", description: "One Contabo VPS runs the application and all its software. Lowest infrastructure budget here; you operate everything." },
  { id: "hybrid", name: "Hybrid", description: "Contabo runs the app, cache and workers; AWS operates PostgreSQL and Cloudflare R2 stores files when needed." },
  { id: "aws", name: "AWS managed", description: "ECS on Fargate, RDS, ElastiCache, SQS and S3 as needed. Provider-operated infrastructure; you still own the application." },
  { id: "azure", name: "Azure managed", description: "Container Apps, managed PostgreSQL, Managed Redis, Service Bus and Blob Storage as needed." },
  { id: "gcp", name: "Google Cloud managed", description: "Cloud Run, Cloud SQL, Memorystore, Pub/Sub and Cloud Storage as needed." },
] as const;
export type ArchitectureVariant = (typeof architectureVariants)[number]["id"];
export type BreakdownProblem = {
  id: string;
  name: string;
  difficulty: "Easy" | "Medium" | "Hard";
  summary: string;
  api: string;
  database: string;
  cache?: string;
  worker?: string;
  objects?: string;
  design: string;
  upgrade: string;
  heavy?: boolean;
};

// Original deployment starters; source articles remain on Hello Interview.
export const breakdownProblems: readonly BreakdownProblem[] = [
  {
    id: "bitly", name: "Bitly", difficulty: "Easy",
    summary: "Create short links, resolve redirects, and expire aliases.",
    api: "Link creation + redirect API", database: "URL mappings + unique aliases", cache: "Hot redirects + expiry TTLs",
    design: "Use a unique database constraint for aliases. Cache expiry must never outlive link expiry.",
    upgrade: "Separate redirect reads from writes when hot links saturate the host; shard mappings only after measuring the bottleneck.",
  },
  {
    id: "dropbox", name: "Dropbox", difficulty: "Easy",
    summary: "Upload, share, download and synchronize files across devices.",
    api: "File metadata + sync API", database: "File versions + sharing permissions", worker: "Sync change notifications", objects: "Versioned file chunks",
    design: "Use resumable chunks, version checks and an ordered change cursor. Authorize each download independently of the file URL.",
    upgrade: "Move files off the VPS before disk fills; separate change delivery and add tested backup restores.",
  },
  {
    id: "gopuff", name: "Local Delivery Service", difficulty: "Easy",
    summary: "Find nearby stock and place orders across local distribution centers.",
    api: "Nearby inventory + order API", database: "Stock + atomic reservations", cache: "Nearby stock read cache",
    design: "Reserve stock in database transactions with idempotent order IDs. Cached availability cannot authorize a purchase.",
    upgrade: "Partition inventory by distribution center as contention grows. Delivery routing and payment fees are outside this starter.",
  },
  {
    id: "ticketmaster", name: "Ticketmaster", difficulty: "Medium",
    summary: "Browse events, search listings and reserve tickets without double booking.",
    api: "Event search + booking API", database: "Events + seat reservations", cache: "Event pages + waiting-room state", worker: "Reservation expiry + booking outbox",
    design: "Use PostgreSQL text indexes for initial event search. Seat holds use database constraints and expiry; the queue is not the seat owner.",
    upgrade: "Add admission control for hot events and a dedicated search index when SQL search becomes a bottleneck. Payment processing is extra.",
  },
  {
    id: "fb-news-feed", name: "FB News Feed", difficulty: "Medium",
    summary: "Publish posts, follow people and page through a chronological feed.",
    api: "Posts + follows + feed API", database: "Posts + follower graph", cache: "Feed page cache", worker: "Feed fan-out workers",
    design: "Use stable feed cursors and idempotent fan-out. Read celebrity posts on demand instead of copying to every follower.",
    upgrade: "Separate feed materialization from post storage as fan-out grows; cap queue backlog and measure feed freshness.",
  },
  {
    id: "tinder", name: "Tinder", difficulty: "Medium",
    summary: "Discover nearby profiles, record swipes and notify mutual matches.",
    api: "Discovery + swipe API", database: "Profiles + geospatial index + swipes", cache: "Candidate profile cache", worker: "Match notification outbox",
    design: "Start with PostgreSQL/PostGIS for discovery. Serialize reciprocal swipe checks and deduplicate match creation.",
    upgrade: "Partition discovery geographically when queries slow. Verify PostGIS availability for the chosen managed database plan.",
  },
  {
    id: "leetcode", name: "LeetCode", difficulty: "Medium", heavy: true,
    summary: "Browse coding tasks, judge submissions and update competition standings.",
    api: "Problems + submissions API", database: "Problems + submissions + verdicts", cache: "Contest leaderboard", worker: "Isolated judging workers", objects: "Test cases + submission artifacts",
    design: "Run submissions with strict CPU, memory, time and network limits. A container alone is not a sufficient hostile-code boundary.",
    upgrade: "The single-VPS tier is trusted-code demo only. Public judging needs a separate hardened sandbox fleet; its isolation overhead is extra.",
  },
  {
    id: "whatsapp", name: "WhatsApp", difficulty: "Medium",
    summary: "Deliver group messages and media, retaining undelivered messages for offline devices.",
    api: "WebSocket chat + device sync", database: "Messages + delivery acknowledgements", cache: "Presence + connection directory", worker: "Message delivery + retry workers", objects: "Message attachments",
    design: "Persist before acknowledging, deduplicate client message IDs and track per-device delivery cursors. Use established end-to-end encryption libraries.",
    upgrade: "Separate socket gateways as connections grow and partition message history. Plan retention cleanup and reconnects within provider request limits.",
  },
  {
    id: "distributed-rate-limiter", name: "Rate Limiter", difficulty: "Medium",
    summary: "Enforce client request limits and return useful retry information.",
    api: "Gateway + rate-limit checks", database: "Versioned rate-limit rules", cache: "Atomic token buckets + TTLs",
    design: "Update token buckets atomically and explicitly choose fail-open or fail-closed behavior. Read rules locally rather than querying SQL per check.",
    upgrade: "Keep checks near the gateway; partition counters by client. Multi-region exact limits require a separate consistency decision.",
  },
  {
    id: "youtube", name: "YouTube", difficulty: "Medium", heavy: true,
    summary: "Accept resumable video uploads and deliver playable video renditions.",
    api: "Video metadata + upload API", database: "Video metadata + job status", worker: "FFmpeg rendition workers", objects: "Originals + streaming segments",
    design: "Generate adaptive streaming renditions asynchronously; publish a manifest only after required segments are ready.",
    upgrade: "A VPS is a small video demo. Encoding time, delivery bandwidth and storage dominate; size worker concurrency and CDN contracts separately.",
  },
  {
    id: "fb-live-comments", name: "FB Live Comments", difficulty: "Medium",
    summary: "Post comments, broadcast new comments and load earlier discussion.",
    api: "Comment API + live connections", database: "Comment history + stream cursors", cache: "Live channel pub-sub", worker: "Comment fan-out workers",
    design: "Persist history before fan-out, order within each video and let reconnecting viewers resume from a cursor.",
    upgrade: "Shard channels and add backpressure for celebrity streams. Video delivery itself belongs to another system and is excluded.",
  },
  {
    id: "top-k", name: "YouTube Top K", difficulty: "Hard",
    summary: "Rank viewed videos over hour, day, month and all-time windows.",
    api: "View ingestion + ranking API", database: "View log + exact window counts", cache: "Materialized top-K results", worker: "Window aggregation workers",
    design: "Deduplicate view events, maintain exact counts per tumbling window and merge partition winners without approximate sketches.",
    upgrade: "Split ingestion from ranking and partition counters for hot videos. Stream retention and replay capacity need explicit sizing.",
  },
  {
    id: "uber", name: "Uber", difficulty: "Hard",
    summary: "Locate nearby drivers, estimate trips and match ride requests.",
    api: "Ride API + driver location updates", database: "Trips + driver assignment state", cache: "Nearby driver geospatial index", worker: "Dispatch + offer timeout workers",
    design: "Use compare-and-set assignments to prevent double dispatch. Expire stale driver locations and handle rejected offers.",
    upgrade: "Partition dispatch geographically. Maps, routing, SMS, payment and location licensing are external costs, not included here.",
  },
  {
    id: "web-crawler", name: "Web Crawler", difficulty: "Hard", heavy: true,
    summary: "Visit seed URLs, discover links and retain extracted page text.",
    api: "Seed submission + crawl control", database: "URL frontier + visit deduplication", cache: "Per-host politeness timers", worker: "Fetch + text extraction workers", objects: "Extracted text + crawl artifacts",
    design: "Respect robots.txt and host backoff. Block private-network destinations, validate redirects and bound response size and crawl depth.",
    upgrade: "Partition the frontier by host and scale fetch workers separately. A single VPS cannot crawl the web at interview scale.",
  },
  {
    id: "ad-click-aggregator", name: "Ad Click Aggregator", difficulty: "Hard",
    summary: "Record clicks, redirect visitors and query minute-level advertising totals.",
    api: "Click capture + redirect + metrics API", database: "Click log + minute aggregates", cache: "Recent advertiser dashboards", worker: "Click deduplication + window aggregation", objects: "Replayable click archives",
    design: "Durably record a click before redirecting; use idempotent aggregation and a late-event policy for corrected counts.",
    upgrade: "Move from SQL aggregates to a partitioned stream and analytical store when retention or query volume outgrows the starter.",
  },
  {
    id: "fb-post-search", name: "FB Post Search", difficulty: "Hard", heavy: true,
    summary: "Create and like posts, then search keywords by recency or popularity.",
    api: "Post + like + keyword search API", database: "Posts + custom inverted-index tables", cache: "Hot keyword result cache", worker: "Custom postings-index workers",
    design: "Build token-to-post postings and recency/like ordering yourself. These starters deliberately avoid prebuilt full-text search engines, matching the problem constraint.",
    upgrade: "Partition postings by term, isolate hot terms and reconcile like-count updates. Shard count and index replication are not inferred from monthly users.",
  },
];

export function breakdownSource(problem: BreakdownProblem) {
  return sourceRoot + problem.id;
}

const cloudServices = {
  aws: { app: "fargate", database: "rds", cache: "elasticache", queue: "sqs", objects: "s3" },
  azure: { app: "containerapps", database: "azurepg", cache: "azurecache", queue: "servicebus", objects: "azureblob" },
  gcp: { app: "cloudruninstance", database: "cloudsql", cache: "memorystore", queue: "pubsub", objects: "gcs" },
} as const;

export function makeBreakdownProject(problemId: string, variant: ArchitectureVariant, users = 1000): Project {
  const problem = breakdownProblems.find((p) => p.id === problemId);
  const tier = architectureVariants.find((v) => v.id === variant);
  if (!problem || !tier) throw Error("Unknown problem or architecture tier.");
  const project = makeProject("blank");
  project.name = `${problem.name} · ${tier.name}`;
  // shortcut: these shared MVP inputs are not capacity predictions; size from measured load before deployment.
  project.workload = {
    ...defaultWorkload, users, requests: 100, downloads: problem.objects ? 5 : 0,
    fileMB: problem.id === "youtube" ? 50 : 2, storageGB: problem.objects ? 100 : 0,
    uploads: problem.objects ? 1000 : 0, freeTier: false,
  };
  const cloud = variant === "vps" || variant === "hybrid" ? null : cloudServices[variant];
  const add = (kind: ServiceId, id: string, label: string, x: number, y: number, sharedVPS = false): StackNode => {
    const node = makeNode(kind, { x, y }, id);
    node.data.profile = { ...defaultProfile(kind), label, zone: "provider-managed", network: "", viewerDelivery: false };
    if (kind === "contabovps" || sharedVPS) {
      Object.assign(node.data.profile, { provider: "Contabo", region: "EU", zone: "single-host", network: "single-vps" });
    }
    if (sharedVPS) {
      // shortcut: co-located engines use zero overrides; clear them and allocate a host when moving off this VPS.
      node.data.profile.label = `${label} · shared VPS`;
      node.data.profile.rates = { monthly: 0, hourly: 0, storage: 0, egress: 0, ingress: 0 };
    }
    project.nodes.push(node);
    return node;
  };
  const link = (source: string, target: string, forwardGB = 0, returnGB = 0) => {
    project.edges.push({ id: `${source}-${target}`, source, target, type: "smoothstep",
      data: { route: { ...defaultRoute, forwardGB, returnGB, mode: cloud ? "auto" : "public" } } });
  };
  const app = add(cloud?.app ?? "contabovps", "api", problem.api, 580, 120);
  if (cloud) app.data.config.nodeCount = 2;
  else if (problem.heavy || (variant === "vps" && problem.objects)) {
    const plan = services.contabovps.plans.find((p) => p.id === (problem.heavy ? "official-8" : "official-6"))!;
    app.data.profile!.plan = plan.id;
    Object.assign(app.data.config, plan.resources);
  }
  const proxy = cloud
    ? variant === "aws" ? add("elb", "ingress", "HTTPS ingress + socket routing", 280, 120) : null
    : add("nginx", "ingress", "HTTPS reverse proxy", 280, 120, true);
  // API payload assumptions are separate from object downloads and remain editable in Connections.
  const viewerGB = project.workload.users * project.workload.downloads * project.workload.fileMB / 1024;
  link("users", proxy?.id ?? "api", 0.1, cloud || variant === "hybrid" ? 0.4 : 0.4 + viewerGB);
  if (proxy) link("ingress", "api", 0.1, cloud ? 0.4 : 0);
  const db = add(cloud?.database ?? (variant === "hybrid" ? "rds" : "postgres"), "database", problem.database, 920, 120, variant === "vps");
  db.data.config.diskGB = 20;
  if (variant === "hybrid") {
    const plan = services.rds.plans.find((p) => p.id === "postgres-t4g-micro")!;
    Object.assign(db.data.profile!, { region: "eu-west-1", plan: plan.id });
    Object.assign(db.data.config, plan.resources);
  }
  if (cloud) {
    const ha = services[db.data.kind].plans.find((p) => p.haIncluded && (db.data.kind === "azurepg" || p.id.startsWith("postgres")));
    if (ha) {
      db.data.profile!.plan = ha.id;
      db.data.config.diskGB = Math.max(20, ha.minimumDiskGB ?? 0);
      Object.assign(db.data.config, ha.resources);
    }
  }
  link("api", "database", variant === "vps" ? 0 : 0.5, variant === "vps" ? 0 : 1);
  if (problem.cache) {
    add(cloud?.cache ?? "redis", "cache", problem.cache, 920, 340, !cloud);
    link("api", "cache");
  }
  if (problem.worker) {
    const queue = add(cloud?.queue ?? "rabbitmq", "queue", "Durable work queue + retries", 920, 560, !cloud);
    if (variant === "azure") queue.data.profile!.plan = "standard";
    add(cloud?.app ?? "appserver", "worker", problem.worker, 1260, 560, !cloud);
    link("api", "queue", cloud ? 0.1 : 0);
    link("queue", "worker", cloud ? 0.1 : 0);
    link("worker", "database");
    if (problem.cache) link("worker", "cache");
  }
  if (problem.objects && variant !== "vps") {
    const bucket = add(cloud?.objects ?? "r2", "objects", problem.objects, 920, 780);
    bucket.data.profile!.viewerDelivery = true;
    link("api", "objects");
    link("users", "objects");
    if (problem.worker) link("worker", "objects");
    if (variant === "aws") {
      add("cloudfront", "cdn", "Cached file delivery", 580, 780);
      link("users", "cdn");
      link("cdn", "objects");
      project.edges = project.edges.filter((e) => e.id !== "users-objects");
    }
  }
  if (variant === "aws") {
    const ipv4 = add("ipv4", "ipv4", "Public task IPv4 budget", 580, 1000);
    ipv4.data.config.nodeCount = 2 + (problem.worker ? 1 : 0);
    link("api", "ipv4");
  }
  for (const edge of project.edges) {
    const a = project.nodes.find((n) => n.id === edge.source)!;
    const b = project.nodes.find((n) => n.id === edge.target)!;
    if (a.data.profile?.network === "single-vps" && b.data.profile?.network === "single-vps")
      edge.data!.route = { ...defaultRoute, mode: "private" };
  }
  return project;
}

export function breakdownComparisons() {
  return breakdownProblems.flatMap((problem) => architectureVariants.map((variant) => ({
    id: `breakdown:${problem.id}:${variant.id}`,
    project: makeBreakdownProject(problem.id, variant.id),
    description: `${variant.name} · ${problem.summary}`,
  })));
}
