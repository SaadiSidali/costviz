import type { DatabaseRole, ValueOf } from "../config/values";
import type { Edge } from "@xyflow/react";
import { planOf, profileOf, services } from "../config/catalog";
import type { Project, StackNode } from "../models/model";
import { canonicalZone, zoneChoices } from "./locations";
import { defaultRoute } from "./pricing/network";

export type DatabaseTopology = {
  role: ValueOf<typeof DatabaseRole>;
  primaryId: string;
};
export function databaseEngine(
  node: Pick<StackNode, "data">,
): "postgres" | "mysql" | undefined {
  const kind = node.data.kind,
    plan = profileOf(node).plan;
  if (
    ["postgres", "azurepg"].includes(kind) ||
    (["rds", "cloudsql"].includes(kind) && plan.startsWith("postgres"))
  )
    return "postgres";
  if (
    ["mysql", "azuremysql"].includes(kind) ||
    (["rds", "cloudsql"].includes(kind) && plan.startsWith("mysql"))
  )
    return "mysql";
}
export function databaseRole(node: Pick<StackNode, "data">): string {
  if (node.data.config.nodeCount > 1)
    return `${node.data.config.nodeCount} aggregate DB instances`;
  return node.data.database?.role === "read-replica"
    ? "Read replica"
    : node.data.database?.role === "standby"
      ? "Failover standby · no reads"
      : "Writer / primary";
}
export function readReplicaLimit(node: StackNode): number {
  return node.data.kind === "azurepg"
    ? 5
    : node.data.kind === "azuremysql" || node.data.kind === "cloudsql"
      ? 10
      : node.data.kind === "rds"
        ? 15
        : 20;
}
export function requiredDatabaseDisk(
  node: StackNode,
  nodes: StackNode[],
): number {
  const minimum = planOf(node.data.kind, profileOf(node))?.minimumDiskGB ?? 0;
  const primary = nodes.find((n) => n.id === node.data.database?.primaryId);
  return primary
    ? Math.max(
        minimum,
        primary.data.config.diskGB,
        planOf(primary.data.kind, profileOf(primary)).minimumDiskGB ?? 0,
      )
    : minimum;
}
export function addDatabaseReplicas(
  project: Project,
  writerId: string,
  role: "read-replica" | "standby",
  count: number,
  ids: string[],
): Project {
  const writer = project.nodes.find((n) => n.id === writerId);
  if (
    !writer ||
    !databaseEngine(writer) ||
    (writer.data.database && writer.data.database.role !== "writer") ||
    writer.data.config.nodeCount !== 1
  )
    throw Error("Choose a single-instance PostgreSQL or MySQL writer first.");
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 20 ||
    ids.length !== count ||
    new Set(ids).size !== count ||
    ids.some(
      (id) =>
        !/^[a-zA-Z0-9:_-]{1,100}$/.test(id) ||
        project.nodes.some((n) => n.id === id),
    ) ||
    project.nodes.length + count > 256 ||
    project.edges.length + count > 2048
  )
    throw Error("Replica count or IDs exceed the project limits.");
  if (
    role === "standby" &&
    project.nodes.some(
      (n) =>
        n.data.database?.primaryId === writerId &&
        n.data.database.role === "standby",
    )
  )
    throw Error("This writer already has a standby.");
  const p = profileOf(writer),
    plan = planOf(writer.data.kind, p);
  if (
    role === "read-replica" &&
    project.nodes.filter(
      (n) =>
        n.data.database?.primaryId === writerId &&
        n.data.database.role === "read-replica",
    ).length +
      count >
      readReplicaLimit(writer)
  )
    throw Error(
      `This planner limits this service to ${readReplicaLimit(writer)} direct read replicas; verify provider quotas and SKU support.`,
    );
  if (
    role === "standby" &&
    (count !== 1 || services[writer.data.kind].management !== "self-hosted")
  )
    throw Error(
      "For managed databases, select a provider HA plan; its standby is already included in that bundle.",
    );
  const replicaPlan = plan.haIncluded
    ? services[writer.data.kind].plans.find(
        (x) => x.id === plan.id.replace(/-ha$/, ""),
      )
    : plan;
  if (!replicaPlan)
    throw Error(
      "Choose a single-instance plan before adding separate replicas.",
    );
  const zones = zoneChoices(p.provider, p.region).map((z) => z.value);
  const current = zones.indexOf(canonicalZone(p));
  const existing = project.nodes.filter(
    (n) => n.data.database?.primaryId === writerId,
  ).length;
  const replicas: StackNode[] = ids.map((id, index) => ({
    id,
    type: "service",
    deletable: true,
    position: {
      x: Math.min(99500, writer.position.x + 300),
      y: Math.min(99500, writer.position.y + (existing + index + 1) * 190),
    },
    data: {
      kind: writer.data.kind,
      config: { ...writer.data.config },
      profile: {
        ...p,
        plan: replicaPlan.id,
        rates: plan.haIncluded ? {} : { ...p.rates },
        zone: zones[
          (Math.max(0, current) + existing + index + 1) % zones.length
        ],
        label: `${p.label.slice(0, 65)} · ${role === "standby" ? "standby" : "reader"} ${existing + index + 1}`,
      },
      database: { role, primaryId: writerId },
    },
  }));
  const edges: Edge[] = replicas.map((n) => ({
    id: `${writerId}-${n.id}`,
    source: writerId,
    target: n.id,
    type: "smoothstep",
    data: { route: { ...defaultRoute, purpose: "replication" } },
  }));
  return {
    ...project,
    nodes: [
      ...project.nodes.map((n) =>
        n.id === writerId
          ? {
              ...n,
              data: {
                ...n.data,
                database: { role: "writer" as const, primaryId: "" },
              },
            }
          : n,
      ),
      ...replicas,
    ],
    edges: [...project.edges, ...edges],
  };
}

export function detachMissingPrimaries(nodes: StackNode[]): StackNode[] {
  const ids = new Set(nodes.map((n) => n.id));
  return nodes.map((n) =>
    n.data.database?.primaryId && !ids.has(n.data.database.primaryId)
      ? {
          ...n,
          data: { ...n.data, database: { role: "writer", primaryId: "" } },
        }
      : n,
  );
}
