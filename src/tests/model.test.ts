import { describe, expect, it } from "vitest";
import { defaultProfile } from "../config/catalog";
import snapshot from "../../public/pricing.json";
import {
  estimate,
  compareStacks,
  estimateRange,
  makeNode,
  makeProject,
  makeDeliveryProject,
  parseComparisons,
  parseProject,
  parseRates,
  tieredCost,
} from "../models/model";

const rates = parseRates(snapshot);
describe("cost estimates", () => {
  it("only activates S3 CDN billing for a connected CloudFront origin", () => {
    const project = makeProject();
    const cached = estimate(project, rates);
    const direct = estimate({ ...project, edges: [] }, rates);
    expect(cached.cached).toBe(true);
    expect(cached.items.find((i) => i.id === "s3")!.bandwidth).toBe(0);
    expect(
      cached.items.find((i) => i.id === "cloudfront")!.bandwidth,
    ).toBeCloseTo((2441.40625 - 1024) * 0.085);
    expect(direct.cached).toBe(false);
    expect(direct.items.find((i) => i.id === "cloudfront")!.total).toBe(0);
    expect(direct.items.find((i) => i.id === "s3")!.bandwidth).toBeGreaterThan(
      0,
    );
    expect(cached.total).toBeLessThan(direct.total);
  });
  it.each(["s3", "cloudfront"] as const)("shares %s tiers across nodes", (kind) => {
    const p = makeProject();
    p.workload.fileMB = 100;
    if (kind === "s3") p.edges = [];
    const single = estimate(p, rates);
    p.nodes.push(makeNode(kind, { x: 0, y: 0 }, "second"));
    if (kind === "cloudfront") {
      expect(estimate(p, rates).items.find(i => i.id === "second")?.detail).toContain("Connect");
      p.edges.push({ id: "extra", source: "second", target: "s3" });
    }
    expect(estimate(p, rates).total).toBeCloseTo(single.total, 8);
  });
  it("uses the CDN allowance once across custom and tiered rates", () => {
    const p = makeProject();
    const cdn = p.nodes.find(n => n.id === "cloudfront")!;
    cdn.data.profile = { ...defaultProfile("cloudfront"), rates: { egress: 0.085 } };
    const single = estimate(p, rates);
    p.nodes.push(makeNode("cloudfront", { x: 0, y: 0 }, "second"));
    p.edges.push({ id: "extra", source: "second", target: "s3" });
    expect(estimate(p, rates).total).toBeCloseTo(single.total, 8);
  });
  it("cache hits reduce S3 reads, not viewer delivery", () => {
    const p = makeProject();
    const zero = estimate(
      { ...p, workload: { ...p.workload, cacheHit: 0 } },
      rates,
    );
    const full = estimate(
      { ...p, workload: { ...p.workload, cacheHit: 100 } },
      rates,
    );
    expect(full.items.find((i) => i.id === "s3")!.requests).toBeLessThan(
      zero.items.find((i) => i.id === "s3")!.requests,
    );
    expect(full.items.find((i) => i.id === "cloudfront")!.total).toBe(
      zero.items.find((i) => i.id === "cloudfront")!.total,
    );
  });
  it("shares storage traffic without multiplying it when R2 is added", () => {
    const p = makeProject();
    p.nodes.push(makeNode("r2", { x: 0, y: 0 }));
    const r = estimate(p, rates);
    expect(r.items.find((i) => i.id === "s3")!.storage).toBeCloseTo(
      250 * 0.023,
    );
    expect(r.items.find((i) => i.id === "r2")!.storage).toBeCloseTo(
      240 * rates.r2.storage,
    );
    expect(r.items.find((i) => i.id === "r2")!.bandwidth).toBe(0);
    expect(r.egressGB).toBe(2441.40625);
  });
  it("calculates Lambda from memory and duration with account allowances", () => {
    const p = makeProject();
    p.workload.users = 30000;
    p.workload.requests = 100;
    const n = p.nodes.find((n) => n.id === "lambda")!;
    n.data.config.memoryMB = 1536;
    n.data.config.durationMs = 120;
    const lambda = estimate(p, rates).items.find((i) => i.id === "lambda")!;
    expect(lambda.requests).toBeCloseTo(0.4);
    expect(lambda.compute).toBeCloseTo(140000 * rates.lambda.gbSecond);
  });
  it("matches the Workers paid-plan example at 15M requests and 7ms CPU", () => {
    const p = makeProject("edge");
    p.workload.users = 150000;
    p.workload.requests = 100;
    p.nodes.find((n) => n.id === "workers")!.data.config.cpuMs = 7;
    expect(
      estimate(p, rates).items.find((i) => i.id === "workers")!.total,
    ).toBeCloseTo(8);
  });
  it("charges EKS control plane, all workers, and each worker disk", () => {
    const p = makeProject("kubernetes");
    const c = p.nodes.find((n) => n.id === "eks")!.data.config;
    const eks = estimate(p, rates).items.find((i) => i.id === "eks")!;
    expect(eks.compute).toBeCloseTo(730 * (0.1 + c.nodeCount * c.nodeHourly));
    expect(eks.storage).toBeCloseTo(c.nodeCount * c.diskGB * c.diskRate);
  });
  it("keeps fixed hosting and storage costs fixed across traffic scenarios", () => {
    const p = makeProject();
    const center = estimate(p, rates);
    const high = estimate(p, rates, 1.2);
    expect(high.items.find((i) => i.id === "postgres")!.total).toBe(
      center.items.find((i) => i.id === "postgres")!.total,
    );
    expect(high.items.find((i) => i.id === "s3")!.storage).toBe(
      center.items.find((i) => i.id === "s3")!.storage,
    );
    const range = estimateRange(p, rates);
    expect(range.low).toBeLessThan(center.total);
    expect(range.high).toBeGreaterThan(center.total);
  });
  it("handles zero traffic, an empty stack, and disabled allowances", () => {
    expect(estimate(makeProject("blank"), rates).total).toBe(0);
    const p = makeProject("edge");
    p.workload.users = 0;
    p.workload.storageGB = 0;
    p.workload.uploads = 0;
    const r = estimate(p, rates);
    expect(r.total).toBe(5);
    expect(r.egressGB).toBe(0);
    expect(r.items.find((i) => i.id === "r2")!.total).toBe(0);
    const aws = makeProject();
    expect(
      estimate(
        { ...aws, workload: { ...aws.workload, freeTier: false } },
        rates,
      ).total,
    ).toBeGreaterThan(estimate(aws, rates).total);
  });
  it("rounds R2 operations to whole billable millions after allowances", () => {
    const p = makeProject("edge");
    p.workload.users = 100001;
    p.workload.downloads = 100;
    const item = estimate(p, rates).items.find((i) => i.id === "r2")!;
    expect(item.requests).toBe(rates.r2.readPerMillion);
  });
  it("prices every GB at extreme slider values and remains finite", () => {
    expect(
      tieredCost(25, [
        [10, 0.1],
        [Infinity, 0.05],
      ]),
    ).toBe(1.75);
    const p = makeProject();
    p.workload.users = 1000000;
    p.workload.downloads = 100;
    p.workload.fileMB = 100;
    const high = estimate(p, rates);
    const lower = estimate(
      { ...p, workload: { ...p.workload, users: 900000 } },
      rates,
    );
    expect(Number.isFinite(high.total)).toBe(true);
    expect(high.total).toBeGreaterThan(lower.total);
    expect(high.total).toBeGreaterThan(100000);
  });
});
describe("shared-workload comparisons", () => {
  it("gives each delivery alternative the full workload without splitting traffic", () => {
    const a = makeDeliveryProject("s3-cdn"),
      b = makeDeliveryProject("r2");
    const result = compareStacks(a, b, makeProject().workload, rates);
    expect(
      result.results[0].estimate.items.find((i) => i.id === "s3")!.storage,
    ).toBeCloseTo(500 * rates.s3.storage);
    expect(
      result.results[1].estimate.items.find((i) => i.id === "r2")!.storage,
    ).toBeCloseTo(490 * rates.r2.storage);
    expect(result.results[0].estimate.egressGB).toBe(
      result.results[1].estimate.egressGB,
    );
    expect(result.results[0].estimate.cached).toBe(true);
    expect(result.cheaper).toBe(1);
    expect(result.savings).toBeCloseTo(
      result.results[0].estimate.total - result.results[1].estimate.total,
    );
  });
  it("overrides old snapshot usage while preserving each architecture's configuration", () => {
    const first = makeProject(),
      second = makeProject();
    first.workload.users = 0;
    second.workload.users = 1000000;
    second.nodes.find((n) => n.id === "postgres")!.data.config.hourlyRate = 0.1;
    const workload = {
      ...makeProject().workload,
      users: 100000,
      freeTier: false,
    };
    const result = compareStacks(first, second, workload, rates);
    expect(result.results[0].project.workload).toBe(workload);
    expect(result.results[1].project.workload).toBe(workload);
    expect(
      result.results[1].estimate.total - result.results[0].estimate.total,
    ).toBeCloseTo((0.1 - 0.025) * 730);
    expect(first.workload.users).toBe(0);
    expect(second.workload.users).toBe(1000000);
  });
  it("updates both ranges when the shared workload changes and handles zero-cost ties", () => {
    const a = makeDeliveryProject("s3-cdn"),
      b = makeDeliveryProject("s3-direct");
    const original = compareStacks(a, b, a.workload, rates);
    const higher = compareStacks(a, b, { ...a.workload, users: 100000 }, rates);
    expect(higher.results[0].range.high).toBeGreaterThan(
      original.results[0].range.high,
    );
    expect(higher.results[1].range.high).toBeGreaterThan(
      original.results[1].range.high,
    );
    const tied = compareStacks(
      makeProject("blank"),
      makeProject("blank"),
      a.workload,
      rates,
    );
    expect(tied.cheaper).toBeNull();
    expect(tied.savings).toBe(0);
    expect(tied.percent).toBe(0);
    expect(compareStacks(a, a, a.workload, rates).cheaper).toBeNull();
  });
  it("restores saved architectures and rejects duplicate IDs or invalid projects", () => {
    const saved = [{ id: "saved:first", project: makeProject() }];
    expect(parseComparisons(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(() => parseComparisons([...saved, ...saved])).toThrow();
    expect(() =>
      parseComparisons([{ id: "saved:bad", project: null }]),
    ).toThrow();
    expect(() => parseComparisons({})).toThrow();
    for (const name of ["s3-cdn", "s3-direct", "r2"] as const)
      expect(parseProject(makeDeliveryProject(name))).toEqual(
        makeDeliveryProject(name),
      );
  });
});

describe("persisted and fetched data validation", () => {
  it("round-trips every template and removes transient canvas values", () => {
    for (const name of ["aws", "edge", "kubernetes", "blank"] as const) {
      const p = makeProject(name);
      expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    }
  });
  it("rejects bad saved values, duplicates, missing users, and dangling connections", () => {
    const p = makeProject();
    expect(() =>
      parseProject({ ...p, workload: { ...p.workload, users: -1 } }),
    ).toThrow();
    expect(() =>
      parseProject({ ...p, nodes: [...p.nodes, p.nodes[1]] }),
    ).toThrow();
    expect(() => parseProject({ ...p, nodes: p.nodes.slice(1) })).toThrow();
    expect(() =>
      parseProject({ ...p, edges: [{ source: "users", target: "missing" }] }),
    ).toThrow();
    expect(() => parseProject(null)).toThrow();
  });
  it("rejects missing, negative, and nonfinite pricing fields", () => {
    expect(() => parseRates({ ...rates, s3: {} })).toThrow();
    expect(() =>
      parseRates({ ...rates, s3: { ...rates.s3, storage: -1 } }),
    ).toThrow();
    expect(() =>
      parseRates({ ...rates, s3: { ...rates.s3, storage: Infinity } }),
    ).toThrow();
    expect(() =>
      parseRates({
        ...rates,
        sources: [{ name: "bad", url: "javascript:alert(1)" }],
      }),
    ).toThrow();
  });
});
