import { defaultProfile, planOf, profileOf, services } from "./catalog";
import type { ServiceId } from "./catalog";
import { addDatabaseReplicas, databaseEngine } from "./database";
import { makeNode, parseProject, estimate } from "./model";
import type { Project, Rates, StackNode } from "./model";
import { nodeLabel } from "./billing";
import { routeOf } from "./network";

export type ReplacementHosting = "all" | "managed" | "self-hosted";
export type StackAlternative = {
  id: string;
  project: Project;
  description: string;
  sourceId?: string;
  targetKind?: ServiceId;
  incomplete?: boolean;
  total?: number;
};
const groups: readonly (readonly ServiceId[])[] = [
  ["s3", "r2", "azureblob", "gcs", "hetznerobject", "contaboobject"],
  ["sqs", "cfqueues", "servicebus", "pubsub", "rabbitmq"],
  ["redis", "elasticache", "azurecache", "memorystore"],
  ["ec2", "azurevm", "gce", "hetznercloud", "hetznerarm", "contabovps", "contaboperformance", "contabovds"],
  ["appserver", "fargate", "containerapps", "cloudruninstance"],
  ["lambda", "functions", "workers", "cloudrun"],
  ["eks", "aks", "gke"],
  ["elasticsearch", "opensearch", "azuresearch", "solr"],
  ["route53", "azuredns", "clouddns", "cfdns"],
];
export function needsPubSubUsage(project: Project) {
  return project.workload.users * project.workload.requests > 0 && project.nodes.some((n) => n.data.kind === "pubsub" &&
    !project.edges.some((e) => (e.source === n.id || e.target === n.id) && routeOf(e).forwardGB + routeOf(e).returnGB > 0));
}
export function replacementKinds(node: StackNode): readonly ServiceId[] {
  if (node.data.kind === "users" || (node.data.database && node.data.database.role !== "writer")) return [];
  const engine = databaseEngine(node);
  if (engine === "postgres") return ["postgres", "rds", "azurepg", "cloudsql"];
  if (engine === "mysql") return ["mysql", "rds", "azuremysql", "cloudsql"];
  // Ordering, replay and task-execution semantics are not interchangeable with a basic queue.
  if (node.data.kind === "sqs" && profileOf(node).plan === "fifo") return [];
  return groups.find((group) => group.includes(node.data.kind as ServiceId)) ?? [];
}

function replaceService(current: Project, source: StackNode, targetKind: ServiceId): StackAlternative | undefined {
  const engine = databaseEngine(source);
  const family = current.nodes.filter((n) => n.id === source.id || (engine && n.data.database?.primaryId === source.id));
  const sourceHA = !!planOf(source.data.kind, profileOf(source)).haIncluded || family.some((n) => n.data.database?.role === "standby");
  const managed = services[targetKind].management !== "self-hosted";
  const dropped = new Set<string>();
  const notes = [`Replace ${nodeLabel(source)} with ${services[targetKind].name}; keep the rest of your stack.`];
  const project = structuredClone(current);
  for (const member of family) {
    if (managed && member.data.database?.role === "standby") { dropped.add(member.id); continue; }
    const wantsHA = !!engine && managed && sourceHA && member.id === source.id;
    const plans = services[targetKind].plans.filter((p) => {
      if (engine && ["rds", "cloudsql"].includes(targetKind) && !p.id.startsWith(engine)) return false;
      if (engine && managed && !!p.haIncluded !== wantsHA) return false;
      return !p.legacy || !services[targetKind].movable;
    });
    const plan = plans.find((p) => p.resources && p.resources.vcpu >= member.data.config.vcpu && p.resources.ramGB >= member.data.config.ramGB) ?? plans[0];
    if (!plan) return;
    const replacement = makeNode(targetKind, member.position, member.id);
    replacement.data.config = {
      ...replacement.data.config, ...member.data.config,
      vcpu: Math.max(member.data.config.vcpu, plan.resources?.vcpu ?? 1),
      ramGB: Math.max(member.data.config.ramGB, plan.resources?.ramGB ?? 0.5),
      diskGB: Math.max(member.data.config.diskGB, plan.minimumDiskGB ?? 0, plan.resources?.diskGB ?? 0),
    };
    const old = profileOf(member), base = defaultProfile(targetKind);
    replacement.data.profile = {
      ...base, plan: plan.id, label: `${nodeLabel(member)} → ${services[targetKind].name}`.slice(0, 100),
      viewerDelivery: old.viewerDelivery, zone: "provider-managed", network: "",
      ...(old.provider === base.provider ? { region: old.region, zone: old.zone, network: old.network } : {}),
    };
    if (member.data.database) replacement.data.database = { ...member.data.database };
    project.nodes = project.nodes.map((n) => n.id === member.id ? replacement : n);
  }
  if (dropped.size) notes.push("The separately drawn standby is now included in the managed HA plan.");
  project.nodes = project.nodes.filter((n) => !dropped.has(n.id));
  project.edges = project.edges.filter((e) => !dropped.has(e.source) && !dropped.has(e.target));
  if (engine && sourceHA && !managed && !family.some((n) => n.data.database?.role === "standby")) {
    const expanded = addDatabaseReplicas(project, source.id, "standby", 1, [`alt-standby:${source.id}`.slice(0, 100)]);
    project.nodes = expanded.nodes;
    project.edges = expanded.edges;
    notes.push("Adds a separately billed failover standby to retain the HA capacity budget.");
  }
  if (source.data.kind === "s3" && targetKind !== "s3") {
    const cdns = project.nodes.filter((n) => n.data.kind === "cloudfront" && project.edges.some((e) => e.source === n.id && e.target === source.id));
    for (const cdn of cdns) {
      if (!profileOf(source).viewerDelivery || project.edges.some((e) => e.source === cdn.id && e.target !== source.id)) return;
      const incoming = project.edges.filter((e) => e.target === cdn.id);
      project.edges = project.edges.filter((e) => e.source !== cdn.id && e.target !== cdn.id);
      for (const edge of incoming)
        if (edge.source !== source.id && !project.edges.some((e) => e.source === edge.source && e.target === source.id))
          project.edges.push({ ...edge, id: `${edge.source}-${source.id}`, target: source.id });
      project.nodes = project.nodes.filter((n) => n.id !== cdn.id);
      dropped.add(cdn.id);
      notes.push("Replaces this bucket's dedicated CloudFront delivery path with direct object delivery; CDN caching is no longer included.");
    }
  }
  // Prices belonging to the old provider are not transferable to a new route.
  const changed = new Set(family.map((n) => n.id));
  project.edges = project.edges.map((e) => {
    if (!changed.has(e.source) && !changed.has(e.target) && !dropped.has(routeOf(e).via)) return e;
    const { egressRate: _a, ingressRate: _b, returnEgressRate: _c, returnIngressRate: _d, ...route } = routeOf(e);
    if (dropped.has(route.via)) route.via = "";
    return { ...e, data: { route: { ...route, mode: "auto" } } };
  });
  const incomplete = needsPubSubUsage(current) || needsPubSubUsage(project);
  if (incomplete) notes.push("Pub/Sub publish/delivery bytes are missing from the current or proposed stack. Complete Connections before judging total savings.");
  if (["sqs", "cfqueues", "servicebus", "pubsub", "rabbitmq"].includes(source.data.kind))
    notes.push("Queue APIs, ordering, batching, retention and payload units differ. Shared API requests are operations; include writes, reads, acknowledgements and retries.");
  if (services[targetKind].management === "self-hosted") notes.push("Dedicated self-hosting budget; it does not reuse spare capacity on an existing VPS. You operate backups, updates and recovery.");
  notes.push("Review migration compatibility, target sizing, regions and network access; equal workload does not prove equal performance.");
  project.name = `${nodeLabel(source)} → ${services[targetKind].name}`.slice(0, 100);
  return { id: `equivalent:${source.id}:${targetKind}`, project: parseProject(project), description: notes.join(" "), sourceId: source.id, targetKind, incomplete };
}

export function stackAlternatives(current: Project, rates?: Rates, sourceId = "all", hosting: ReplacementHosting = "all") {
  const candidates: StackAlternative[] = [];
  for (const source of current.nodes) {
    if (sourceId !== "all" && source.id !== sourceId) continue;
    for (const kind of replacementKinds(source)) {
      if (kind === source.data.kind) continue;
      const selfHosted = services[kind].management === "self-hosted";
      if ((hosting === "managed" && selfHosted) || (hosting === "self-hosted" && !selfHosted)) continue;
      try {
        const candidate = replaceService(current, source, kind);
        if (candidate) candidates.push({ ...candidate, total: rates ? estimate(candidate.project, rates).total : undefined });
      } catch {
        // Unsupported replica limits or HA combinations are omitted, not advertised as safe migrations.
      }
    }
  }
  return candidates.sort((a, b) => Number(a.incomplete ?? false) - Number(b.incomplete ?? false) || (a.total ?? 0) - (b.total ?? 0));
}
