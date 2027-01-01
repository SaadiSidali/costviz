import { profileOf, providerColors } from "../../config/catalog";
import type { Provider } from "../../config/catalog";
import type { StackNode } from "../../models/model";
import type { Edge } from "@xyflow/react";
import { canonicalZone } from "../locations";
import { isInternetRoute, routeOf } from "../pricing/network";

export type InfrastructureGroup = {
  id: string;
  level: "provider" | "region" | "network" | "zone";
  label: string;
  provider: Provider;
  members: StackNode[];
  children: InfrastructureGroup[];
  color: string;
  tint: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
const levels = ["provider", "region", "network", "zone"] as const;
export type GroupVisibility = Record<(typeof levels)[number], boolean>;
export const allGroupLevels: GroupVisibility = { provider: true, region: true, network: true, zone: true };
const globalServices = ["cloudfront", "frontdoor", "cloudcdn", "cfcdn"];
function placement(n: StackNode) {
  const p = profileOf(n);
  return p.region === "global" ||
    p.provider === "Cloudflare" ||
    globalServices.includes(n.data.kind)
    ? "provider-managed"
    : canonicalZone(p) || "unspecified";
}
export function providerGroups(nodes: StackNode[], visible: GroupVisibility = allGroupLevels): InfrastructureGroup[] {
  const visibleChildren = (groups: InfrastructureGroup[]): InfrastructureGroup[] =>
    groups.flatMap((g) => visible[g.level] ? [g] : visibleChildren(g.children));
  function group(
    members: StackNode[],
    depth: number,
    path: string[],
  ): InfrastructureGroup[] {
    const buckets = new Map<string, StackNode[]>();
    for (const n of members) {
      const p = profileOf(n),
        network = globalServices.includes(n.data.kind) ? "" : p.network,
        key = [p.provider, p.region, network, placement(n)][depth];
      buckets.set(key, [...(buckets.get(key) ?? []), n]);
    }
    return [...buckets].map(([key, members]) => {
      const p = profileOf(members[0]),
        level = levels[depth],
        children = depth < 3 ? group(members, depth + 1, [...path, key]) : [];
      const shown = visibleChildren(children);
      const boxes = shown.length
        ? shown
        : members.map((n) => ({
            x: n.position.x,
            y: n.position.y,
            width: n.measured?.width ?? 222,
            height: n.measured?.height ?? 170,
          }));
      const x = Math.min(...boxes.map((b) => b.x)) - 24,
        y = Math.min(...boxes.map((b) => b.y)) - 48;
      const networkName =
        p.provider === "Azure"
          ? "VNet"
          : ["AWS", "Google Cloud"].includes(p.provider)
            ? "VPC"
            : "Network";
      const label =
        level === "provider"
          ? key
          : level === "region"
            ? key === "global"
              ? "Global / provider-managed"
              : `Region · ${key}`
            : level === "network"
              ? key
                ? `${networkName} · ${key}`
                : "Public / managed / unassigned"
              : key === "provider-managed"
                ? "Provider-managed placement"
                : key === "unspecified" ||
                    (["Hetzner", "Contabo"].includes(p.provider) && key === "a")
                  ? "No AZ selected"
                  : `${["AWS", "Azure", "Google Cloud"].includes(p.provider) ? "AZ" : "Failure domain"} · ${key}`;
      return {
        id: JSON.stringify([...path, key]),
        level,
        label,
        provider: p.provider,
        members,
        children,
        color: providerColors[p.provider][0],
        tint: providerColors[p.provider][1],
        x,
        y,
        width: Math.max(...boxes.map((b) => b.x + b.width)) - x + 24,
        height: Math.max(...boxes.map((b) => b.y + b.height)) - y + 24,
      };
    });
  }
  return group(
    nodes.filter((n) => n.data.kind !== "users"),
    0,
    [],
  );
}
export function flattenGroups(
  groups: InfrastructureGroup[],
): InfrastructureGroup[] {
  return groups.flatMap((g) => [g, ...flattenGroups(g.children)]);
}
export function providerBoundary(nodes: StackNode[], edge: Edge) {
  const config = routeOf(edge),
    via = config.via;
  const ids = [
    edge.source,
    ...(via && via !== edge.source && via !== edge.target ? [via] : []),
    edge.target,
  ];
  const route = ids
    .map((id) => nodes.find((n) => n.id === id))
    .filter((n): n is StackNode => !!n);
  const path = route
    .map((n) =>
      n.data.kind === "users" ? "Internet / audience" : profileOf(n).provider,
    )
    .filter((p, i, a) => i === 0 || p !== a[i - 1]);
  const legs = route.slice(1).map((to, i) => ({ from: route[i], to }));
  const internet = legs.some(({ from, to }) =>
    isInternetRoute(from, to, config.mode),
  );
  const regional = legs.filter(
    ({ from, to }) =>
      from.data.kind !== "users" &&
      to.data.kind !== "users" &&
      profileOf(from).provider === profileOf(to).provider,
  );
  const crossRegion = regional.some(
    ({ from, to }) =>
      profileOf(from).region !== profileOf(to).region &&
      profileOf(from).region !== "global" &&
      profileOf(to).region !== "global",
  );
  const knownAZ = (n: StackNode) =>
    ["AWS", "Azure", "Google Cloud"].includes(profileOf(n).provider) &&
    !["provider-managed", "unspecified"].includes(placement(n));
  const crossZone = regional.some(
    ({ from, to }) =>
      profileOf(from).region === profileOf(to).region &&
      knownAZ(from) &&
      knownAZ(to) &&
      placement(from) !== placement(to),
  );
  const crossNetwork = regional.some(
    ({ from, to }) => profileOf(from).network !== profileOf(to).network,
  );
  const crosses = path.some(
    (p, i) =>
      i > 0 &&
      p !== path[i - 1] &&
      p !== "Internet / audience" &&
      path[i - 1] !== "Internet / audience",
  );
  const sameAZ =
    !crosses &&
    !crossRegion &&
    !crossZone &&
    !crossNetwork &&
    regional.length > 0 &&
    regional.every(({ from, to }) => knownAZ(from) && knownAZ(to));
  const trafficLabel = [
    internet ? "Internet" : "Private",
    crosses ? "cross-provider" : "",
    crossRegion ? "cross-region" : "",
    crossZone ? "cross-AZ" : "",
    crossNetwork ? "cross-network" : "",
    sameAZ ? "same AZ" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const detail = route
    .map((n) => {
      if (n.data.kind === "users") return "Internet / audience";
      const p = profileOf(n);
      return `${p.provider} / ${p.region} / ${p.network || "public / unassigned"} / ${placement(n)}`;
    })
    .join(" → ");
  return {
    path: path.join(" → "),
    crosses,
    external: path.includes("Internet / audience"),
    internet,
    crossRegion,
    crossZone,
    crossNetwork,
    trafficLabel,
    description: `${trafficLabel}. ${detail}. ${config.mode === "private" ? "Private connectivity is explicitly assumed; configure and verify the required peering, VPN or private endpoint. " : ""}Placement and route settings are planning assumptions, not verified connectivity or a transfer waiver.`,
  };
}

export function arrangeProviders(nodes: StackNode[], visible: GroupVisibility = allGroupLevels): StackNode[] {
  type Layout = {
    width: number;
    height: number;
    positions: { id: string; x: number; y: number }[];
  };
  function pack(
    items: Layout[],
    gap: number,
    columns = Math.max(1, Math.ceil(Math.sqrt(items.length))),
  ): Layout {
    if (!items.length) return { width: 0, height: 0, positions: [] };
    const positions: Layout["positions"] = [];
    let width = 0,
      y = 0;
    for (let i = 0; i < items.length; i += columns) {
      const row = items.slice(i, i + columns);
      let x = 0;
      for (const item of row) {
        positions.push(
          ...item.positions.map((p) => ({ id: p.id, x: p.x + x, y: p.y + y })),
        );
        x += item.width + gap;
      }
      width = Math.max(width, x - gap);
      y += Math.max(...row.map((item) => item.height)) + gap;
    }
    return { width, height: y - gap, positions };
  }
  function layout(g: InfrastructureGroup): Layout {
    const content = pack(
      g.children.length
        ? g.children.map(layout)
        : g.members.map((n) => ({
            width: n.measured?.width ?? 222,
            height: n.measured?.height ?? 170,
            positions: [{ id: n.id, x: 0, y: 0 }],
          })),
      55,
      g.level === "provider" || g.level === "network" ? 1 : undefined,
    );
    if (!visible[g.level]) return content;
    return {
      width: content.width + 48,
      height: content.height + 72,
      positions: content.positions.map((p) => ({
        ...p,
        x: p.x + 24,
        y: p.y + 48,
      })),
    };
  }
  const packed = pack(providerGroups(nodes).map(layout), 100);
  const positions = new Map(
    packed.positions.map((p) => [p.id, { x: p.x + 340, y: p.y + 100 }]),
  );
  return nodes.map((n) => ({
    ...n,
    position:
      n.data.kind === "users"
        ? { x: 0, y: 100 }
        : (positions.get(n.id) ?? n.position),
  }));
}
