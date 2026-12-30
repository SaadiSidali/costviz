import { profileOf, providerColors } from "./catalog";
import type { Provider } from "./catalog";
import type { StackNode } from "./model";
import type { Edge } from "@xyflow/react";

export function providerGroups(nodes: StackNode[]) {
  const groups = new Map<Provider, StackNode[]>();
  for (const n of nodes) {
    if (n.data.kind === "users") continue;
    const p = profileOf(n).provider;
    groups.set(p, [...(groups.get(p) ?? []), n]);
  }
  return [...groups].map(([provider, members]) => {
    const x = Math.min(...members.map((n) => n.position.x)) - 45,
      y = Math.min(...members.map((n) => n.position.y)) - 70;
    return {
      provider,
      members,
      color: providerColors[provider][0],
      tint: providerColors[provider][1],
      x,
      y,
      width:
        Math.max(
          ...members.map((n) => n.position.x + (n.measured?.width ?? 222)),
        ) -
        x +
        45,
      height:
        Math.max(
          ...members.map((n) => n.position.y + (n.measured?.height ?? 170)),
        ) -
        y +
        45,
    };
  });
}
export function providerBoundary(nodes: StackNode[], edge: Edge) {
  const via = (edge.data?.route as { via?: string } | undefined)?.via;
  const ids = [
    edge.source,
    ...(via && via !== edge.source && via !== edge.target ? [via] : []),
    edge.target,
  ];
  const path = ids
    .map((id) => nodes.find((n) => n.id === id))
    .filter((n): n is StackNode => !!n)
    .map((n) =>
      n.data.kind === "users" ? "Internet / audience" : profileOf(n).provider,
    )
    .filter((p, i, a) => i === 0 || p !== a[i - 1]);
  const external = path.includes("Internet / audience");
  return {
    path: path.join(" → "),
    crosses: path.some(
      (p, i) =>
        i > 0 &&
        p !== path[i - 1] &&
        p !== "Internet / audience" &&
        path[i - 1] !== "Internet / audience",
    ),
    external,
  };
}
export function arrangeProviders(nodes: StackNode[]): StackNode[] {
  const groups = providerGroups(nodes),
    cols = Math.max(1, Math.ceil(Math.sqrt(groups.length)));
  const nodeWidth =
      Math.max(222, ...nodes.map((n) => n.measured?.width ?? 0)) + 85,
    nodeHeight =
      Math.max(170, ...nodes.map((n) => n.measured?.height ?? 0)) + 85;
  const gridSize = Math.max(
    1,
    ...groups.map((g) => Math.ceil(Math.sqrt(g.members.length))),
  );
  const positions = new Map<string, { x: number; y: number }>();
  groups.forEach((g, i) => {
    const columns = Math.ceil(Math.sqrt(g.members.length));
    g.members.forEach((n, j) =>
      positions.set(n.id, {
        x:
          340 +
          (i % cols) * (gridSize * nodeWidth + 160) +
          (j % columns) * nodeWidth,
        y:
          100 +
          Math.floor(i / cols) * (gridSize * nodeHeight + 170) +
          Math.floor(j / columns) * nodeHeight,
      }),
    );
  });
  return nodes.map((n) => ({
    ...n,
    position:
      n.data.kind === "users"
        ? { x: 0, y: 100 }
        : (positions.get(n.id) ?? n.position),
  }));
}
