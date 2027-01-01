import { makeBreakdownProject } from "../config/system-design-templates";
import { afterEach, expect, it, vi } from "vitest";
import snapshot from "../../public/pricing.json";
import { makeProject } from "../models/model";
import { useWorkspace } from "../store/workspace-store";

afterEach(() => {
  useWorkspace.setState(useWorkspace.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("undoes project edits, skips transient updates and clears redo on a branch", () => {
  const { setProject, undo, redo, changeUsage } = useWorkspace.getState();
  const state = useWorkspace.getState;
  setProject(makeProject("edge"));
  changeUsage("users", 42);
  setProject((p) => ({ ...p }), false);
  undo();
  expect(state().project.workload.users).not.toBe(42);
  setProject((p) => ({ ...p }), false);
  redo();
  expect(state().project.workload.users).toBe(42);
  undo();
  changeUsage("users", 30);
  redo();
  expect(state().project.workload.users).toBe(30);
  for (let i = 0; i < 60; i++) changeUsage("users", i);
  expect(state().past).toHaveLength(50);
});

it("updates the latest project without mutating a loaded stack", () => {
  const draft = makeProject("edge");
  const { setProject, changeUsage, setPeriod } = useWorkspace.getState();
  setProject(draft);
  changeUsage("users", 1234);
  setProject((p) => ({ ...p, name: "Edited" }));
  setPeriod("yearly");
  const { project, period } = useWorkspace.getState();
  expect(project).toEqual({
    ...draft,
    name: "Edited",
    workload: { ...draft.workload, users: 1234 },
  });
  expect(draft.workload.users).not.toBe(1234);
  expect(period).toBe("yearly");
});

it("shares a single pricing request and keeps validated rates across project changes", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(snapshot));
  vi.stubGlobal("fetch", fetch);
  const { loadPricing, setProject } = useWorkspace.getState();
  await Promise.all([loadPricing(), loadPricing()]);
  setProject(makeProject("blank"));
  await loadPricing();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(useWorkspace.getState().rates).toEqual(snapshot);
});

it("retries once, rejects malformed pricing and allows manual recovery", async () => {
  vi.useFakeTimers();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json(snapshot));
  vi.stubGlobal("fetch", fetch);
  const { loadPricing } = useWorkspace.getState();
  const pending = loadPricing();
  await vi.advanceTimersByTimeAsync(1000);
  await pending;
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(useWorkspace.getState().pricingError).toBeTruthy();
  expect(useWorkspace.getState().rates).toBeUndefined();
  await loadPricing();
  expect(useWorkspace.getState().pricingError).toBeUndefined();
  expect(useWorkspace.getState().rates).toEqual(snapshot);
});

it("separates overlapping services when loading a starter without changing the original", () => {
  const starter = makeBreakdownProject("dropbox", "aws");
  const [first, second] = starter.nodes;
  second.position = first.position;
  useWorkspace.getState().loadProject(starter, false);
  const { nodes } = useWorkspace.getState().project;
  expect(nodes[0].position).not.toEqual(nodes[1].position);
  expect(first.position).toEqual(second.position);
});
