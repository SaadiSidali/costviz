import { expect, it } from "vitest";
import { budgetStatus } from "../components/billing/CostPanel";
import { makeProject, parseProject } from "../models/model";

it("compares monthly estimates at displayed cent precision", () => {
  expect(budgetStatus(10, 9.75)).toBe("$0.25 left this month");
  expect(budgetStatus(10, 10.001)).toBe("Monthly budget reached");
  expect(budgetStatus(10, 10.25)).toBe("$0.25 over monthly budget");
});

it("loads old projects with budgets disabled and validates saved limits", () => {
  const project = makeProject("edge");
  const saved = (monthlyBudget?: number) =>
    parseProject({ ...project, workload: { ...project.workload, monthlyBudget } });
  expect(saved().workload.monthlyBudget).toBe(0);
  expect(saved(25.5).workload.monthlyBudget).toBe(25.5);
  expect(() => saved(-1)).toThrow();
});
