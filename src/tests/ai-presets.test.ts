import { expect, it } from "vitest";
import {
  defaultSharedAITask,
  defaultComparisonEntries,
  saveNamedAIComparison,
  parseNamedAIComparisons,
} from "../utils/ai/ai-comparison";
const comparison = () => ({
  spec: { ...defaultSharedAITask },
  models: defaultComparisonEntries("image"),
});
it("saves named image, chat and coding comparisons with every task setting and model override", () => {
  const image = comparison();
  image.spec.count = 2345;
  image.spec.size = "2048";
  image.models[0].tokenOverride = 4567;
  let items = saveNamedAIComparison([], "images", "Product images", image);
  for (const task of ["chat", "coding"] as const)
    items = saveNamedAIComparison(items, task, task, {
      spec: {
        ...defaultSharedAITask,
        task,
        inputTokens: 9000,
        outputTokens: 750,
        steps: 3,
        cacheRead: 20,
        searches: 2,
      },
      models: defaultComparisonEntries(task),
    });
  const restored = parseNamedAIComparisons(
    JSON.parse(JSON.stringify({ activeId: "images", items })),
  );
  expect(restored.items).toHaveLength(3);
  expect(restored.items[0].comparison).toEqual(image);
  expect(restored.items[2].comparison.spec.steps).toBe(3);
  expect(restored.items[1].comparison.spec.outputTokens).toBe(750);
  expect(restored.activeId).toBe("images");
});
it("keeps saved copies independent from the editor and preserves renamed profile IDs and order", () => {
  const draft = comparison();
  let items = saveNamedAIComparison([], "one", "Images", draft);
  items = saveNamedAIComparison(items, "two", "Other images", draft);
  draft.spec.count = 99;
  draft.models[0].tokenOverride = 10;
  expect(items[0].comparison.spec.count).toBe(1000);
  expect(items[1].comparison.models[0].tokenOverride).toBeUndefined();
  items = saveNamedAIComparison(items, "one", "  Renamed images  ", {
    ...draft,
  });
  expect(items.map((i) => i.id)).toEqual(["one", "two"]);
  expect(items[0].name).toBe("Renamed images");
  expect(items[0].comparison.spec.count).toBe(99);
  expect(items[1].comparison.spec.count).toBe(1000);
});
it("validates names, unique identities, active selection and stored task data", () => {
  const items = saveNamedAIComparison([], "one", "Images", comparison());
  for (const name of ["", "  ", "x".repeat(101)])
    expect(() =>
      saveNamedAIComparison(items, "two", name, comparison()),
    ).toThrow();
  expect(() =>
    saveNamedAIComparison(items, "two", " images ", comparison()),
  ).toThrow();
  for (const bad of [
    { activeId: "missing", items },
    { activeId: "one", items: [...items, ...items] },
    {
      activeId: null,
      items: [
        {
          ...items[0],
          comparison: {
            spec: { ...defaultSharedAITask, count: -1 },
            models: [],
          },
        },
      ],
    },
    null,
    { activeId: 1, items },
    [],
  ])
    expect(() => parseNamedAIComparisons(bad)).toThrow();
  expect(parseNamedAIComparisons({ activeId: null, items: [] })).toEqual({
    activeId: null,
    items: [],
  });
});
it("loads legacy two-model saved comparisons through the existing migration", () => {
  const models = defaultComparisonEntries("image");
  const restored = parseNamedAIComparisons({
    activeId: "old",
    items: [
      {
        id: "old",
        name: "Old image test",
        comparison: {
          spec: defaultSharedAITask,
          left: models[0].modelId,
          right: models[1].modelId,
          overrides: [700, null],
        },
      },
    ],
  });
  expect(restored.items[0].comparison.models[0].tokenOverride).toBe(700);
  expect(restored.items[0].comparison.models).toHaveLength(2);
});
