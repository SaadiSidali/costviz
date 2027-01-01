import {
  planOf,
  profileOf,
  services,
  regions,
  defaultHostResources,
} from "../../config/catalog";
import type { UnitRates } from "../../config/catalog";
import type { Rates, StackNode } from "../../models/model";
import { canonicalZone, zoneChoices } from "../locations";

export function unitRates(
  node: StackNode,
  snapshot: Rates,
  inputTokens?: number,
): Partial<UnitRates> {
  const p = profileOf(node),
    plan = planOf(node.data.kind, p),
    c = node.data.config;
  let base: Partial<UnitRates> =
    plan?.references?.[p.region]?.rates ?? plan?.rates ?? {};
  if (
    plan?.llm?.longContext &&
    inputTokens !== undefined &&
    inputTokens >= plan.llm.longContext.fromInputTokens
  )
    base = { ...base, ...plan.llm.longContext.rates };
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
export function hostSizing(node: StackNode) {
  const p = profileOf(node),
    plan = planOf(node.data.kind, p);
  const reference = plan.resources ?? defaultHostResources;
  const c = node.data.config;
  const bundledDisk =
    !!reference.diskGB && (p.rates.storage ?? plan.rates.storage ?? 0) === 0;
  // shortcut: proportional capacity is a planning budget; replace with SKU matching when a live price catalogue is available.
  const multiplier = Math.max(
    1,
    c.vcpu / reference.vcpu,
    c.ramGB / reference.ramGB,
    bundledDisk ? c.diskGB / reference.diskGB! : 1,
  );
  return { reference, multiplier, bundledDisk };
}
export function isPlanning(node: StackNode): boolean {
  const p = profileOf(node),
    plan = planOf(node.data.kind, p);
  if (
    services[node.data.kind].billing === "llm" &&
    (["document", "vision", "image"].includes(
      p.aiTask ??
        (plan.rates.imageOutputToken !== undefined ? "image" : "chat"),
    ) ||
      node.data.config.aiOverheadPercent > 0 ||
      (node.data.config.aiSearches > 0 && plan.rates.aiSearch === undefined))
  )
    return true;
  return (
    Object.keys(p.rates).length > 0 ||
    (["AWS", "Azure", "Google Cloud"].includes(p.provider) &&
      !zoneChoices(p.provider, p.region).some(
        (z) => z.value === canonicalZone(p),
      )) ||
    (!!plan?.haIncluded &&
      !!p.standbyZone &&
      canonicalZone({ ...p, zone: p.standbyZone }) === canonicalZone(p)) ||
    (services[node.data.kind].billing === "host" &&
      hostSizing(node).multiplier > 1) ||
    (!!plan?.references &&
      (!plan.references[p.region] ||
        plan.references[p.region].effective > plan.references[p.region].checkedAt ||
        (services[node.data.kind].billing === "host" && !plan.resources))) ||
    (plan?.legacy
      ? ["postgres", "eks"].includes(node.data.kind)
      : !plan?.published) ||
    (!plan?.references && p.region !== regions[p.provider][0])
  );
}
export function priceReview(node: StackNode, rates: Rates, today: Date) {
  const profile = profileOf(node);
  const plan = planOf(node.data.kind, profile);
  const reference = plan.references?.[profile.region];
  const override = Object.keys(profile.rates).length > 0;
  const manualHost = plan.legacy && node.data.kind === "postgres";
  const checked = node.data.kind === "r2" && plan.legacy
    ? services.r2.plans.find((p) => p.id === "standard-2027")?.references?.global?.checkedAt
    : plan.legacy
    ? manualHost ? undefined : rates.checkedAt
    : reference?.checkedAt ?? plan.llm?.checkedAt;
  const days = checked ? Math.floor((today.getTime() - Date.parse(checked)) / 86400000) : NaN;
  const age = !Number.isFinite(days) || days < 0 ? undefined : days;
  return {
    status: manualHost ? "Project host rates" : override ? "Custom rates" : isPlanning(node) ? "Planning estimate" : "Published base",
    source: reference?.source ?? plan.llm?.source ?? services[node.data.kind].source,
    checked, age,
    review: override || age === undefined || age >= 90 || isPlanning(node),
  };
}

export function nodeLabel(node: StackNode): string {
  return profileOf(node).label || services[node.data.kind].name;
}
