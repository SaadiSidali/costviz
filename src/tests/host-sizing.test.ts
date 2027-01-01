import { describe, expect, it } from "vitest";
import { defaultProfile } from "../config/catalog";
import { hostSizing } from "../utils/pricing/billing";
import {
  compareStacks,
  estimate,
  makeNode,
  makeProject,
  parseProject,
  parseRates,
} from "../models/model";
import snapshot from "../../public/pricing.json";

const rates = parseRates(snapshot);
function host() {
  const project = makeProject("blank");
  const node = makeNode("contabovps", { x: 0, y: 0 }, "vps");
  node.data.profile = defaultProfile("contabovps");
  node.data.profile.plan = "vps4";
  project.nodes.push(node);
  return { project, node };
}
describe("editable host capacity budgets", () => {
  it("seeds Contabo capacity and scales compute by the limiting resource, not their sum", () => {
    const { project, node } = host();
    expect(node.data.config).toMatchObject({ vcpu: 4, ramGB: 8, diskGB: 100 });
    expect(estimate(project, rates).total).toBe(7);
    node.data.config.ramGB = 16;
    expect(estimate(project, rates).total).toBe(14);
    node.data.config.vcpu = 12;
    expect(estimate(project, rates).total).toBe(21);
    node.data.config.diskGB = 400;
    expect(estimate(project, rates).total).toBe(28);
    expect(estimate(project, rates).items[0].detail).toContain("custom sizing");
  });
  it("keeps the base plan minimum and applies overrides once per replica", () => {
    const { project, node } = host();
    Object.assign(node.data.config, { vcpu: 1, ramGB: 1, diskGB: 10 });
    expect(estimate(project, rates).total).toBe(7);
    node.data.profile!.rates = { monthly: 10, hourly: 0.01, storage: 0.1 };
    Object.assign(node.data.config, { ramGB: 16, nodeCount: 2 });
    const item = estimate(project, rates).items[0];
    expect(item.compute).toBeCloseTo(2 * 2 * (10 + 730 * 0.01));
    expect(item.storage).toBe(2);
    node.data.config.diskGB = 400;
    const separateDisk = estimate(project, rates).items[0];
    expect(separateDisk.compute).toBe(item.compute);
    expect(separateDisk.storage).toBe(80);
    node.data.profile!.rates = { monthly: 0, hourly: 0, storage: 0 };
    expect(estimate(project, rates).total).toBe(0);
  });
  it("scales generic host budgets without multiplying separately billed disks", () => {
    const project = makeProject("blank");
    const node = makeNode("postgres", { x: 0, y: 0 });
    project.nodes.push(node);
    const before = estimate(project, rates).items[0];
    node.data.config.ramGB *= 2;
    const after = estimate(project, rates).items[0];
    expect(hostSizing(node).multiplier).toBe(2);
    expect(after.compute).toBe(before.compute * 2);
    expect(after.storage).toBe(before.storage);
  });
  it("migrates missing sizing fields using the saved plan, preserving old bills and disk", () => {
    const { project, node } = host();
    node.data.profile!.plan = "vps6";
    node.data.config.diskGB = 20;
    const old = JSON.parse(JSON.stringify(project));
    for (const n of old.nodes) {
      delete n.data.config.vcpu;
      delete n.data.config.ramGB;
    }
    const restored = parseProject(old);
    expect(restored.nodes[1].data.config).toMatchObject({
      vcpu: 6,
      ramGB: 12,
      diskGB: 20,
    });
    expect(estimate(restored, rates).total).toBe(10);
    expect(parseProject(JSON.parse(JSON.stringify(restored)))).toEqual(
      restored,
    );
  });
  it("retains custom sizing in snapshots while sharing usage and leaving the original unchanged", () => {
    const { project, node } = host();
    const saved = parseProject(JSON.parse(JSON.stringify(project)));
    node.data.config.ramGB = 16;
    const comparison = compareStacks(project, saved, project.workload, rates);
    expect(comparison.results.map((r) => r.estimate.total)).toEqual([14, 7]);
    expect(saved.nodes[1].data.config.ramGB).toBe(8);
    expect(parseProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });
  it("rejects invalid CPU and memory at the import boundary", () => {
    for (const [key, value] of [
      ["vcpu", 0],
      ["vcpu", 2.5],
      ["vcpu", 513],
      ["ramGB", -1],
      ["ramGB", 4097],
      ["ramGB", null],
      ["ramGB", "8"],
      ["ramGB", NaN],
    ] as const) {
      const { project } = host();
      const invalid = JSON.parse(JSON.stringify(project));
      invalid.nodes[1].data.config[key] = value;
      expect(() => parseProject(invalid)).toThrow(
        "Saved service settings are invalid.",
      );
    }
  });
});
