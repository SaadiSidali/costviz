import { expect, it } from "vitest";
import { makeProject } from "../models/model";
import { criticalPaths, simulate, trafficAt } from "../utils/canvas/simulation";

it("models daily peaks, weekend reductions, launch spikes and growth", () => {
  expect(trafficAt(100, "daily", 18)).toBe(150);
  expect(trafficAt(100, "weekly", 138)).toBe(75);
  expect(trafficAt(100, "launch", 12)).toBe(500);
  expect(trafficAt(100, "launch", 13)).toBe(100);
  expect(trafficAt(100, "growth", 167)).toBe(200);
});

const project = makeProject("aws");
project.edges = [["users", "a"], ["users", "b"], ["a", "c"], ["b", "c"], ["c", "a"]]
  .map(([source, target], i) => ({ source, target, id: String(i) }));

it("only reports lost paths when no independent route survives", () => {
  expect(criticalPaths(project).size).toBe(0);
  const chain = { ...project, edges: project.edges.filter((e) => e.target !== "b") };
  expect(criticalPaths(chain).get("a")).toEqual(["c"]);
});

it("redistributes traffic and distinguishes a lost path from zero demand", () => {
  const oneDown = simulate(project, 100, {}, new Set(["a"]));
  expect(oneDown.get("b")).toBe(100);
  expect(oneDown.get("c")).toBe(100);
  expect(simulate(project, 100, {}, new Set(["a", "b"])).has("c")).toBe(false);
  expect(simulate(project, 0, {}).get("c")).toBe(0);
});

it("splits requests, caps bottlenecks and merges parallel traffic without looping", () => {
  const load = simulate(project, 100, { a: 20 });
  expect(load.get("a")).toBe(50);
  expect(load.get("c")).toBe(70);
  expect(simulate(project, 100, {}).get("c")).toBe(100);
});
