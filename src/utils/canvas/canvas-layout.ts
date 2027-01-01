import type { Project, StackNode } from "../../models/model";

export function arrangeByFlow({ nodes, edges }: Project) {
  const queue = nodes.filter((n) => !edges.some((e) => e.target === n.id)).map((n) => n.id);
  const depth = new Map(queue.map((id) => [id, 0]));
  for (const id of queue) {
    for (const edge of edges) {
      if (edge.source !== id || depth.has(edge.target)) continue;
      depth.set(edge.target, depth.get(id)! + 1);
      queue.push(edge.target);
    }
  }
  const orphan = Math.max(0, ...depth.values()) + 1;
  const rows = new Map<number, number>();
  return nodes.map((node) => {
    const column = depth.get(node.id) ?? orphan;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    return { ...node, position: { x: 40 + column * 340, y: 40 + row * 230 } };
  });
}

export function replicaPrimary(node: StackNode, nodes: StackNode[]) {
  const relationship = node.data.database;
  return relationship && relationship.role !== "writer"
    ? nodes.find((n) => n.id === relationship.primaryId && n.data.database?.role === "writer")
    : undefined;
}

// Keep the dragged group at its requested x; find the nearest free vertical slot.
export function avoidServiceOverlaps(
  nodes: StackNode[],
  movedIds: ReadonlySet<string> = new Set(),
  previous: StackNode[] = nodes,
  stackReplicas = true,
): StackNode[] {
  const gap = 24;
  const families = new Map<string, StackNode[]>();
  for (const node of nodes) {
    const root = stackReplicas ? replicaPrimary(node, nodes) : undefined;
    const id = root?.id ?? node.id;
    families.set(id, [...(families.get(id) ?? []), node]);
  }
  const groups = [...families].map(([id, members]) => {
    const root = members.find((n) => n.id === id)!;
    members = [root, ...members.filter((n) => n.id !== id)];
    const moving = members.find((n) => movedIds.has(n.id));
    const old = previous.find((n) => n.id === moving?.id);
    const offset = moving && moving.id !== id && old
      ? { x: moving.position.x - old.position.x, y: moving.position.y - old.position.y }
      : { x: 0, y: 0 };
    const x = Math.max(-100000, Math.min(100000 - (members.length > 1 ? 26 : 0), root.position.x + offset.x));
    const y = root.position.y + offset.y;
    let height = 0, width = 0;
    const positions = members.map((n, i) => {
      const dx = i ? 26 : 0;
      const position = { id: n.id, x: dx, y: height };
      width = Math.max(width, dx + (n.measured?.width ?? n.width ?? 222));
      // Keep enough floor spacing for 3D blocks even when 2D details are hidden.
      height += Math.max(130, n.measured?.height ?? n.height ?? 170) + (members.length > 1 ? 12 : 0);
      return position;
    });
    return { id, x, y, width, height: height - (members.length > 1 ? 12 : 0), positions, moving: !!moving };
  });
  const placed: typeof groups = [];
  const positions = new Map<string, { x: number; y: number }>();
  for (const group of [...groups.filter((g) => !g.moving), ...groups.filter((g) => g.moving)]) {
    const obstacles = placed.filter((p) => group.x < p.x + p.width + gap && group.x + group.width + gap > p.x);
    const candidates = [group.y, -100000, 100000 - group.height, ...obstacles.flatMap((p) => [p.y - group.height - gap, p.y + p.height + gap])]
      .filter((y) => y >= -100000 && y + group.height <= 100000)
      .sort((a, b) => Math.abs(a - group.y) - Math.abs(b - group.y));
    const y = candidates.find((y) => obstacles.every((p) => y + group.height + gap <= p.y || y >= p.y + p.height + gap))!;
    placed.push({ ...group, y });
    for (const member of group.positions)
      positions.set(member.id, { x: group.x + member.x, y: y + member.y });
  }
  return nodes.map((node) => {
    const position = positions.get(node.id)!;
    return position.x === node.position.x && position.y === node.position.y ? node : { ...node, position };
  });
}
