import { money } from "../format";
import { Direction, Pattern, type ValueOf } from "../../config/values";
import type { RouteEstimate } from "../pricing/network";

export const ingressColors = {
  paid: "#b36a26",
  free: "#218779",
  unknown: "#9194a3",
};
export type ActivityPattern =
  | ValueOf<typeof Direction>
  | ValueOf<typeof Pattern>;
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
): ActivityPattern {
  if (route?.forwardGB)
    return route.returnGB ? Pattern.both : Direction.forward;
  return route?.returnGB ? Direction.return : Pattern.idle;
}
export function activitySegments(pattern: ActivityPattern): [number, number][] {
  switch (pattern) {
    case Pattern.both:
      return [
        [0, 1],
        [1, 0],
      ];
    case Direction.forward:
      return [[0, 1]];
    case Direction.return:
      return [[1, 0]];
    case Pattern.idle:
      return [];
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
