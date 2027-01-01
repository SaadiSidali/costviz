import { describe, expect, it } from "vitest";
import { editableChoices } from "../utils/field-options";
import { readFileSync, readdirSync } from "node:fs";

describe("editable picker options", () => {
  it("keeps browser-native dropdowns out of application screens", () => {
    const components = new URL("../components/", import.meta.url);
    for (const name of readdirSync(components, { recursive: true, encoding: "utf8" }).filter(
      (name) => name.endsWith(".tsx"),
    )) {
      expect(
        readFileSync(new URL(name, components), "utf8"),
        name,
      ).not.toMatch(/<(select|datalist)\b/);
    }
    for (const name of [
      "services/ServiceInspector.tsx",
      "network/Connections.tsx",
      "comparison/Comparison.tsx",
      "canvas/TrafficLegend.tsx",
    ])
      expect(
        readFileSync(new URL(name, components), "utf8"),
        name,
      ).not.toMatch(/<input\b/);
  });
  it("keeps existing custom regions selectable without replacing their saved value", () => {
    const { choices, customValue } = editableChoices(
      [{ value: "global", label: "Global" }],
      "my-region",
      "Use a planning label.",
    );
    expect(choices.find((o) => o.value === "my-region")).toMatchObject({
      label: "my-region",
      meta: "Custom planning label",
    });
    expect(choices.at(-1)?.value).toBe(customValue);
    expect(choices.find((o) => o.value === "global")?.label).toBe("Global");
  });
  it("deduplicates suggestions while preserving an explicit public/empty network", () => {
    const { choices } = editableChoices(
      [
        { value: "", label: "Public network" },
        { value: "vpc", label: "VPC" },
        { value: "vpc", label: "VPC" },
      ],
      "",
      "Network label.",
    );
    expect(choices.filter((o) => o.value === "vpc")).toHaveLength(1);
    expect(choices.filter((o) => o.value === "")).toEqual([
      { value: "", label: "Public network" },
    ]);
  });
  it("does not treat user values that resemble the custom action as commands", () => {
    const { choices, customValue } = editableChoices(
      [{ value: "__custom__", label: "Existing network" }],
      "__custom___",
      "Custom label.",
    );
    expect(customValue).toBe("__custom____");
    expect(choices.filter((o) => o.value === "__custom__")).toHaveLength(1);
    expect(choices.filter((o) => o.value === "__custom___")).toHaveLength(1);
  });
});
