import { expect, it, vi } from "vitest";
import { workloadLesson, reviewArchitecture, editArchitecture, architectureOptions, matchArchitecture } from "../utils/ai/architecture";
import { makeProject, parseProject, parseRates } from "../models/model";
import snapshot from "../../public/pricing.json";

it("previews bounded edits and rejects partial commands", () => {
  const current = makeProject("edge");
  const before = structuredClone(current);
  const next = editArchitecture(current, "10k users and set budget to $55.25, arrange by flow");
  expect(next.workload).toMatchObject({ users: 10000, monthlyBudget: 55.25 });
  expect(current).toEqual(before);
  expect(() => editArchitecture(current, "5 users and delete everything")).toThrow();
  expect(() => editArchitecture(current, "5000k users")).toThrow();
});

it("documents routing, charges and the monthly budget", () => {
  const current = makeProject("edge");
  current.workload.monthlyBudget = 100;
  const report = reviewArchitecture(current, parseRates(snapshot));
  expect(report.text).toContain("→");
  expect(report.text).toMatch(/remaining|over budget/);
  expect(report.text).toContain("Monthly charges");
  expect(report.candidate?.incomplete).not.toBe(true);
});

it("teaches demand calculations without changing the project", () => {
  const project = makeProject("aws");
  project.workload.requests = 5;
  const lesson = workloadLesson(project, parseRates(snapshot), 10);
  expect(lesson.text).toContain("50 API requests");
  expect(lesson.scenario.workload.users).toBe(10);
  expect(project.workload.users).not.toBe(10);
});

it("accepts only known designs from local AI and releases the model", async () => {
  const destroy = vi.fn();
  const prompt = vi.fn().mockResolvedValueOnce("bitly").mockResolvedValueOnce("invalid");
  const api = { availability: async () => "available", create: async () => ({ prompt, destroy }) };
  expect((await matchArchitecture("links", api)).problem.id).toBe("bitly");
  expect((await matchArchitecture("chat messaging", api)).problem.id).toBe("whatsapp");
  expect(destroy).toHaveBeenCalledTimes(2);
  await expect(matchArchitecture("zzz")).rejects.toThrow();
});

it("previews priced managed options without modifying the builder", () => {
  const options = architectureOptions("youtube", 5000, 250, true, parseRates(snapshot));
  expect(options).toHaveLength(3);
  for (const { project, total } of options) {
    expect(parseProject(project).workload).toMatchObject({ users: 5000, monthlyBudget: 250 });
    expect(total).toBeGreaterThan(0);
  }
});
