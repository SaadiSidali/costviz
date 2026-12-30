import { profileOf, services } from "./catalog";
import { unitRates } from "./billing";
import type { Edge } from "@xyflow/react";
import type { Project, Rates, StackNode } from "./model";

export type RouteConfig = {
  mode: "auto" | "private" | "public";
  forwardGB: number;
  returnGB: number;
  via: string;
  egressRate?: number;
  ingressRate?: number;
  returnEgressRate?: number;
  returnIngressRate?: number;
};
export const defaultRoute: RouteConfig = {
  mode: "auto",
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
  switch (profileOf(node).provider) {
    case "AWS":
      return 0.09;
    case "Azure":
      return 0.087;
    case "Google Cloud":
      return 0.12;
    case "Cloudflare":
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
  if (a.zone !== b.zone)
    return {
      out: a.provider === "Azure" ? 0 : 0.01,
      incoming: ingress + (a.provider === "AWS" ? 0.01 : 0),
      classification: "Private · cross-zone",
    };
  return { out: 0, incoming: ingress, classification: "Private · same zone" };
}
export function networkEstimates(
  project: Project,
  rates: Rates,
  factor = 1,
): RouteEstimate[] {
  return project.edges.map((edge) => {
    const from = project.nodes.find((n) => n.id === edge.source)!;
    const to = project.nodes.find((n) => n.id === edge.target)!;
    const c = routeOf(edge),
      gateway = project.nodes.find(
        (n) => n.id === c.via && n.id !== from.id && n.id !== to.id,
      );
    const legs = gateway
      ? [
          transfer(from, gateway, c.mode, rates),
          transfer(gateway, to, c.mode, rates),
        ]
      : [transfer(from, to, c.mode, rates)];
    const back = gateway
      ? [
          transfer(to, gateway, c.mode, rates),
          transfer(gateway, from, c.mode, rates),
        ]
      : [transfer(to, from, c.mode, rates)];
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
    const egress = forwardGB * egressRate + returnGB * returnEgressRate;
    const ingress = forwardGB * ingressRate + returnGB * returnIngressRate;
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
      total: egress + ingress + processing,
      egressRate,
      ingressRate,
      returnEgressRate,
      returnIngressRate,
      via: c.via,
      note: "Editable marginal planning rates; no account-level transfer allowances. Both directions are billed independently. Gateway base fees are included once in the service total.",
    };
  });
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
