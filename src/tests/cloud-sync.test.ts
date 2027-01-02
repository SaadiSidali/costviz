import { expect, it } from "vitest";
import { makeProject, parseProject } from "../models/model";
import { mergeProjects } from "../store/cloud-sync";

it("merges independent fields, including changes to the same service", () => {
  const base = parseProject(makeProject("edge"));
  const a = structuredClone(base), b = structuredClone(base);
  a.nodes[1].position.x += 15;
  b.nodes[1].data.config.ramGB = 10;
  a.workload.users = 43;
  b.name = "Renamed";
  const result = mergeProjects(base, a, b);
  expect(result.nodes[1].data.config.ramGB).toBe(10);
  expect(result.nodes[1].position).toEqual(a.nodes[1].position);
  expect(result.name).toBe("Renamed");
  expect(result.workload.users).toBe(43);
  b.workload.users = 99;
  expect(() => mergeProjects(base, a, b)).toThrow();
});

it("does not discard an edit to a concurrently deleted node", () => {
  const base = makeProject("edge");
  const local = structuredClone(base);
  local.nodes[1].position.x++;
  expect(() => mergeProjects(base, local, makeProject("blank"))).toThrow();
});
