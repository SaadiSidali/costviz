import { ProjectLimits } from "../../config/values";
import { defaultProfile, planOf, profileOf, services } from "../../config/catalog";
import type { ServiceId } from "../../config/catalog";
import { addDatabaseReplicas, databaseEngine } from "../database";
import { makeNode, parseProject, estimate } from "../../models/model";
import type { Project, Rates, StackNode } from "../../models/model";
import { hostSizing, nodeLabel } from "./billing";
import { routeOf } from "./network";

export type ReplacementHosting = "all" | "managed" | "self-hosted";
export type StackAlternative = {
  id: string;
  project: Project;
  description: string;
  sourceId?: string;
  targetKind?: ServiceId;
  targetHost?: ServiceId;
  label?: string;
  incomplete?: boolean;
  total?: number;
};
const groups: readonly (readonly ServiceId[])[] = [
  ["s3", "r2", "azureblob", "gcs", "hetznerobject", "contaboobject"],
  ["sqs", "cfqueues", "servicebus", "pubsub", "rabbitmq"],
  ["redis", "elasticache", "azurecache", "memorystore"],
  ["ec2", "azurevm", "gce", "hetznercloud", "hetznerarm", "contabovps", "contaboperformance", "contabovds"],
  ["appserver", "fargate", "containerapps", "cloudruninstance"],
  ["lambda", "functions", "workers", "cloudrun", "appserver"],
  ["eks", "aks", "gke"],
  ["elasticsearch", "opensearch", "azuresearch", "solr"],
  ["route53", "azuredns", "clouddns", "cfdns"],
  ["elb", "azurelb", "gcplb", "hetznerlb", "nginx", "haproxy"],
];
const hosts: readonly ServiceId[] = ["contabovps", "hetznercloud", "ec2", "azurevm", "gce"];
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

function replaceService(current: Project, source: StackNode, targetKind: ServiceId, targetHost?: ServiceId): (StackAlternative & { notes: string[] }) | undefined {
  const engine = databaseEngine(source);
  const family = current.nodes.filter((n) => n.id === source.id || (engine && n.data.database?.primaryId === source.id));
  const sourceHA = !!planOf(source.data.kind, profileOf(source)).haIncluded || family.some((n) => n.data.database?.role === "standby");
  const managed = services[targetKind].management !== "self-hosted";
  const dropped = new Set<string>();
  const label = `${services[targetKind].name}${targetHost ? ` on ${services[targetHost].name}` : ""}`;
  const notes = [`Replace ${nodeLabel(source)} with ${label}; keep the rest of your stack.`];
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
      ...base, plan: plan.id, label: nodeLabel(member),
      viewerDelivery: old.viewerDelivery, zone: "provider-managed", network: "",
      ...(old.provider === base.provider ? { region: old.region, zone: old.zone, network: old.network } : {}),
    };
    if (targetHost) {
      if (!services[targetKind].movable || !hosts.includes(targetHost)) return;
      const hostPlan = services[targetHost].plans.find((p) => p.resources && p.resources.vcpu >= member.data.config.vcpu && p.resources.ramGB >= member.data.config.ramGB) ?? services[targetHost].plans[0];
      const host = makeNode(targetHost, member.position);
      host.data.config = { ...replacement.data.config, diskGB: Math.max(replacement.data.config.diskGB, hostPlan.resources?.diskGB ?? 0) };
      host.data.profile = { ...defaultProfile(targetHost), plan: hostPlan.id };
      replacement.data.config = { ...host.data.config };
      replacement.data.profile = {
        ...replacement.data.profile, provider: profileOf(host).provider, region: profileOf(host).region,
        zone: "provider-managed", network: "", rates: { ...hostPlan.rates },
      };
      // The engine and VM use different sizing baselines; retain the VM's full dedicated budget.
      const scale = hostSizing(host).multiplier / hostSizing(replacement).multiplier;
      replacement.data.profile.rates.hourly = (hostPlan.rates.hourly ?? 0) * scale;
      replacement.data.profile.rates.monthly = (hostPlan.rates.monthly ?? 0) * scale;
    }
    if (member.data.group) replacement.data.group = member.data.group;
    if (member.data.containers?.length) {
      if (services[targetKind].billing !== "host") return;
      replacement.data.containers = member.data.containers;
    }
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
    if (!changed.has(e.source) && !changed.has(e.target) && !changed.has(routeOf(e).via) && !dropped.has(routeOf(e).via)) return e;
    const { egressRate: _a, ingressRate: _b, returnEgressRate: _c, returnIngressRate: _d, ...route } = routeOf(e);
    if (dropped.has(route.via) || (changed.has(route.via) && !project.nodes.some((n) => n.id === route.via && services[n.data.kind].billing === "network"))) {
      route.via = "";
      notes.push("A former gateway processing reference was cleared because its replacement uses a different routing model. Review the affected connection's gateway.");
    }
    return { ...e, data: { route: { ...route, mode: "auto" } } };
  });
  const missing = comparisonUsageIssues(current, project);
  const incomplete = missing.length > 0;
  if (["sqs", "cfqueues", "servicebus", "pubsub", "rabbitmq"].includes(source.data.kind))
    notes.push("Queue APIs, ordering, batching, retention and payload units differ. Shared API requests are operations; include writes, reads, acknowledgements and retries.");
  if (services[targetKind].management === "self-hosted") notes.push("Dedicated self-hosting budget; it does not reuse spare capacity on an existing VPS. You operate backups, updates and recovery.");
  if (["elb", "azurelb", "gcplb", "hetznerlb", "nginx", "haproxy"].includes(source.data.kind)) notes.push("Review L4/L7 routing, TLS termination, health checks and availability; these load-balancing choices do not have identical features.");
  if (["lambda", "functions", "workers", "cloudrun"].includes(source.data.kind) && targetKind === "appserver") notes.push("Self-hosting requires porting function triggers and runtime behavior to an always-on application; it is not a drop-in runtime.");
  notes.push("Review migration compatibility, target sizing, regions and network access; equal workload does not prove equal performance.");
  project.name = `${nodeLabel(source)} → ${label}`.slice(0, ProjectLimits.nameLength);
  return { id: `equivalent:${source.id}:${targetKind}${targetHost ? `:${targetHost}` : ""}`, project: parseProject(project), description: notes.join(" "), notes, sourceId: source.id, targetKind, targetHost, label, incomplete };
}

export function comparisonUsageIssues(current: Project, proposed: Project): string[] {
  const issues: string[] = [];
  if (needsPubSubUsage(current) || needsPubSubUsage(proposed)) issues.push("Pub/Sub publish/delivery bytes are missing. Complete Connections before judging total savings.");
  const missing = proposed.edges.filter((edge) => {
    const route = routeOf(edge);
    if (route.forwardGB + route.returnGB > 0) return false;
    const endpoints = [edge.source, route.via, edge.target].filter(Boolean).map((id) => proposed.nodes.find((n) => n.id === id)!);
    if (endpoints.some((n) => !n || n.data.kind === "users" || ["ipv4", "vpc", "vnet", "gcpvpc"].includes(n.data.kind))) return false;
    const moved = endpoints.some((n) => { const old = current.nodes.find((o) => o.id === n.id); return !old || old.data.kind !== n.data.kind || profileOf(old).provider !== profileOf(n).provider || profileOf(old).region !== profileOf(n).region; });
    return moved && new Set(endpoints.map((n) => profileOf(n).provider)).size > 1;
  });
  if (missing.length) issues.push(`${missing.length} changed cross-provider connection(s) have no transfer GB. Set both directions in Connections; zero traffic is not evidence of free transfer.`);
  return issues;
}

export function combineAlternatives(current: Project, selected: StackAlternative[]): StackAlternative {
  let project = parseProject(current);
  const descriptions = new Set<string>();
  const seen = new Set<string>();
  for (const choice of selected) {
    const source = project.nodes.find((n) => n.id === choice.sourceId);
    if (!source || !choice.targetKind) throw Error("A selected service no longer exists. Choose its replacement again.");
    if (seen.has(source.id) || (!replacementKinds(source).includes(choice.targetKind) && !(services[source.data.kind].movable && source.data.kind === choice.targetKind))) throw Error("Choose one supported replacement per service.");
    seen.add(source.id);
    const next = replaceService(project, source, choice.targetKind, choice.targetHost);
    if (!next) throw Error(`Cannot combine the replacement for ${nodeLabel(source)}. Keep that service or choose another replacement.`);
    project = next.project;
    next.notes.forEach((note) => descriptions.add(note));
  }
  project.name = `${current.name} · ${selected.length} swap${selected.length === 1 ? "" : "s"}`.slice(0, ProjectLimits.nameLength);
  return { id: "custom", project: parseProject(project), incomplete: comparisonUsageIssues(current, project).length > 0, description: selected.length ? [...descriptions].join(" ") : "All services kept. Choose any replacements below to build your alternative." };
}

export function stackAlternatives(current: Project, rates?: Rates, sourceId = "all", hosting: ReplacementHosting = "all") {
  const candidates: StackAlternative[] = [];
  for (const source of current.nodes) {
    if (sourceId !== "all" && source.id !== sourceId) continue;
    const kinds = new Set(replacementKinds(source));
    if (services[source.data.kind].movable && (!source.data.database || source.data.database.role === "writer")) kinds.add(source.data.kind as ServiceId);
    for (const kind of kinds) {
      const selfHosted = services[kind].management === "self-hosted";
      if ((hosting === "managed" && selfHosted) || (hosting === "self-hosted" && !selfHosted)) continue;
      for (const host of [undefined, ...(services[kind].movable ? hosts : [])]) {
        if (kind === source.data.kind && (!host || services[host].provider === profileOf(source).provider)) continue;
        try {
          const candidate = replaceService(current, source, kind, host);
          if (candidate) candidates.push({ ...candidate, total: rates ? estimate(candidate.project, rates).total : undefined });
        } catch {
          // Unsupported replica limits or HA combinations are omitted, not advertised as safe migrations.
        }
      }
    }
  }
  return candidates.sort((a, b) => Number(a.incomplete ?? false) - Number(b.incomplete ?? false) || (a.total ?? 0) - (b.total ?? 0));
}
