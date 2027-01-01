import { isBucket } from "../../config/catalog";
import { RouteMode, type RoutePurpose, type ValueOf } from "../../config/values";
import { profileOf, services } from "../../config/catalog";
import { unitRates } from "./billing";
import type { Edge } from "@xyflow/react";
import type { Project, Rates, StackNode } from "../../models/model";
import { canonicalZone } from "../locations";

export type RouteConfig = {
  mode: ValueOf<typeof RouteMode>;
  forwardGB: number;
  returnGB: number;
  via: string;
  purpose?: typeof RoutePurpose.replication;
  egressRate?: number;
  ingressRate?: number;
  returnEgressRate?: number;
  returnIngressRate?: number;
};
export const defaultRoute: RouteConfig = {
  mode: RouteMode.auto,
  forwardGB: 0,
  returnGB: 0,
  via: "",
};
export type RouteEstimate = {
  id: string;
  source: string;
  target: string;
  classification: string;
  forwardGB: number;
  returnGB: number;
  egress: number;
  ingress: number;
  processing: number;
  forwardEgress: number;
  forwardIngress: number;
  returnEgress: number;
  returnIngress: number;
  includedEgressGB: number;
  internet: boolean;
  total: number;
  egressRate: number;
  ingressRate: number;
  returnEgressRate: number;
  returnIngressRate: number;
  via: string;
  note: string;
};
export function routeOf(edge: Edge): RouteConfig {
  return {
    ...defaultRoute,
    ...(edge.data?.route as Partial<RouteConfig> | undefined),
  };
}
function internetOut(node: StackNode): number {
  if (services[node.data.kind].billing === "llm") return 0;
  if (node.data.kind === "cloudsql") return 0.19;
  switch (profileOf(node).provider) {
    case "AWS":
      return 0.09;
    case "Azure":
      return 0.087;
    case "Google Cloud":
      return 0.12;
    case "Cloudflare":
      return 0;
    case "Hetzner":
      return 0.0012;
    case "Contabo":
      return 0;
    default:
      return 0.09;
  }
}
function transfer(
  from: StackNode,
  to: StackNode,
  mode: RouteConfig["mode"],
  rates: Rates,
  replication = false,
) {
  const a = profileOf(from),
    b = profileOf(to);
  const ingress = unitRates(to, rates).ingress ?? 0;
  const egress = unitRates(from, rates).egress ?? internetOut(from);
  if (from.data.kind === "users")
    return { out: 0, incoming: ingress, classification: "Internet ingress" };
  if (to.data.kind === "users")
    return { out: egress, incoming: 0, classification: "Internet delivery" };
  if (from.data.kind === "s3" && to.data.kind === "cloudfront")
    return {
      out: 0,
      incoming: ingress,
      classification: "AWS origin → CloudFront",
    };
  if (from.data.kind === "azureblob" && to.data.kind === "frontdoor")
    return {
      out: 0,
      incoming: ingress,
      classification: "Azure origin → Front Door",
    };
  if (a.provider !== b.provider)
    return { out: egress, incoming: ingress, classification: "Cross-provider" };
  if (
    replication &&
    from.data.kind === "rds" &&
    to.data.kind === "rds" &&
    a.region === b.region
  )
    return {
      out: 0,
      incoming: 0,
      classification: "RDS · same-region replication included",
    };
  if (
    from.data.kind === "cloudsql" &&
    ["cloudsql", "gce"].includes(to.data.kind)
  )
    return {
      out: a.region === b.region ? 0 : 0.12,
      incoming: ingress,
      classification:
        a.region === b.region
          ? "Cloud SQL · same-region transfer"
          : "Cloud SQL · cross-region replication",
    };
  if (a.provider === "Contabo" || a.provider === "Hetzner") {
    const sameZone =
      a.provider === "Contabo"
        ? a.region === b.region
        : (["fsn1", "nbg1", "hel1"].includes(a.region) &&
            ["fsn1", "nbg1", "hel1"].includes(b.region)) ||
          a.region === b.region;
    if (sameZone || mode === "private")
      return {
        out: 0,
        incoming: ingress,
        classification: `${a.provider} · internal transfer`,
      };
    return {
      out: egress,
      incoming: ingress,
      classification: `${a.provider} · cross-network-zone`,
    };
  }
  if (a.provider === "Azure" && a.region === b.region) {
    if (mode === "private" && a.network !== b.network)
      return {
        out: 0.01,
        incoming: ingress + 0.01,
        classification: "Azure VNet peering · planning",
      };
    return {
      out: 0,
      incoming: ingress,
      classification: "Azure · same-region transfer",
    };
  }
  const privatePath =
    mode === "private" ||
    (mode === "auto" && a.network !== "" && a.network === b.network);
  if (mode === "public" || !privatePath)
    return {
      out: egress,
      incoming: ingress,
      classification: "Public / unconnected networks",
    };
  if (a.region !== b.region)
    return {
      out: 0.02,
      incoming: ingress,
      classification: "Private · cross-region",
    };
  const objectPath = [from, to].some(
    (n) =>
      services[n.data.kind].category === "Storage" &&
      ["s3", "object"].includes(services[n.data.kind].billing),
  );
  if (objectPath)
    return {
      out: 0,
      incoming: ingress,
      classification: "Same-region object service",
    };
  if (canonicalZone(a) !== canonicalZone(b))
    return {
      out: a.provider === "Azure" || from.data.kind === "rds" ? 0 : 0.01,
      incoming:
        ingress + (a.provider === "AWS" && to.data.kind !== "rds" ? 0.01 : 0),
      classification: "Private · cross-zone",
    };
  return { out: 0, incoming: ingress, classification: "Private · same zone" };
}
export function networkEstimates(
  project: Project,
  rates: Rates,
  factor = 1,
): RouteEstimate[] {
  const remainingEgress = new Map<string, number>();
  const viewerBuckets = project.nodes.filter(
    (n) =>
      isBucket(n.data.kind) &&
      profileOf(n).viewerDelivery,
  );
  const viewerGB =
    (((project.workload.users *
      project.workload.downloads *
      project.workload.fileMB) /
      1024) *
      factor) /
    Math.max(1, viewerBuckets.length);
  const outgoing = (node: StackNode, gb: number, rate: number) => {
    const p = profileOf(node),
      r = unitRates(node, rates);
    if (
      !["Hetzner", "Contabo"].includes(p.provider) ||
      !r.freeEgress ||
      rate === 0
    )
      return { cost: gb * rate, included: 0 };
    const capacity =
      r.freeEgress *
      (services[node.data.kind].billing === "host" ||
      services[node.data.kind].billing === "network"
        ? node.data.config.nodeCount
        : 1);
    const isBucket =
      services[node.data.kind].billing === "object" &&
      services[node.data.kind].category === "Storage";
    const key = isBucket ? `bucket:${node.data.kind}:${p.provider}` : node.id;
    const consumedByViewers = isBucket
      ? viewerGB *
        viewerBuckets.filter((b) => b.data.kind === node.data.kind).length
      : 0;
    const left =
      remainingEgress.get(key) ?? Math.max(0, capacity - consumedByViewers);
    const included = Math.min(gb, left);
    remainingEgress.set(key, left - included);
    return { cost: (gb - included) * rate, included };
  };
  return project.edges.map((edge) => {
    const from = project.nodes.find((n) => n.id === edge.source)!;
    const to = project.nodes.find((n) => n.id === edge.target)!;
    const c = routeOf(edge),
      gateway = project.nodes.find(
        (n) => n.id === c.via && n.id !== from.id && n.id !== to.id,
      );
    const replication =
      to.data.database?.primaryId === from.id ||
      from.data.database?.primaryId === to.id;
    const legs = gateway
      ? [
          transfer(from, gateway, c.mode, rates),
          transfer(gateway, to, c.mode, rates),
        ]
      : [transfer(from, to, c.mode, rates, replication)];
    const back = gateway
      ? [
          transfer(to, gateway, c.mode, rates),
          transfer(gateway, from, c.mode, rates),
        ]
      : [transfer(to, from, c.mode, rates, replication)];
    const f = {
      out: legs.reduce((s, leg) => s + leg.out, 0),
      incoming: legs.reduce((s, leg) => s + leg.incoming, 0),
      classification: legs.map((leg) => leg.classification).join(" → "),
    };
    const r = {
      out: back.reduce((s, leg) => s + leg.out, 0),
      incoming: back.reduce((s, leg) => s + leg.incoming, 0),
    };
    const forwardGB = c.forwardGB * factor,
      returnGB = c.returnGB * factor;
    const egressRate = c.egressRate ?? f.out,
      ingressRate = c.ingressRate ?? f.incoming;
    const returnEgressRate = c.returnEgressRate ?? r.out,
      returnIngressRate = c.returnIngressRate ?? r.incoming;
    const outForward =
      c.egressRate !== undefined
        ? { cost: forwardGB * egressRate, included: 0 }
        : legs.reduce(
            (sum, leg, index) => {
              const usage = outgoing(
                index === 0 ? from : gateway!,
                forwardGB,
                leg.out,
              );
              return {
                cost: sum.cost + usage.cost,
                included: sum.included + usage.included,
              };
            },
            { cost: 0, included: 0 },
          );
    const outReturn =
      c.returnEgressRate !== undefined
        ? { cost: returnGB * returnEgressRate, included: 0 }
        : back.reduce(
            (sum, leg, index) => {
              const usage = outgoing(
                index === 0 ? to : gateway!,
                returnGB,
                leg.out,
              );
              return {
                cost: sum.cost + usage.cost,
                included: sum.included + usage.included,
              };
            },
            { cost: 0, included: 0 },
          );
    const forwardEgress = outForward.cost,
      returnEgress = outReturn.cost;
    const forwardIngress = forwardGB * ingressRate,
      returnIngress = returnGB * returnIngressRate;
    const egress = forwardEgress + returnEgress;
    const ingress = forwardIngress + returnIngress;
    // Endpoint processing is charged once when the selected gateway is also an endpoint.
    const processingNodes = [...new Set([from.id, to.id, c.via])]
      .map((id) => project.nodes.find((n) => n.id === id))
      .filter(
        (n): n is StackNode =>
          !!n && services[n.data.kind].billing === "network",
      );
    const processing =
      (forwardGB + returnGB) *
      processingNodes.reduce(
        (sum, n) => sum + (unitRates(n, rates).processing ?? 0),
        0,
      );
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      classification: f.classification,
      forwardGB,
      returnGB,
      egress,
      ingress,
      processing,
      forwardEgress,
      forwardIngress,
      returnEgress,
      returnIngress,
      includedEgressGB: outForward.included + outReturn.included,
      internet: gateway
        ? isInternetRoute(from, gateway, c.mode) ||
          isInternetRoute(gateway, to, c.mode)
        : isInternetRoute(from, to, c.mode),
      total: egress + ingress + processing,
      egressRate,
      ingressRate,
      returnEgressRate,
      returnIngressRate,
      via: c.via,
      note: "Both directions are billed independently. Hetzner/Contabo paid traffic inclusions are shared across this resource's routes; explicit egress-rate overrides use marginal pricing. Other backend routes have no account-level transfer allowances. Gateway base fees are included once in the service total.",
    };
  });
}
export function isInternetRoute(
  from: StackNode,
  to: StackNode,
  mode: RouteConfig["mode"],
): boolean {
  if (from.data.kind === "users" || to.data.kind === "users") return true;
  if (mode === "private") return false;
  if (mode === "public") return true;
  const a = profileOf(from),
    b = profileOf(to);
  if (
    a.provider === b.provider &&
    ["Hetzner", "Contabo"].includes(a.provider)
  ) {
    const zone = (region: string) =>
      a.provider === "Hetzner" && ["fsn1", "nbg1", "hel1"].includes(region)
        ? "eu"
        : region;
    if (zone(a.region) !== zone(b.region)) return true;
  }
  return (
    a.provider !== b.provider ||
    !a.network ||
    a.network !== b.network ||
    ["cloudfront", "frontdoor", "cloudcdn", "cfcdn"].includes(from.data.kind) ||
    ["cloudfront", "frontdoor", "cloudcdn", "cfcdn"].includes(to.data.kind)
  );
}
export function parseRoute(
  value: unknown,
  ids: Set<string>,
  nodes: StackNode[],
): RouteConfig {
  if (!value || typeof value !== "object")
    throw new Error("Saved route is invalid.");
  const c = value as RouteConfig;
  if (
    !["auto", "private", "public"].includes(c.mode) ||
    typeof c.via !== "string" ||
    (c.via &&
      (!ids.has(c.via) ||
        !nodes.some(
          (n) => n.id === c.via && services[n.data.kind].billing === "network",
        )))
  )
    throw new Error("Saved route gateway is invalid.");
  const result: RouteConfig = {
    mode: c.mode,
    via: c.via,
    forwardGB: c.forwardGB,
    returnGB: c.returnGB,
  };
  if (c.purpose !== undefined) {
    if (c.purpose !== "replication")
      throw Error("Saved route purpose is invalid.");
    result.purpose = c.purpose;
  }
  for (const key of [
    "forwardGB",
    "returnGB",
    "egressRate",
    "ingressRate",
    "returnEgressRate",
    "returnIngressRate",
  ] as const) {
    const v = c[key];
    if (v === undefined && key !== "forwardGB" && key !== "returnGB") continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e9)
      throw new Error("Saved route rates or traffic are invalid.");
    result[key] = v;
  }
  return result;
}
