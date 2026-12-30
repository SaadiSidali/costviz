import { ViewportPortal } from "@xyflow/react";
import { providerGroups } from "./provider-groups";
import type { StackNode } from "./model";

export default function ProviderRegions({ nodes }: { nodes: StackNode[] }) {
  return (
    <ViewportPortal>
      <svg
        className="provider-regions"
        aria-label="Provider boundaries"
        width="1"
        height="1"
      >
        <title>
          Provider groups are visual boundaries; route settings determine
          transfer charges.
        </title>
        {providerGroups(nodes).map((g) => (
          <g key={g.provider} data-provider={g.provider}>
            <rect
              x={g.x}
              y={g.y}
              width={g.width}
              height={g.height}
              rx={22}
              fill={g.tint}
              fillOpacity={0.55}
              stroke={g.color}
              strokeWidth={1.5}
              strokeDasharray="8 5"
            />
            <text x={g.x + 18} y={g.y + 27} fill={g.color}>
              {g.provider} · {g.members.length}{" "}
              {g.members.length === 1 ? "service" : "services"}
            </text>
          </g>
        ))}
      </svg>
    </ViewportPortal>
  );
}
