import { it, expect } from "vitest";
import { makeProject, parseProject } from "../models/model";
import { editGroup } from "../utils/canvas/selection";

it("saves groups and selects or dissolves them from a member", () => {
  const p = makeProject("aws");
  p.nodes[1].selected = p.nodes[2].selected = true;
  const grouped = parseProject({ ...p, nodes: editGroup(p.nodes, "group") });
  grouped.nodes[1].selected = true;
  expect(editGroup(grouped.nodes, "select").filter((n) => n.selected)).toHaveLength(2);
  expect(editGroup(grouped.nodes, "ungroup").some((n) => n.data.group)).toBe(false);
  expect(p.nodes[1].data.group).toBeUndefined();
});
