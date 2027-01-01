import { expect, it } from "vitest";
import { unitCost } from "../components/billing/UnitCosts";
import { makeProject, parseProject } from "../models/model";

it("keeps small unit costs visible and skips undefined ratios", () => {
  expect(unitCost(1, 100000)).toBe("$0.00001");
  expect(unitCost(10, 0)).toBe("—");
  const project = makeProject("edge");
  project.workload.customers = 42;
  project.workload.transactions = 123;
  expect(parseProject(project).workload).toEqual(project.workload);
});
