import { ViewportPortal } from "@xyflow/react";
import { providerGroups, flattenGroups } from "./provider-groups";
import type { StackNode } from "./model";
import type { GroupVisibility } from "./provider-groups";

export default function ProviderRegions({ nodes, visible }: { nodes: StackNode[]; visible: GroupVisibility }) {
  return (
    <ViewportPortal>
      <svg
        className="provider-regions"
        aria-label="Provider, region, VPC and availability-zone boundaries"
        width="1"
        height="1"
      >
        <title>
          Provider groups are visual boundaries; route settings determine
          transfer charges.
        </title>
        {flattenGroups(providerGroups(nodes, visible)).filter((g) => visible[g.level]).map((g) => (
          <g key={g.id} data-provider={g.provider} data-level={g.level}>
            <rect
              x={g.x}
              y={g.y}
              width={g.width}
              height={g.height}
              rx={g.level === "provider" ? 22 : 12}
              fill={g.tint}
              fillOpacity={g.level === "provider" ? 0.4 : 0.15}
              stroke={g.color}
              strokeWidth={g.level === "provider" ? 1.5 : 1}
              strokeDasharray={
                g.level === "zone"
                  ? "2 4"
                  : g.level === "network"
                    ? undefined
                    : "8 5"
              }
            />
            <text x={g.x + 18} y={g.y + 27} fill={g.color}>
              {g.label} · {g.members.length}{" "}
              {g.members.length === 1 ? "service" : "services"}
            </text>
          </g>
        ))}
      </svg>
    </ViewportPortal>
  );
}
