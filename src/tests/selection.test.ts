import { it, expect } from "vitest";
import { makeProject, parseProject } from "../models/model";
import { arrangeByFlow } from "../utils/canvas/canvas-layout";
import { setDragLock, copySelection, pasteSelection, editGroup, lineUp } from "../utils/canvas/selection";

it("spaces selected cards by measured size without moving unrelated cards", () => {
  const nodes = makeProject("aws").nodes.slice(0, 3);
  nodes.forEach((n, i) => {
    n.selected = true;
    n.measured = { width: 100 + i * 20, height: 150 };
    n.position = { x: i * 200, y: 100 - i * 25 };
  });
  const row = lineUp(nodes, "x", true);
  expect(row.map(n => n.position)).toEqual([{ x: 0, y: 50 }, { x: 190, y: 50 }, { x: 400, y: 50 }]);
  expect(lineUp(nodes, "y", false).every(n => n.position.x === 0)).toBe(true);
  expect(nodes[0].position.y).toBe(100);
  nodes[1].selected = false;
  nodes[1].position.x = 0;
  expect(() => lineUp(nodes, "x", false)).toThrow(/overlap/);
});

it("duplicates internal connections and groups without mutating the original or clipboard", () => {
  const p = makeProject("edge");
  for (const node of p.nodes) { node.selected = true; node.data.group = 1; }
  const clip = copySelection(p);
  const next = pasteSelection(p, clip, true);
  expect(next.nodes).toHaveLength(5);
  expect(next.edges).toHaveLength(3);
  expect(next.edges[2]).toMatchObject({ source: next.nodes[3].id, target: next.nodes[4].id });
  expect(next.nodes[3].data.group).toBe(next.nodes[4].data.group);
  expect(next.nodes[3].data.group).not.toBe(1);
  expect(next.nodes.filter(n => n.selected)).toHaveLength(2);
  expect(clip.nodes[0].id).toBe(p.nodes[1].id);
  expect(pasteSelection(next, clip, true).nodes).toHaveLength(7);
});

it("saves drag locks but leaves pasted copies movable", () => {
  const p = makeProject("edge");
  p.nodes[1].selected = true;
  p.nodes = setDragLock(p.nodes, true, true);
  expect(parseProject(p).nodes[1].data.dragLocked).toBe(true);
  expect(pasteSelection(p, copySelection(p), true).nodes[3].data.dragLocked).toBeUndefined();
  expect(parseProject({ ...p, nodes: setDragLock(p.nodes, false, true) }).nodes[1].data.dragLocked).toBeUndefined();
});

it("lays out downstream services even with a cycle", () => {
  const p = makeProject("aws");
  const [a, b, c] = p.nodes;
  p.edges = [[a, b], [b, c], [c, b]].map(([source, target], i) => ({
    id: String(i), source: source.id, target: target.id,
  }));
  const layout = arrangeByFlow(p);
  expect(layout[0].position.x).toBeLessThan(layout[1].position.x);
  expect(layout[1].position.x).toBeLessThan(layout[2].position.x);
});

it("saves groups and selects or dissolves them from a member", () => {
  const p = makeProject("aws");
  p.nodes[1].selected = p.nodes[2].selected = true;
  const grouped = parseProject({ ...p, nodes: editGroup(p.nodes, "group") });
  grouped.nodes[1].selected = true;
  expect(editGroup(grouped.nodes, "select").filter((n) => n.selected)).toHaveLength(2);
  expect(editGroup(grouped.nodes, "ungroup").some((n) => n.data.group)).toBe(false);
  expect(p.nodes[1].data.group).toBeUndefined();
});
