import type { Edge, EdgeProps } from "@xyflow/react";
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from "@xyflow/react";
import { useId } from "react";
import { Direction, Pattern } from "../../config/values";
import type { BidirectionalPattern } from "../../utils/canvas/route-appearance";
import {
  activityPattern,
  activitySegments,
  connectionAppearance,
  ingressLane,
} from "../../utils/canvas/route-appearance";
import { compact, money } from "../../utils/format";
import type { RouteEstimate } from "../../utils/pricing/network";

import type { providerBoundary } from "../../utils/canvas/provider-groups";

export type TrafficData = {
  traffic?: RouteEstimate;
  animateTraffic?: boolean;
  onInspect?: () => void;
  connectionName?: string;
  twoWayPattern?: BidirectionalPattern;
  providerBoundary?: ReturnType<typeof providerBoundary>;
  showLabel?: boolean;
} & Record<string, unknown>;
export type TrafficFlowEdge = Edge<TrafficData, "traffic">;
export default function TrafficEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<TrafficFlowEdge>) {
  const marker = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 16,
  });
  const route = data?.traffic;
  const appearance = connectionAppearance(route);
  const pattern = activityPattern(route, data?.twoWayPattern);
  const twoWay = pattern === Pattern.meet || pattern === Pattern.split;
  return (
    <>
      <g
        className={`traffic-connection ingress-${appearance.status}`}
        data-activity={pattern}
      >
        <title>
          {data?.connectionName}: {appearance.label}
        </title>
        <defs>
          <marker
            id={marker}
            viewBox="0 0 8 8"
            markerWidth="5"
            markerHeight="5"
            refX="7"
            refY="4"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L8,4 L0,8 Z" fill={appearance.color} />
          </marker>
        </defs>
        <BaseEdge
          id={id}
          path={path}
          interactionWidth={18}
          style={{
            stroke: appearance.color,
            strokeWidth: selected ? 3.6 : 2.6,
            strokeDasharray: appearance.dash,
            strokeLinecap: "round",
          }}
        />
        {route &&
          data?.animateTraffic &&
          activitySegments(pattern).flatMap(([from, to], segment) =>
            [0, 1, 2].map((dot) => {
              const seconds = 5 * Math.abs(to - from);
              return (
                <circle
                  key={`${segment}-${dot}`}
                  className={`connection-packet ${route.internet ? "internet-packet" : "private-packet"}`}
                  r="2.8"
                  fill={route.internet ? "white" : "#bcebdc"}
                  stroke="#576576"
                  strokeWidth="0.6"
                >
                  <animateMotion
                    dur={`${seconds}s`}
                    begin={`${(-dot * seconds) / 3}s`}
                    repeatCount="indefinite"
                    path={path}
                    keyPoints={`${from};${to}`}
                    keyTimes="0;1"
                    calcMode="linear"
                  />
                </circle>
              );
            }),
          )}
        <path
          className="traffic-arrowheads"
          d={path}
          fill="none"
          stroke="transparent"
          strokeWidth={selected ? 3.6 : 2.6}
          pointerEvents="none"
          markerStart={
            pattern === Direction.return || twoWay
              ? `url(#${marker})`
              : undefined
          }
          markerEnd={
            pattern !== Direction.return ? `url(#${marker})` : undefined
          }
        />
      </g>
      {data?.showLabel !== false && (
        <EdgeLabelRenderer>
          <button
            type="button"
            className={`traffic-edge-label nodrag nopan${Math.abs(targetX - sourceX) < 158 ? " compact-route" : ""}`}
            style={{
              transform: `translate(-50%, -100%) translate(${labelX}px,${labelY - 10}px)`,
            }}
            onClick={data?.onInspect}
            title={`${data?.providerBoundary?.description ?? ""}. ${data?.connectionName ?? "Connection"}. ${ingressLane(route, Direction.forward).description} ${ingressLane(route, Direction.return).description}`}
            aria-label={`Configure ${data?.connectionName ?? "connection"}. ${data?.providerBoundary?.description ?? ""}. ${ingressLane(route, Direction.forward).description} ${ingressLane(route, Direction.return).description}`}
          >
            {data?.providerBoundary && (
              <strong
                className={`route-scope ${data.providerBoundary.internet ? "scope-internet" : "scope-private"}`}
              >
                {data.providerBoundary.trafficLabel}
              </strong>
            )}
            {data?.providerBoundary?.crosses && (
              <strong className="provider-crossing">
                {data.providerBoundary.path}
              </strong>
            )}
            <span className={`edge-ingress-${appearance.status}`}>
              {appearance.label}
            </span>
            {!!route?.ingress && (
              <small>
                In{" "}
                {route.ingress >= 1000
                  ? `$${compact(route.ingress)}`
                  : money(route.ingress)}
              </small>
            )}
            {!!route?.egress && (
              <small>
                Out{" "}
                {route.egress >= 1000
                  ? `$${compact(route.egress)}`
                  : money(route.egress)}
              </small>
            )}
            {!!route?.processing && (
              <small>
                Proc{" "}
                {route.processing >= 1000
                  ? `$${compact(route.processing)}`
                  : money(route.processing)}
              </small>
            )}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
