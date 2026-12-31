import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import snapshot from "../public/pricing.json";
import { services, profileOf } from "./catalog";
import { estimate, parseProject, parseRates, compareStacks } from "./model";
import { architectureVariants, breakdownProblems, breakdownSource, breakdownComparisons, makeBreakdownProject } from "./system-design-templates";
import ProblemTemplates from "./ProblemTemplates";
import { hostSizing, unitRates } from "./billing";

const rates = parseRates(snapshot);
describe("free system design starters", () => {
  it("covers all 16 reviewed free articles and all five deployment variants", () => {
    expect(breakdownProblems.map((p) => p.id)).toEqual([
      "bitly", "dropbox", "gopuff", "ticketmaster", "fb-news-feed", "tinder", "leetcode", "whatsapp",
      "distributed-rate-limiter", "youtube", "fb-live-comments", "top-k", "uber", "web-crawler", "ad-click-aggregator", "fb-post-search",
    ]);
    expect(breakdownComparisons()).toHaveLength(80);
    expect(new Set(breakdownComparisons().map((p) => p.id)).size).toBe(80);
    for (const problem of breakdownProblems) {
      expect(breakdownSource(problem)).toBe(`https://www.hellointerview.com/learn/system-design/problem-breakdowns/${problem.id}`);
      const workload = makeBreakdownProject(problem.id, "vps").workload;
      for (const variant of architectureVariants) {
        const project = makeBreakdownProject(problem.id, variant.id);
        expect(parseProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
        expect(project.workload).toEqual(workload);
        const cost = estimate(project, rates);
        expect(Number.isFinite(cost.total)).toBe(true);
        expect(cost.total).toBeGreaterThan(0);
        expect(cost.items.every((i) => i.total >= 0)).toBe(true);
        const reachable = new Set(["users"]);
        for (let i = 0; i < project.nodes.length; i++)
          for (const edge of project.edges) if (reachable.has(edge.source)) reachable.add(edge.target);
        expect(reachable.size).toBe(project.nodes.length);
      }
    }
  });
  it("bills just one VPS even when databases, cache, proxy and workers are drawn", () => {
    for (const problem of breakdownProblems) {
      const project = makeBreakdownProject(problem.id, "vps");
      const estimateResult = estimate(project, rates);
      expect(project.nodes.filter((n) => n.data.kind === "contabovps")).toHaveLength(1);
      expect(estimateResult.items.filter((i) => i.total > 0).map((i) => i.id)).toEqual(["api"]);
      const host = project.nodes.find((n) => n.id === "api")!;
      expect(hostSizing(host).multiplier).toBe(1);
      expect(estimateResult.total).toBe(unitRates(host, rates).monthly);
      expect(host.data.config.diskGB).toBeGreaterThanOrEqual(project.workload.storageGB + 20 + 20);
      for (const node of project.nodes.filter((n) => n.data.kind !== "users")) {
        expect(profileOf(node).provider).toBe("Contabo");
        expect(profileOf(node).network).toBe("single-vps");
      }
      expect(project.nodes.some((n) => ["s3", "r2", "azureblob", "gcs"].includes(n.data.kind))).toBe(false);
    }
  });
  it("uses managed services within exactly one provider in each cloud alternative", () => {
    for (const [variant, provider] of [["aws", "AWS"], ["azure", "Azure"], ["gcp", "Google Cloud"]] as const)
      for (const problem of breakdownProblems) {
        const project = makeBreakdownProject(problem.id, variant);
        for (const node of project.nodes.filter((n) => n.data.kind !== "users")) {
          expect(profileOf(node).provider).toBe(provider);
          expect(services[node.data.kind].management).toBe("managed");
          expect(profileOf(node).label).not.toContain("shared VPS");
        }
        expect(project.nodes.find((n) => n.id === "api")!.data.config.nodeCount).toBe(2);
        expect(project.nodes.some((n) => n.id === "worker")).toBe(!!problem.worker);
        expect(project.nodes.some((n) => n.id === "objects")).toBe(!!problem.objects);
      }
  });
  it("keeps hybrid databases and files managed while app software shares the VPS", () => {
    const project = makeBreakdownProject("whatsapp", "hybrid");
    expect(project.nodes.find((n) => n.id === "database")!.data.kind).toBe("rds");
    expect(project.nodes.find((n) => n.id === "objects")!.data.kind).toBe("r2");
    expect(estimate(project, rates).items.filter((i) => i.total > 0).map((i) => i.id)).toEqual(["api", "database", "objects"]);
    const route = estimate(project, rates).routes.find((r) => r.id === "api-database")!;
    expect(route.internet).toBe(true);
    expect(route.total).toBeGreaterThan(0);
  });
  it("retains constraints and gives independent editable projects and fair comparison workloads", () => {
    for (const variant of architectureVariants) {
      const project = makeBreakdownProject("fb-post-search", variant.id);
      expect(project.nodes.some((n) => ["elasticsearch", "opensearch", "azuresearch", "solr", "lucene"].includes(n.data.kind))).toBe(false);
      expect(profileOf(project.nodes.find((n) => n.id === "database")!).label).toContain("custom inverted-index");
    }
    expect(breakdownProblems.find((p) => p.id === "leetcode")!.upgrade).toContain("trusted-code demo only");
    expect(breakdownProblems.find((p) => p.id === "top-k")!.design).toContain("exact counts");
    const first = makeBreakdownProject("dropbox", "aws");
    first.nodes[1].data.profile!.label = "Edited";
    first.workload.users = 5000;
    const second = makeBreakdownProject("dropbox", "aws");
    expect(second.nodes[1].data.profile!.label).not.toBe("Edited");
    expect(second.workload.users).toBe(1000);
    const comparison = compareStacks(first, second, second.workload, rates);
    expect(comparison.results[0].estimate.total).toBe(comparison.results[1].estimate.total);
    expect(() => makeBreakdownProject("missing", "vps")).toThrow();
    expect(() => makeBreakdownProject("bitly", "unknown" as "vps")).toThrow();
  });
  it("renders source attribution, three selectable tiers and cost/scale warnings in the existing template UI", () => {
    const html = renderToStaticMarkup(createElement(ProblemTemplates, { selected: undefined, onChoose: () => {}, rates }));
    expect(html.match(/Choose template/g)).toHaveLength(3);
    expect(html).toContain("Read free breakdown");
    expect(html).toContain("Single VPS");
    expect(html).toContain("Hybrid");
    expect(html).toContain("AWS managed");
    expect(html).toContain("$7.70");
    expect(html).toContain("not capacity or availability guarantees");
    const app = readFileSync("src/App.tsx", "utf8");
    expect(app).toContain("nodes: avoidServiceOverlaps(pendingTemplate.nodes");
    expect(readFileSync("src/Comparison.tsx", "utf8")).toContain("stackAlternatives(current, rates");
    expect(readFileSync("src/RichSelect.tsx", "utf8")).toContain('trigger.current?.closest("dialog") ?? document.body');
  });
});
