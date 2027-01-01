import { atUsers } from "../components/billing/Growth";
import rates from "../../public/pricing.json";
import { estimate, type Rates } from "../models/model";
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

it("reprices user volume without changing the working project", () => {
  const project = makeProject("edge");
  const original = project.workload.users;
  const snapshot = rates as unknown as Rates;
  expect(atUsers(project, snapshot, original).cost).toBe(estimate(project, snapshot).total);
  expect(atUsers(project, snapshot, 0).cost).toBeLessThan(atUsers(project, snapshot, 1e6).cost);
  expect(project.workload.users).toBe(original);
});
