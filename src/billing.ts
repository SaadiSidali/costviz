import { planOf, profileOf, services } from "./catalog";
import type { UnitRates } from "./catalog";
import type { Rates, StackNode } from "./model";

export function unitRates(
  node: StackNode,
  snapshot: Rates,
): Partial<UnitRates> {
  const p = profileOf(node),
    plan = planOf(node.data.kind, p),
    c = node.data.config;
  let base: Partial<UnitRates> = plan?.rates ?? {};
  if (plan?.legacy) {
    switch (node.data.kind) {
      case "s3":
        base = {
          storage: snapshot.s3.storage,
          read: snapshot.s3.getPerMillion,
          write: snapshot.s3.putPerMillion,
          egress: 0.09,
          freeEgress: snapshot.s3.freeEgressGB,
        };
        break;
      case "r2":
        base = {
          storage: snapshot.r2.storage,
          read: snapshot.r2.readPerMillion,
          write: snapshot.r2.writePerMillion,
          freeStorage: snapshot.r2.freeStorageGB,
          freeReads: snapshot.r2.freeReads,
          freeWrites: snapshot.r2.freeWrites,
          egress: 0,
        };
        break;
      case "cloudfront":
        base = {
          request: snapshot.cloudfront.httpsPerMillion,
          egress: 0.085,
          freeEgress: snapshot.cloudfront.freeEgressGB,
          freeRequests: snapshot.cloudfront.freeRequests,
        };
        break;
      case "lambda":
        base = {
          request: snapshot.lambda.requestPerMillion,
          gbSecond: snapshot.lambda.gbSecond,
          freeRequests: snapshot.lambda.freeRequests,
          freeGBSeconds: snapshot.lambda.freeGBSeconds,
        };
        break;
      case "workers":
        base = {
          monthly: snapshot.workers.monthly,
          request: snapshot.workers.requestPerMillion,
          cpuSecond: snapshot.workers.cpuMsPerMillion / 1000,
          freeRequests: snapshot.workers.includedRequests,
          freeCpuMs: snapshot.workers.includedCpuMs,
        };
        break;
      case "postgres":
        base = { hourly: c.hourlyRate, storage: c.diskRate };
        break;
      case "eks":
        base = {
          control: snapshot.eks.controlPlaneHourly,
          worker: c.nodeHourly,
          storage: c.diskRate,
        };
        break;
    }
  }
  return { ...base, ...p.rates };
}
export function isPlanning(node: StackNode): boolean {
  const p = profileOf(node),
    plan = planOf(node.data.kind, p);
  return (
    Object.keys(p.rates).length > 0 ||
    (plan?.legacy
      ? ["postgres", "eks"].includes(node.data.kind)
      : !plan?.published) ||
    p.region !==
      {
        AWS: "us-east-1",
        Azure: "eastus",
        "Google Cloud": "us-central1",
        Cloudflare: "global",
        "Custom host": "custom",
      }[p.provider]
  );
}
export function nodeLabel(node: StackNode): string {
  return profileOf(node).label || services[node.data.kind].name;
}
