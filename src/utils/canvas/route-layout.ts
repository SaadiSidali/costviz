import type { Edge } from "@xyflow/react";
import type { StackNode } from "../../models/model";
import type { Point } from "./panel-position";

type Box = { x: number; y: number; w: number; h: number };
type Port = {
  edge: string;
  other: number;
  side: "left" | "right" | "top" | "bottom";
};
const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const clearance = 10;
const distance = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Ports on a shared side follow the order of their neighbours.
function endpoint(b: Box, ports: Port[], id: string) {
  const index = ports.findIndex((p) => p.edge === id);
  const { side } = ports[index];
  const vertical = side === "top" || side === "bottom";
  const span = vertical ? b.w : b.h;
  const offset =
    (index - (ports.length - 1) / 2) *
    Math.min(25, (span - 36) / Math.max(1, ports.length - 1));
  const sign = side === "left" || side === "top" ? -1 : 1;
  const c = center(b);
  const at = (gap: number) =>
    vertical
      ? { x: c.x + offset, y: c.y + sign * (b.h / 2 + gap) }
      : { x: c.x + sign * (b.w / 2 + gap), y: c.y + offset };
  return [at(4), at(clearance)] as const;
}

function simplify(points: Point[]) {
  const out: Point[] = [];
  for (const p of points) {
    const b = out.at(-1),
      a = out.at(-2);
    if (b && distance(b, p) < 0.01) continue;
    if (
      a &&
      b &&
      ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))
    )
      out.pop();
    out.push(p);
  }
  return out;
}

export function layoutRoutes(nodes: StackNode[], edges: Edge[]) {
  const boxes = new Map(
    nodes.map((n) => [
      n.id,
      {
        ...n.position,
        w: n.measured?.width ?? 222,
        h: n.measured?.height ?? 154,
      },
    ]),
  );
  const ports = new Map<string, Port[]>();
  const paths = new Map<string, Point[]>();
  function register(id: string, other: string, edge: string) {
    const b = boxes.get(id)!,
      target = boxes.get(other)!;
    const a = center(b),
      z = center(target);
    const horizontal =
      Math.abs(z.x - a.x) >= (b.w + target.w) / 2 + 2 * clearance;
    const side = horizontal
      ? a.x < z.x
        ? "right"
        : "left"
      : a.y < z.y
        ? "bottom"
        : "top";
    const group = ports.get(id) ?? [];
    group.push({ edge, side, other: horizontal ? z.y : z.x });
    ports.set(id, group);
  }
  for (const e of edges) {
    register(e.source, e.target, e.id);
    register(e.target, e.source, e.id);
  }
  const port = (id: string, edge: string) => {
    const group = ports.get(id)!;
    const side = group.find((p) => p.edge === edge)!.side;
    return endpoint(
      boxes.get(id)!,
      group.filter((p) => p.side === side).sort((a, b) => a.other - b.other),
      edge,
    );
  };
  // Score clear corridors first, then bends, length and reuse of the same track.
  const used = new Map<string, [number, number][]>();
  function cost(a: Point, b: Point, record = false) {
    const vertical = a.x === b.x;
    const line = vertical ? a.x : a.y;
    const key = (vertical ? "v" : "h") + Math.round(line);
    const lo = vertical ? Math.min(a.y, b.y) : Math.min(a.x, b.x),
      hi = lo + distance(a, b);
    if (record) {
      const spans = used.get(key) ?? [];
      spans.push([lo, hi]);
      used.set(key, spans);
      return 0;
    }
    let score = hi - lo;
    for (const rect of boxes.values()) {
      const [x, y, w, h] = vertical
        ? [rect.x, rect.y, rect.w, rect.h]
        : [rect.y, rect.x, rect.h, rect.w];
      if (line > x - 7 && line < x + w + 7 && hi > y - 7 && lo < y + h + 7)
        score += 1e6;
    }
    for (const [start, end] of used.get(key) ?? [])
      if (hi > start && lo < end)
        score += 400 + Math.min(end, hi) - Math.max(start, lo);
    return score;
  }
  for (const e of edges) {
    const [start, a] = port(e.source, e.id),
      [end, b] = port(e.target, e.id);
    let best: Point[] = [],
      bestScore = Infinity;
    function consider(...via: Point[]) {
      const points = simplify([a, ...via, b]);
      let score = points.length * 12;
      for (let i = 1; i < points.length && score < bestScore; i++)
        score += cost(points[i - 1], points[i]);
      if (score < bestScore) {
        bestScore = score;
        best = points;
      }
    }
    const across = (x: number) => consider({ x, y: a.y }, { x, y: b.y });
    const along = (y: number) => consider({ x: a.x, y }, { x: b.x, y });
    const midX = (a.x + b.x) / 2,
      midY = (a.y + b.y) / 2;
    if (start.y === a.y) across(midX);
    else along(midY);
    const direct = distance(a, b) + 48;
    if (bestScore > direct) {
      for (const shift of [0, -12, 12, -24, 24]) {
        across(midX + shift);
        along(midY + shift);
      }
    }
    if (bestScore > direct + 200) {
      const rows = new Set<number>(),
        columns = new Set<number>();
      for (const r of boxes.values()) {
        rows.add(r.y - clearance).add(r.y + r.h + clearance);
        columns.add(r.x - clearance).add(r.x + r.w + clearance);
      }
      for (const y of rows) along(y);
      for (const x of columns) across(x);
    }
    const points = simplify([start, ...best, end]);
    for (let i = 1; i < points.length; i++)
      cost(points[i - 1], points[i], true);
    paths.set(e.id, points);
  }
  return paths;
}

export function routePath(points: Point[]) {
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i],
      a = points[i - 1],
      b = points[i + 1];
    const radius = Math.min(22, distance(a, p) / 2, distance(b, p) / 2);
    const toward = (q: Point) =>
      `${p.x + Math.sign(q.x - p.x) * radius},${p.y + Math.sign(q.y - p.y) * radius}`;
    d += ` L${toward(a)} Q${p.x},${p.y} ${toward(b)}`;
  }
  const last = points.at(-1)!;
  return d + ` L${last.x},${last.y}`;
}
