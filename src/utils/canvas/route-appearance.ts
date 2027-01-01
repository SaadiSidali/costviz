import { money } from "../format";
import type { Direction, Pattern, ValueOf } from "../../config/values";
import type { RouteEstimate } from "../pricing/network";


export const ingressColors = {
  paid: "#b36a26",
  free: "#218779",
  unknown: "#9194a3",
};
export type BidirectionalPattern = ValueOf<typeof Pattern>;
export type ActivityPattern = ValueOf<typeof Direction> | BidirectionalPattern;
export function connectionAppearance(route: RouteEstimate | undefined) {
  const status = !route
    ? "unknown"
    : route.ingressRate > 0 || route.returnIngressRate > 0
      ? "paid"
      : "free";
  const mixed =
    !!route && route.ingressRate > 0 !== route.returnIngressRate > 0;
  return {
    status,
    color: ingressColors[status],
    dash: status === "paid" ? undefined : status === "free" ? "2 7" : "4 6",
    label:
      status === "unknown"
        ? "Awaiting rates"
        : mixed
          ? "Some paid in"
          : status === "paid"
            ? "Paid ingress"
            : "Free ingress",
  };
}
export function activityPattern(
  route: RouteEstimate | undefined,
  twoWay: BidirectionalPattern = "meet",
): ActivityPattern {
  if (route && route.forwardGB > 0 && route.returnGB > 0) return twoWay;
  return route && route.returnGB > 0 ? "return" : "forward";
}
export function activitySegments(pattern: ActivityPattern): [number, number][] {
  switch (pattern) {
    case "meet":
      return [
        [0, 0.5],
        [1, 0.5],
      ];
    case "split":
      return [
        [0.5, 0],
        [0.5, 1],
      ];
    case "return":
      return [[1, 0]];
    default:
      return [[0, 1]];
  }
}
export function ingressLane(
  route: RouteEstimate | undefined,
  direction: ValueOf<typeof Direction>,
) {
  if (!route)
    return {
      status: "unknown",
      color: ingressColors.unknown,
      label: "Awaiting rates",
      description: "Ingress pricing is unavailable.",
      dash: "4 6",
    };
  const forward = direction === "forward";
  const rate = forward ? route.ingressRate : route.returnIngressRate;
  const cost = forward ? route.forwardIngress : route.returnIngress;
  const outgoing = forward ? route.forwardEgress : route.returnEgress;
  const volume = forward ? route.forwardGB : route.returnGB;
  const paid = rate > 0;
  const rateLabel =
    rate > 0 && rate < 0.000001
      ? `$${rate.toExponential(2)}`
      : `$${rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
  return {
    status: paid ? "paid" : "free",
    color: paid ? ingressColors.paid : ingressColors.free,
    label: `${paid ? (volume ? `Paid in ${cost > 0 && cost < 0.005 ? "< $0.01" : money(cost)}` : "Paid ingress · idle") : "Free ingress"} · Out ${money(outgoing)}`,
    description: `${forward ? "Forward path → destination" : "Return path → source"}: ${paid ? `paid ingress at ${rateLabel}/GB (${money(cost)}/month)` : "free ingress"}; egress ${money(outgoing)}/month. ${route.via ? "Includes gateway legs. " : ""}Processing ${money(route.processing)}/month is separate.`,
    dash: paid ? undefined : "2 7",
  };
}
