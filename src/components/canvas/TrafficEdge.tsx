import type { Edge, EdgeProps } from "@xyflow/react";
import { BaseEdge, EdgeLabelRenderer } from "@xyflow/react";
import { useId } from "react";
import { Globe2, LockKeyhole } from "lucide-react";
import { Direction, Pattern } from "../../config/values";
import { flowColors } from "../../config/traffic";
import {
  activitySegments,
  ingressLane,
} from "../../utils/canvas/route-appearance";
import { routePath } from "../../utils/canvas/route-layout";
import type { Point } from "../../utils/canvas/panel-position";
import type { RouteEstimate } from "../../utils/pricing/network";
import type { providerBoundary } from "../../utils/canvas/provider-groups";
import { flowTitle, type TrafficFlow } from "../../utils/canvas/traffic-flow";

export type TrafficData = {
  traffic?: RouteEstimate;
  flow: TrafficFlow;
  points: Point[];
  animateTraffic: boolean;
  onInspect: () => void;
  focused: boolean;
  muted: boolean;
  providerBoundary: ReturnType<typeof providerBoundary>;
  showLabel: boolean;
};
export type TrafficFlowEdge = Edge<TrafficData, "traffic">;
export default function TrafficEdge({
  id,
  data,
  selected,
}: EdgeProps<TrafficFlowEdge>) {
  const marker = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!data || !data.points?.length) return null;
  const { traffic, points, flow, focused, muted } = data;
  const path = routePath(points),
    segments = activitySegments(flow.pattern);
  const idle = flow.pattern === Pattern.idle;
  const color = idle
    ? flowColors.idle
    : flow.internet
      ? flowColors.internet
      : flowColors.private;
  const label = [
    flowTitle(flow),
    data.providerBoundary.description,
    ingressLane(traffic, Direction.forward).description,
    ingressLane(traffic, Direction.return).description,
  ].join(". ");
  const length = points
    .slice(1)
    .reduce(
      (sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y),
      0,
    );
  const seconds = Math.min(8, Math.max(1.7, length / 85));
  const count = Math.min(16, Math.ceil(length / 190));
  const mid = Math.floor(points.length / 2);
  const anchor = {
    x: (points[mid].x + points[Math.max(0, mid - 1)].x) / 2,
    y: (points[mid].y + points[Math.max(0, mid - 1)].y) / 2,
  };
  return (
    <>
      <g
        className="traffic-connection"
        opacity={muted ? 0.12 : 1}
        data-activity={flow.pattern}
      >
        <title>{label}</title>
        <defs>
          {segments.map(([from]) => (
            <marker
              key={from}
              id={marker + from}
              markerUnits="userSpaceOnUse"
              viewBox="0 0 14 14"
              markerWidth="15"
              markerHeight="15"
              refX="13"
              refY="7"
              orient="auto-start-reverse"
            >
              <path
                d="M1 1 L13 7 L1 13 L4 7 Z"
                fill={from ? flowColors.return : flowColors.forward}
                stroke="white"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </marker>
          ))}
        </defs>
        <path
          d={path}
          fill="none"
          stroke="white"
          strokeWidth={focused ? 10 : 7}
          pointerEvents="none"
        />
        <BaseEdge
          id={id}
          path={path}
          interactionWidth={22}
          style={{
            stroke: color,
            strokeWidth: focused || selected ? 4 : 2.6,
            strokeDasharray: idle ? "3 6" : undefined,
            strokeLinecap: "round",
          }}
        />
        <path
          d={path}
          fill="none"
          stroke="transparent"
          pointerEvents="none"
          markerStart={flow.back ? `url(#${marker}1)` : undefined}
          markerEnd={flow.forward ? `url(#${marker}0)` : undefined}
        />
        {data.animateTraffic &&
          !muted &&
          segments.flatMap(([from, to]) =>
            Array.from({ length: count }, (_, i) => (
              <g
                className="connection-packet"
                key={from + "-" + i}
                pointerEvents="none"
              >
                <animateMotion
                  path={path}
                  rotate="auto"
                  dur={seconds + "s"}
                  begin={(-seconds * (i + from * 0.5)) / count + "s"}
                  repeatCount="indefinite"
                  keyPoints={from + ";" + to}
                  keyTimes="0;1"
                  calcMode="linear"
                />
                <path
                  d="M-5 -4 L3 0 L-5 4"
                  transform={`translate(0 ${segments.length > 1 ? (from ? 3 : -3) : 0}) rotate(${from * 180})`}
                  fill="none"
                  stroke={from ? flowColors.return : flowColors.forward}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )),
          )}
      </g>
      {data.showLabel && focused && (
        <EdgeLabelRenderer>
          <span
            className="route-tag nodrag nopan"
            style={{ left: anchor.x, top: anchor.y }}
            aria-hidden="true"
          >
            {flow.internet ? <Globe2 size={14} /> : <LockKeyhole size={14} />}{" "}
            {flow.internet ? "Internet" : "Private"}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
