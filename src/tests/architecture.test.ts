import { expect, it, vi } from "vitest";
import { architectureOptions, matchArchitecture } from "../utils/ai/architecture";
import { parseProject, parseRates } from "../models/model";
import snapshot from "../../public/pricing.json";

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
