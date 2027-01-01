import { describe, expect, it } from "vitest";
import { planHighlights, providerChoices } from "../components/services/service-choices";
import { managementGuidance, providers, services } from "../config/catalog";

describe("rich choice details", () => {
  it("shows Contabo plan capacity and the base budget without inventing a quote", () => {
    const text = planHighlights(services.contabovps.plans[0]);
    expect(text).toContain("4 vCPU · 8 GB RAM");
    expect(text).toContain("100 GB SSD");
    expect(text).toContain("$7.70/mo base");
    expect(text).toContain("No internet egress fee");
  });
  it("converts a base hourly rate at 730 hours and keeps disk/transfer separate", () => {
    const text = planHighlights(services.postgres.plans[0], {
      monthly: 2,
      hourly: 0.025,
      storage: 0.115,
      egress: 0.09,
    });
    expect(text).toContain("$20.25/mo base");
    expect(text).toContain("$0.115/GB-month");
    expect(text).toContain("$0.09/GB internet out");
  });
  it("does not describe missing prices as free", () => {
    const text = planHighlights(services.postgres.plans[0], {});
    expect(text).not.toContain("$0.00");
    expect(text).not.toContain("No internet egress fee");
    expect(text).toContain("Reference rates");
  });
  it("offers every provider and explains use and trade-offs for each operating model", () => {
    expect(providerChoices.map((o) => o.value)).toEqual([...providers]);
    for (const guidance of Object.values(managementGuidance)) {
      expect(guidance.use).toMatch(/^Choose /);
      expect(guidance.tradeoff.length).toBeGreaterThan(50);
    }
  });
});
