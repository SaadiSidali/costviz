import { describe, expect, it } from "vitest";
import { defaultProfile, managementLabels, services } from "../config/catalog";
import {
  compareStacks,
  makeDeliveryProject,
  estimate,
  makeNode,
  makeProject,
  parseProject,
  parseRates,
} from "../models/model";
import type { Kind, StackNode } from "../models/model";
import { defaultRoute, isInternetRoute } from "../utils/pricing/network";
import type { RouteConfig } from "../utils/pricing/network";
import {
  activityPattern,
  activitySegments,
  connectionAppearance,
  ingressLane,
} from "../utils/canvas/route-appearance";
import snapshot from "../../public/pricing.json";
const rates = parseRates(snapshot);
function node(kind: Kind, id: string = kind): StackNode {
  const n = makeNode(kind, { x: 0, y: 0 }, id);
  n.data.profile = defaultProfile(kind);
  return n;
}
function connected(
  a: StackNode,
  b: StackNode,
  config: Partial<RouteConfig> = {},
) {
  const p = makeProject("blank");
  p.nodes.push(a, b);
  p.edges.push({
    id: "route",
    source: a.id,
    target: b.id,
    type: "smoothstep",
    data: {
      route: { ...defaultRoute, forwardGB: 100, returnGB: 20, ...config },
    },
  });
  return p;
}
describe("provider ownership and plans", () => {
  it("compares the new managed object stores with the full shared workload", () => {
    const a = makeDeliveryProject("hetznerobject"),
      b = makeDeliveryProject("contaboobject");
    const comparison = compareStacks(a, b, a.workload, rates);
    expect(comparison.results[0].estimate.egressGB).toBe(
      comparison.results[1].estimate.egressGB,
    );
    expect(comparison.results[0].estimate.total).toBeCloseTo(
      6 + (2441.40625 - 1000) * 0.0012,
    );
    expect(comparison.results[1].estimate.total).toBeCloseTo(3 + 250 * 0.012);
    expect(parseProject(JSON.parse(JSON.stringify(a)))).toEqual(a);
  });
  it("distinguishes unmanaged machines and database engines from managed platforms and control planes", () => {
    for (const kind of [
      "contabovps",
      "contabovds",
      "contabostorage",
      "hetznercloud",
      "hetznerdedicated",
      "postgres",
      "ec2",
    ] as const)
      expect(services[kind].management).toBe("self-hosted");
    for (const kind of [
      "hetznermanaged",
      "hetznerobject",
      "hetznerbox",
      "hetznerlb",
      "contaboobject",
      "rds",
    ] as const)
      expect(services[kind].management).toBe("managed");
    expect(services.eks.management).toBe("hybrid");
    expect(services.gfs.management).toBe("research");
    expect(managementLabels[services.postgres.management]).toBe("Self-hosted");
  });
  it("keeps PostgreSQL self-hosted when deployed on either new provider and restores overrides", () => {
    for (const provider of ["Hetzner", "Contabo"] as const) {
      const n = node("postgres");
      n.data.profile!.provider = provider;
      n.data.profile!.region = provider === "Hetzner" ? "fsn1" : "EU";
      n.data.profile!.rates.hourly = 0.02;
      const p = makeProject("blank");
      p.nodes.push(n);
      expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(services[n.data.kind].management).toBe("self-hosted");
    }
  });
  it("charges monthly VM budgets per replica without adding another boot disk fee", () => {
    const p = makeProject("blank"),
      n = node("hetznercloud");
    n.data.config.nodeCount = 3;
    p.nodes.push(n);
    const item = estimate(p, rates).items[0];
    expect(item.compute).toBeCloseTo(19.47);
    expect(item.storage).toBe(0);
    n.data.profile!.plan = "medium";
    expect(estimate(p, rates).items[0].total).toBe(30);
  });
  it("shares paid object storage base fees and included capacity across buckets, regardless of the free-tier switch", () => {
    const p = makeProject("blank");
    p.workload.freeTier = false;
    p.workload.users = 0;
    p.nodes.push(
      node("hetznerobject", "bucket:a"),
      node("hetznerobject", "bucket:b"),
    );
    p.workload.storageGB = 1500;
    const result = estimate(p, rates);
    expect(result.items.reduce((s, i) => s + i.compute, 0)).toBe(6);
    expect(result.items.reduce((s, i) => s + i.storage, 0)).toBeCloseTo(
      500 * 0.006,
    );
  });
});
describe("included traffic and directional ingress", () => {
  it("summarizes both directions on one connection without hiding a paid direction", () => {
    const r = estimate(
      connected(node("ec2"), node("azurevm"), { ingressRate: 0.02 }),
      rates,
    ).routes[0];
    expect(connectionAppearance(r).status).toBe("paid");
    expect(connectionAppearance(r).label).toBe("Some paid in");
    expect(
      connectionAppearance({ ...r, ingressRate: 0, returnIngressRate: 0 })
        .status,
    ).toBe("free");
    expect(connectionAppearance(undefined).status).toBe("unknown");
  });
  it("uses a single full path for one-way activity and opposing halves for two-way activity", () => {
    const r = estimate(connected(node("ec2"), node("azurevm")), rates)
      .routes[0];
    expect(activityPattern(r)).toBe("meet");
    expect(activitySegments(activityPattern(r))).toEqual([
      [0, 0.5],
      [1, 0.5],
    ]);
    expect(activitySegments(activityPattern(r, "split"))).toEqual([
      [0.5, 0],
      [0.5, 1],
    ]);
    expect(activitySegments(activityPattern({ ...r, returnGB: 0 }))).toEqual([
      [0, 1],
    ]);
    expect(activitySegments(activityPattern({ ...r, forwardGB: 0 }))).toEqual([
      [1, 0],
    ]);
    expect(activityPattern(undefined)).toBe("forward");
  });
  it("shares a VM's paid outbound allowance across routes and charges overage once", () => {
    const a = node("hetznercloud"),
      b = node("azurevm"),
      c = node("ec2");
    a.data.profile!.rates.freeEgress = 100;
    const p = connected(a, b, { forwardGB: 80, returnGB: 0 });
    p.nodes.push(c);
    p.edges.push({
      id: "second",
      source: a.id,
      target: c.id,
      data: { route: { ...defaultRoute, forwardGB: 80 } },
    });
    const r = estimate(p, rates);
    expect(r.routes.reduce((s, r) => s + r.includedEgressGB, 0)).toBe(100);
    expect(r.routes.reduce((s, r) => s + r.egress, 0)).toBeCloseTo(60 * 0.0012);
    expect(r.items.find((i) => i.id === a.id)!.bandwidth).toBeCloseTo(
      60 * 0.0012,
    );
  });
  it("does not reuse the object-store viewer quota for additional backend routes", () => {
    const a = node("hetznerobject"),
      b = node("azurevm");
    a.data.profile!.rates.freeEgress = 100;
    const p = connected(a, b, { forwardGB: 20, returnGB: 0 });
    p.workload.users = 1024;
    p.workload.downloads = 1;
    p.workload.fileMB = 100;
    const r = estimate(p, rates);
    expect(r.egressGB).toBe(100);
    expect(r.routes[0].includedEgressGB).toBe(0);
    expect(r.routes[0].egress).toBeCloseTo(20 * 0.0012);
  });
  it("uses explicit per-GB route overrides as marginal prices", () => {
    const p = connected(node("hetznercloud"), node("azurevm"), {
      forwardGB: 100,
      returnGB: 0,
      egressRate: 0.02,
    });
    const r = estimate(p, rates).routes[0];
    expect(r.forwardEgress).toBe(2);
    expect(r.includedEgressGB).toBe(0);
  });
  it("distinguishes free internal Hetzner transfer from internet access and cross-network zones", () => {
    const a = node("hetznercloud"),
      b = node("hetznerdedicatedcpu");
    b.data.profile!.region = "hel1";
    const internal = estimate(connected(a, b), rates).routes[0];
    expect(internal.total).toBe(0);
    expect(internal.internet).toBe(false);
    b.data.profile!.region = "ash";
    expect(estimate(connected(a, b), rates).routes[0].internet).toBe(true);
  });
  it("shows asymmetric ingress separately, even when the free-ingress direction has paid egress", () => {
    const p = connected(node("ec2"), node("azurevm"), { ingressRate: 0.02 });
    const r = estimate(p, rates).routes[0];
    expect(r.forwardIngress).toBe(2);
    expect(r.returnIngress).toBe(0);
    expect(ingressLane(r, "forward").status).toBe("paid");
    expect(ingressLane(r, "forward").dash).toBeUndefined();
    expect(ingressLane(r, "return").status).toBe("free");
    expect(ingressLane(r, "return").dash).toBe("2 7");
    expect(ingressLane(r, "return").label).toContain("Out $1.74");
  });
  it("keeps a paid ingress rate visibly paid at zero traffic and never labels unavailable prices free", () => {
    const p = connected(node("ec2"), node("azurevm"), {
      ingressRate: 0.02,
      forwardGB: 0,
      returnGB: 0,
    });
    expect(
      ingressLane(estimate(p, rates).routes[0], "forward").label,
    ).toContain("Paid ingress · idle");
    expect(ingressLane(undefined, "forward").status).toBe("unknown");
  });
  it("marks zero-egress internet routes for activity, and excludes explicit private routes", () => {
    const a = node("contabovps"),
      b = node("r2");
    const r = estimate(connected(a, b, { returnGB: 0 }), rates).routes[0];
    expect(r.total).toBe(0);
    expect(r.internet).toBe(true);
    expect(isInternetRoute(a, b, "private")).toBe(false);
    expect(isInternetRoute(a, a, "public")).toBe(true);
  });
  it("detects internet access on an intermediate gateway leg", () => {
    const p = connected(node("ec2"), node("rds"), { via: "azurenat" });
    p.nodes.push(node("azurenat"));
    expect(estimate(p, rates).routes[0].internet).toBe(true);
    (p.edges[0].data!.route as RouteConfig).mode = "private";
    expect(estimate(p, rates).routes[0].internet).toBe(false);
  });
});
