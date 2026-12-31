import { expect, it } from "vitest";
import { stackAlternatives, needsPubSubUsage } from "./stack-alternatives";
import { makeNode, makeProject, parseProject, parseRates, estimate } from "./model";
import { defaultProfile, services, planOf, profileOf } from "./catalog";
import { addDatabaseReplicas, databaseEngine } from "./database";
import { defaultRoute } from "./network";
import { breakdownProblems, architectureVariants, makeBreakdownProject } from "./system-design-templates";
import type { ServiceId } from "./model";
import snapshot from "../public/pricing.json";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Comparison from "./Comparison";
const rates = parseRates(snapshot);
function single(kind: ServiceId) {
  const project = makeProject("blank");
  project.nodes.push(makeNode(kind, { x: 400, y: 100 }, "service"));
  return project;
}
it("detects a queue-only canvas without suggesting storage or unrelated templates", () => {
  const current = single("sqs"), before = JSON.stringify(current);
  const alternatives = stackAlternatives(current, rates);
  expect(alternatives.map((a) => a.targetKind).sort()).toEqual(["cfqueues", "pubsub", "rabbitmq", "servicebus"]);
  expect(alternatives.every((a) => a.sourceId === "service")).toBe(true);
  expect(alternatives.some((a) => a.project.nodes.some((n) => n.data.kind === "s3" || n.data.kind === "r2"))).toBe(false);
  expect(JSON.stringify(current)).toBe(before);
  expect(alternatives.at(-1)?.targetKind).toBe("pubsub");
  expect(alternatives.at(-1)?.incomplete).toBe(true);
});
it("filters only replacement hosting and only the selected service, while retaining the complete stack", () => {
  const p = single("sqs");
  const cache = makeNode("redis", { x: 700, y: 100 }, "cache");
  p.nodes.push(cache);
  const selfHosted = stackAlternatives(p, rates, "service", "self-hosted");
  expect(selfHosted.map((a) => a.targetKind)).toEqual(["rabbitmq"]);
  expect(selfHosted[0].project.nodes.find((n) => n.id === "cache")).toEqual(parseProject(p).nodes.find((n) => n.id === "cache"));
  expect(stackAlternatives(p, rates, "service", "managed").every((a) => a.sourceId === "service" && services[a.targetKind!].management === "managed")).toBe(true);
  expect(stackAlternatives(p, rates, "missing")).toEqual([]);
});
it("omits unknown roles, FIFO migrations and empty stacks instead of guessing equivalence", () => {
  for (const kind of ["kafka", "celery", "neo4j", "cloudfront", "openai", "lucene"] as const)
    expect(stackAlternatives(single(kind), rates), kind).toEqual([]);
  const fifo = single("sqs");
  fifo.nodes[1].data.profile = { ...defaultProfile("sqs"), plan: "fifo" };
  expect(stackAlternatives(fifo, rates)).toEqual([]);
  expect(stackAlternatives(makeProject("blank"), rates)).toEqual([]);
});
it("shows only the current stack when no equivalent is detected, rather than a duplicate or unrelated proposal", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(createElement(Comparison, {
    current: single("neo4j"), rates, resetKey: 0, period: "monthly", onRetry: noop,
    onPeriodChange: noop, onNotice: noop, onDownload: noop, onBuild: noop,
    onFreeTierChange: noop, onAdjustUsage: noop,
  }));
  expect(html.match(/aria-label="Stack [AB]:/g)).toHaveLength(1);
  expect(html).toContain("No matched alternatives");
  expect(html).not.toContain("Cloudflare R2");
  expect(html).not.toContain("Same estimated cost");
});
it("keeps unrelated settings, node identities and traffic while repricing changed provider routes", () => {
  const p = single("sqs");
  p.nodes.push(makeNode("lambda", { x: 600, y: 100 }, "api"));
  p.nodes[1].data.profile = { ...defaultProfile("sqs"), rates: { request: 99 } };
  p.edges.push({ id: "api-service", source: "api", target: "service", data: { route: { ...defaultRoute, forwardGB: 5, returnGB: 2, egressRate: 9 } } });
  const next = stackAlternatives(p, rates, "service").find((a) => a.targetKind === "cfqueues")!;
  expect(next.project.nodes.find((n) => n.id === "api")).toEqual(parseProject(p).nodes.find((n) => n.id === "api"));
  expect(next.project.nodes.find((n) => n.id === "service")!.data.profile!.rates).toEqual({});
  expect(next.project.edges[0].data!.route).toMatchObject({ forwardGB: 5, returnGB: 2 });
  expect(next.project.edges[0].data!.route).not.toHaveProperty("egressRate");
  expect(next.project.workload).toEqual(p.workload);
});
it("switches exclusive S3/CloudFront delivery to direct R2 without deleting other services", () => {
  const p = makeProject("aws"), before = JSON.stringify(p);
  const candidate = stackAlternatives(p, rates, "s3").find((a) => a.targetKind === "r2")!;
  expect(candidate.project.nodes.some((n) => n.data.kind === "cloudfront")).toBe(false);
  expect(candidate.project.nodes.find((n) => n.id === "s3")!.data.kind).toBe("r2");
  expect(candidate.project.edges.some((e) => e.source === "users" && e.target === "s3")).toBe(true);
  for (const id of ["lambda", "postgres"])
    expect(candidate.project.nodes.find((n) => n.id === id)).toEqual(parseProject(p).nodes.find((n) => n.id === id));
  expect(candidate.description).toContain("direct object delivery");
  expect(JSON.stringify(p)).toBe(before);
  const shared = structuredClone(p);
  shared.nodes.push(makeNode("s3", { x: 700, y: 100 }, "second-bucket"));
  shared.edges.push({ id: "cdn-second", source: "cloudfront", target: "second-bucket" });
  expect(stackAlternatives(shared, rates, "s3")).toEqual([]);
});
it("migrates database families as a unit and keeps standby capacity billable", () => {
  const p = single("postgres");
  const family = addDatabaseReplicas(p, "service", "read-replica", 2, ["reader1", "reader2"]);
  const withStandby = addDatabaseReplicas(family, "service", "standby", 1, ["standby"]);
  const managed = stackAlternatives(withStandby, rates, "service").find((a) => a.targetKind === "rds")!;
  expect(managed).toBeDefined();
  expect(managed.project.nodes.some((n) => n.id === "standby")).toBe(false);
  const writer = managed.project.nodes.find((n) => n.id === "service")!;
  expect(planOf(writer.data.kind, profileOf(writer)).haIncluded).toBe(true);
  expect(managed.project.nodes.filter((n) => n.data.kind !== "users").every((n) => databaseEngine(n) === "postgres" && n.data.kind === "rds")).toBe(true);
  expect(new Set(managed.project.nodes.map((n) => profileOf(n).label)).size).toBe(managed.project.nodes.length);
  const selfHosted = stackAlternatives(managed.project, rates, "service", "self-hosted")[0];
  expect(selfHosted.project.nodes.filter((n) => n.data.database?.role === "standby")).toHaveLength(1);
  expect(estimate(selfHosted.project, rates).items.filter((i) => i.total > 0)).toHaveLength(4);
  expect(parseProject(selfHosted.project)).toBeDefined();
});
it("marks missing Pub/Sub throughput across the whole stack and ranks complete totals first", () => {
  const p = single("pubsub");
  expect(needsPubSubUsage(p)).toBe(true);
  expect(stackAlternatives(p, rates).every((a) => a.incomplete)).toBe(true);
  p.edges.push({ id: "bytes", source: "users", target: "service", data: { route: { ...defaultRoute, forwardGB: 12, returnGB: 15 } } });
  expect(needsPubSubUsage(p)).toBe(false);
  expect(stackAlternatives(p, rates).every((a) => !a.incomplete)).toBe(true);
  const complete = stackAlternatives(single("sqs"), rates).filter((a) => !a.incomplete);
  expect(complete.map((a) => a.total)).toEqual(complete.map((a) => a.total).sort((a, b) => a! - b!));
});
it("round-trips every suggested architecture from all 80 starters without modifying its input", () => {
  let count = 0;
  for (const problem of breakdownProblems) for (const variant of architectureVariants) {
    const current = makeBreakdownProject(problem.id, variant.id), before = JSON.stringify(current);
    for (const alt of stackAlternatives(current, rates)) {
      expect(parseProject(alt.project)).toEqual(alt.project);
      expect(alt.total).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(alt.total)).toBe(true);
      count++;
    }
    expect(JSON.stringify(current)).toBe(before);
  }
  expect(count).toBeGreaterThan(500);
});
it("shares the paid Cloudflare base fee and queue allowance without charging them per queue", () => {
  const p = single("cfqueues");
  p.workload = { ...p.workload, users: 1000, requests: 1000, freeTier: false };
  expect(estimate(p, rates).total).toBe(5);
  p.workload.users = 2000;
  expect(estimate(p, rates).total).toBeCloseTo(5.4);
  p.nodes.push(makeNode("cfqueues", { x: 600, y: 100 }, "queue2"));
  expect(estimate(p, rates).total).toBeCloseTo(6.2);
  const worker = makeNode("workers", { x: 800, y: 100 }, "consumer");
  const onlyWorkers = { ...p, nodes: [p.nodes[0], worker] };
  const workerCost = estimate(onlyWorkers, rates).total;
  p.nodes.push(worker);
  expect(estimate(p, rates).total).toBeCloseTo(workerCost + 1.2);
  p.nodes = [p.nodes[0], worker, p.nodes[1], p.nodes[2]];
  expect(estimate(p, rates).total).toBeCloseTo(workerCost + 1.2);
});
