import { it, expect } from "vitest";
import { makeProject, parseProject } from "../models/model";
import { arrangeByFlow } from "../utils/canvas/canvas-layout";
import { editGroup } from "../utils/canvas/selection";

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
