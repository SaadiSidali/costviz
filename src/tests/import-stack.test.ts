import { expect, it } from "vitest";
import { makeProject } from "../models/model";
import { importStack } from "../utils/import-stack";

it("imports saved stacks and rejects incomplete or oversized files", async () => {
  const project = makeProject("edge");
  expect(await importStack(new File([JSON.stringify(project)], "stack.json"))).toEqual(project);
  await expect(importStack(new File(["{}"], "bad.json"))).rejects.toThrow();
  await expect(importStack(new File([new Uint8Array(8388609)], "big.json"))).rejects.toThrow(/8 MB/);
});
