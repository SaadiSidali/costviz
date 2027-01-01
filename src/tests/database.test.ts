import { describe, expect, it } from "vitest";
import { addDatabaseReplicas, detachMissingPrimaries } from "../utils/database";
import { canonicalZone, zoneChoices } from "../utils/locations";
import { defaultProfile, planOf } from "../config/catalog";
import {
  estimate,
  makeNode,
  makeProject,
  parseProject,
  parseRates,
} from "../models/model";
import type { ServiceId } from "../models/model";
import { unitRates } from "../utils/pricing/billing";
import snapshot from "../../public/pricing.json";
const rates = parseRates(snapshot);
function writer(kind: ServiceId = "postgres") {
  const project = makeProject("blank"),
    node = makeNode(kind, { x: 300, y: 100 }, "primary");
  node.data.profile = defaultProfile(kind);
  project.nodes.push(node);
  return { project, node };
}
describe("database roles and failure domains", () => {
  it("adds one writer and separately billed read nodes with zones and persisted replication paths", () => {
    const { project, node } = writer();
    node.data.profile!.provider = "AWS";
    node.data.profile!.region = "us-east-1";
    const before = estimate(project, rates).total;
    const next = addDatabaseReplicas(project, node.id, "read-replica", 2, [
      "reader1",
      "reader2",
    ]);
    expect(next.nodes[1].data.database).toEqual({
      role: "writer",
      primaryId: "",
    });
    expect(next.nodes.slice(2).map((n) => n.data.profile!.zone)).toEqual([
      "us-east-1b",
      "us-east-1c",
    ]);
    expect(
      next.edges.every(
        (e) => (e.data!.route as { purpose: string }).purpose === "replication",
      ),
    ).toBe(true);
    expect(estimate(next, rates).total).toBeCloseTo(before * 3);
    expect(parseProject(JSON.parse(JSON.stringify(next)))).toEqual(next);
    expect(project.nodes).toHaveLength(2);
  });
  it("distinguishes a self-hosted standby from readable replicas and prevents duplicate standbys", () => {
    const { project, node } = writer();
    const next = addDatabaseReplicas(project, node.id, "standby", 1, [
      "standby",
    ]);
    expect(next.nodes[2].data.database?.role).toBe("standby");
    expect(estimate(next, rates).total).toBeCloseTo(
      estimate(project, rates).total * 2,
    );
    expect(() =>
      addDatabaseReplicas(next, node.id, "standby", 1, ["other"]),
    ).toThrow("already has a standby");
  });
  it("uses an official managed HA bundle without double-billing a separate standby", () => {
    const { project, node } = writer("rds");
    node.data.profile!.plan = "postgres-t4g-small-ha";
    node.data.config.vcpu = 2;
    node.data.config.ramGB = 2;
    const ha = unitRates(node, rates);
    const writerCost = 730 * ha.hourly! + 20 * ha.storage!;
    expect(estimate(project, rates).total).toBeCloseTo(writerCost);
    expect(() =>
      addDatabaseReplicas(project, node.id, "standby", 1, ["standby"]),
    ).toThrow("provider HA plan");
    const next = addDatabaseReplicas(project, node.id, "read-replica", 1, [
      "reader",
    ]);
    expect(next.nodes[2].data.profile!.plan).toBe("postgres-t4g-small");
    const reader = unitRates(next.nodes[2], rates);
    expect(estimate(next, rates).total).toBeCloseTo(
      writerCost + 730 * reader.hourly! + 20 * reader.storage!,
    );
  });
  it("does not charge RDS same-region replication like cross-zone VM traffic", () => {
    const { project, node } = writer("rds");
    const next = addDatabaseReplicas(project, node.id, "read-replica", 1, [
      "reader",
    ]);
    Object.assign(next.edges[0].data!.route as object, {
      forwardGB: 100,
      returnGB: 20,
    });
    expect(estimate(next, rates).routes[0].total).toBe(0);
    expect(estimate(next, rates).routes[0].classification).toContain(
      "replication included",
    );
    next.nodes[2].data.profile!.region = "us-west-2";
    expect(estimate(next, rates).routes[0].total).toBeGreaterThan(0);
    const custom = writer();
    custom.node.data.profile!.provider = "AWS";
    custom.node.data.profile!.region = "us-east-1";
    const self = addDatabaseReplicas(
      custom.project,
      custom.node.id,
      "read-replica",
      1,
      ["reader"],
    );
    Object.assign(self.edges[0].data!.route as object, {
      forwardGB: 100,
      returnGB: 20,
    });
    expect(estimate(self, rates).routes[0].total).toBeCloseTo(2.4);
  });
  it("preserves overrides and rejects invalid topology, cycles, wrong engines and duplicate IDs", () => {
    const { project, node } = writer();
    node.data.profile!.rates.hourly = 0.1;
    const next = addDatabaseReplicas(project, node.id, "read-replica", 1, [
      "reader",
    ]);
    expect(next.nodes[2].data.profile!.rates.hourly).toBe(0.1);
    for (const change of [
      (p: typeof next) => {
        p.nodes[2].data.database!.primaryId = "missing";
      },
      (p: typeof next) => {
        p.nodes[2].data.database!.primaryId = "reader";
      },
      (p: typeof next) => {
        p.nodes[2].data.kind = "mysql";
        p.nodes[2].data.profile = defaultProfile("mysql");
      },
      (p: typeof next) => {
        p.nodes[2].data.config.nodeCount = 2;
      },
    ]) {
      const bad = structuredClone(next);
      change(bad);
      expect(() => parseProject(bad)).toThrow();
    }
    expect(() =>
      addDatabaseReplicas(project, node.id, "read-replica", 2, [
        "same",
        "same",
      ]),
    ).toThrow();
    const azure = writer("azurepg");
    expect(() =>
      addDatabaseReplicas(azure.project, azure.node.id, "read-replica", 6, [
        "a",
        "b",
        "c",
        "d",
        "e",
        "f",
      ]),
    ).toThrow("5 direct");
  });
  it("promotes remaining planner nodes to independent writers when their primary is removed", () => {
    const { project, node } = writer();
    const next = addDatabaseReplicas(project, node.id, "read-replica", 1, [
      "reader",
    ]);
    next.nodes = detachMissingPrimaries(
      next.nodes.filter((n) => n.id !== node.id),
    );
    next.edges = [];
    expect(next.nodes[1].data.database).toEqual({
      role: "writer",
      primaryId: "",
    });
    expect(() => parseProject(JSON.parse(JSON.stringify(next)))).not.toThrow();
  });
  it("budgets enough disk for the primary's allocation and retains an explicit HA standby zone", () => {
    const { project, node } = writer("rds");
    node.data.config.diskGB = 100;
    node.data.profile!.standbyZone = "us-east-1b";
    const next = addDatabaseReplicas(project, node.id, "read-replica", 1, [
      "reader",
    ]);
    next.nodes[2].data.config.diskGB = 20;
    expect(
      estimate(next, rates).items.find((i) => i.id === "reader")!.storage,
    ).toBeCloseTo(100 * unitRates(next.nodes[2], rates).storage!);
    expect(
      parseProject(JSON.parse(JSON.stringify(next))).nodes[1].data.profile!
        .standbyZone,
    ).toBe("us-east-1b");
  });
  it("normalizes old zone labels while offering provider-specific zone names", () => {
    expect(
      canonicalZone({ provider: "AWS", region: "us-east-1", zone: "a" }),
    ).toBe("us-east-1a");
    expect(
      canonicalZone({
        provider: "Google Cloud",
        region: "us-central1",
        zone: "b",
      }),
    ).toBe("us-central1-b");
    expect(
      canonicalZone({ provider: "Azure", region: "eastus", zone: "b" }),
    ).toBe("2");
    expect(
      zoneChoices("Google Cloud", "us-central1").map((z) => z.value),
    ).toEqual([
      "us-central1-a",
      "us-central1-b",
      "us-central1-c",
      "us-central1-f",
    ]);
    expect(zoneChoices("Cloudflare", "global")).toHaveLength(1);
    expect(
      planOf("rds", defaultProfile("rds")).references?.["us-east-1"],
    ).toBeDefined();
  });
});
