import type { StackNode } from "../../models/model";

import { avoidServiceOverlaps, replicaPrimary } from "./canvas-layout";

export function lineUp(nodes: StackNode[], axis: "x" | "y", stackReplicas: boolean) {
  const selected = nodes.filter(n => n.selected).sort((a,b) => a.position[axis] - b.position[axis]);
  if (selected.length < 2) throw Error("Ctrl/Cmd-click at least two nodes first.");
  if (stackReplicas && selected.some(n => replicaPrimary(n, nodes) || n.data.database?.role === "writer" &&
      nodes.some(other => replicaPrimary(other, nodes)?.id === n.id)))
    throw Error("Turn off replica stacking before aligning a database family.");
  const cross = axis === "x" ? "y" : "x";
  const anchor = Math.min(...selected.map(n => n.position[cross]));
  const size = (node: StackNode) => axis === "x" ? node.measured?.width ?? node.width ?? 222
    : Math.max(130, node.measured?.height ?? node.height ?? 170);
  let cursor = selected[0].position[axis];
  const prior = selected.slice(0, -1);
  const gap = Math.max(24, (selected[selected.length - 1].position[axis] - cursor -
    prior.reduce((sum, node) => sum + size(node), 0)) / prior.length);
  const positions = new Map(selected.map(node => {
    const position = { ...node.position, [axis]: cursor, [cross]: anchor };
    cursor += size(node) + gap;
    return [node.id, position] as const;
  }));
  const aligned = nodes.map(n => ({ ...n, position: positions.get(n.id) ?? n.position }));
  const checked = avoidServiceOverlaps(aligned, new Set(positions.keys()), nodes, stackReplicas);
  if (checked.some((n,i) => n.position !== aligned[i].position))
    throw Error("This alignment would overlap another node or leave the canvas. Move the selection to a clear area.");
  return aligned;
}

export function editGroup(nodes: StackNode[], action: "group" | "ungroup" | "select") {
  const selected = nodes.filter((n) => n.selected);
  if (!selected.length || (action === "group" && selected.length < 2)) return nodes;
  const groups = new Set(selected.map((n) => n.data.group).filter(Boolean));
  if (action === "select")
    return nodes.map((n) => groups.has(n.data.group) ? { ...n, selected: true } : n);
  const used = new Set(nodes.map((n) => n.data.group));
  let group = 1;
  while (used.has(group)) group++;
  return nodes.map((n) => {
    if (action === "group" ? !n.selected : !groups.has(n.data.group)) return n;
    const data = { ...n.data };
    if (action === "group") data.group = group;
    else delete data.group;
    return { ...n, data };
  });
}
