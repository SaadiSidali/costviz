import type { Edge } from "@xyflow/react";
import { Service, isBucket, profileOf, services } from "../../config/catalog";
import { Billing, Direction, Pattern } from "../../config/values";
import type { Project } from "../../models/model";
import { nodeLabel } from "../pricing/billing";
import type { RouteEstimate } from "../pricing/network";
import { activityPattern, type ActivityPattern } from "./route-appearance";
import { compact, dataSize } from "../format";

const transferSize = (gb: number) =>
  gb > 0 && gb < 0.05 ? "< 0.05 GB" : dataSize(gb);
export type TrafficFlow = {
  pattern: ActivityPattern;
  source: string;
  target: string;
  forward: string;
  back: string;
  internet: boolean;
  modeled: boolean;
};

export function trafficFlow(
  project: Project,
  e: Edge,
  route: RouteEstimate | undefined,
  internet: boolean,
): TrafficFlow {
  const from = project.nodes.find((n) => n.id === e.source)!,
    to = project.nodes.find((n) => n.id === e.target)!;
  const source = nodeLabel(from),
    target = nodeLabel(to);
  const flow: TrafficFlow = {
    source,
    target,
    internet,
    pattern: activityPattern(route),
    modeled: false,
    forward: route?.forwardGB ? transferSize(route.forwardGB) : "",
    back: route?.returnGB ? transferSize(route.returnGB) : "",
  };
  if (!route || flow.pattern !== Pattern.idle) return flow;
  // Viewer delivery and API calls are priced independently from additional backend GB.
  const w = project.workload,
    kind = to.data.kind;
  const viewer = from.data.kind === Service.users;
  const origin = from.data.kind === Service.cloudfront && kind === Service.s3;
  if (!viewer && !origin) return flow;
  const viewers = project.nodes.filter(
    (n) => isBucket(n.data.kind) && profileOf(n).viewerDelivery,
  );
  const origins = (id: string) =>
    project.edges.filter(
      (edge) =>
        edge.target === id &&
        project.nodes.some(
          (n) => n.id === edge.source && n.data.kind === Service.cloudfront,
        ),
    );
  let downloads = 0;
  if (origin && profileOf(to).viewerDelivery)
    downloads = (1 - w.cacheHit / 100) / origins(e.target).length;
  else if (viewer && kind === Service.cloudfront) {
    for (const n of viewers.filter((n) => n.data.kind === Service.s3)) {
      const cdns = origins(n.id);
      if (cdns.some((edge) => edge.source === e.target))
        downloads += 1 / cdns.length;
    }
  } else if (
    viewer &&
    isBucket(kind) &&
    profileOf(to).viewerDelivery &&
    !(kind === Service.s3 && origins(to.id).length)
  )
    downloads = 1;
  const reads =
    (w.users * w.downloads * downloads) / Math.max(1, viewers.length);
  if (reads > 0) {
    const gb = (reads * w.fileMB) / 1024;
    return {
      ...flow,
      modeled: true,
      pattern: gb ? Pattern.both : Direction.forward,
      forward: compact(reads) + (origin ? " origin reads" : " requests"),
      back: gb ? transferSize(gb) + " files" : "",
    };
  }
  const api: Billing[] = [Billing.lambda, Billing.serverless, Billing.workers];
  if (
    viewer &&
    api.includes(services[kind].billing) &&
    w.users * w.requests > 0
  )
    return {
      ...flow,
      modeled: true,
      pattern: Pattern.both,
      forward: compact(w.users * w.requests) + " calls",
      back: "Responses · size unknown",
    };
  return flow;
}
export function flowTitle(flow: TrafficFlow) {
  const { source, target, forward, back } = flow;
  return [
    flow.internet ? "Internet" : "Private",
    flow.modeled ? "Workload estimate" : "",
    forward && `${source} → ${target} · ${forward}`,
    back && `${target} → ${source} · ${back}`,
    !forward && !back && `${source} / ${target} · No traffic entered`,
  ]
    .filter(Boolean)
    .join(" · ");
}
