import { expect, it } from "vitest";
import { Service, serviceIds } from "../config/catalog";
import { Billing, Task, Period, periodMonths } from "../config/values";
import { inspectorFields } from "../config/inspector";
import { workflowFields, taskDefaults, aiTasks } from "../config/ai";
import { defaultLLMWorkload } from "../config/defaults";

it("keeps typed identifiers aligned with stored service and task values", () => {
  expect(Object.values(Service)).toEqual([...serviceIds, "users"]);
  expect(aiTasks.map((option) => option.value)).toEqual(Object.values(Task));
  expect(periodMonths[Period.yearly]).toBe(12);
});

it("offers the fields appropriate to the billing and task settings", () => {
  expect(inspectorFields(Billing.host, true).fields).not.toContain("nodeCount");
  expect(inspectorFields(Billing.host, false).fields).toContain("nodeCount");
  expect(workflowFields(Task.image, false).map(([field]) => field)).toContain(
    "aiOutputImages",
  );
  expect(workflowFields(Task.chat, true).map(([field]) => field)).toContain(
    "aiSearchPrice",
  );
  expect(taskDefaults(Task.vision)).toMatchObject({
    inputImages: 1,
    outputTokens: defaultLLMWorkload.outputTokens,
  });
  expect(taskDefaults(Task.image)).toMatchObject({
    inputImages: 0,
    outputTokens: 0,
  });
});
