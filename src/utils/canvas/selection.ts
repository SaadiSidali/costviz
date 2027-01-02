import { parseProject, type Project, type StackNode } from "../../models/model";
import type { RouteConfig } from "../pricing/network";
import { avoidServiceOverlaps, replicaPrimary } from "./canvas-layout";

export type Selection = Pick<Project, "nodes" | "edges">;

export function copySelection(project: Project): Selection {
  const ids = new Set(project.nodes.filter(n => n.selected && n.id !== "users").map(n => n.id));
  if (!ids.size) throw Error("Select services with Ctrl/Cmd-click first.");
  const clean = parseProject(project);
  const nodes = clean.nodes.filter(n => ids.has(n.id));
  const edges = clean.edges.filter(e => ids.has(e.source) && ids.has(e.target));
  if (nodes.some(n => n.data.database?.primaryId && !ids.has(n.data.database.primaryId)))
    throw Error("Include the primary when copying a database replica.");
  for (const edge of edges) {
    const route = edge.data?.route as RouteConfig | undefined;
    if (route?.via && !ids.has(route.via)) throw Error("Include the gateway used by the selected connections.");
  }
  return { nodes, edges };
}

export function pasteSelection(project: Project, selection: Selection, stackReplicas: boolean) {
  const { nodes, edges } = structuredClone(selection);
  const ids = new Map(nodes.map(n => [n.id, "copy-" + crypto.randomUUID()]));
  const used = new Set(project.nodes.map(n => n.data.group));
  const groups = new Map<number, number>();
  let group = 1;
  for (const n of nodes) {
    n.id = ids.get(n.id)!;
    n.selected = true;
    delete n.data.dragLocked;
    n.position.x += n.position.x > 99500 ? -300 : 300;
    const db = n.data.database;
    if (db?.primaryId) db.primaryId = ids.get(db.primaryId)!;
    if (n.data.group) {
      while (used.has(group)) group++;
      if (!groups.has(n.data.group)) groups.set(n.data.group, group++);
      n.data.group = groups.get(n.data.group);
    }
  }
  for (const e of edges) {
    e.source = ids.get(e.source)!;
    e.target = ids.get(e.target)!;
    e.id = e.source + "-" + e.target;
    const route = e.data?.route as RouteConfig | undefined;
    if (route?.via) route.via = ids.get(route.via)!;
  }
  const next = {
    ...project,
    nodes: avoidServiceOverlaps([...project.nodes.map(n => ({ ...n, selected: false })), ...nodes],
      new Set(ids.values()), project.nodes, stackReplicas),
    edges: [...project.edges.map(e => ({ ...e, selected: false })), ...edges],
  };
  parseProject(next);
  return next;
}

export function setDragLock(nodes: StackNode[], locked: boolean, stackReplicas: boolean) {
  const key = (n: StackNode) => stackReplicas ? replicaPrimary(n, nodes)?.id ?? n.id : n.id;
  const roots = new Set(nodes.filter(n => n.selected).map(key));
  if (!roots.size) return nodes;
  return nodes.map(n => roots.has(key(n)) ? { ...n, data: { ...n.data, dragLocked: locked } } : n);
}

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
