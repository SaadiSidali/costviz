import type { SelectChoice } from "../components/shared/RichSelect";

export function editableChoices(
  options: SelectChoice[],
  value: string,
  customHint: string,
) {
  const choices = [...new Map(options.map((o) => [o.value, o])).values()];
  if (!choices.some((o) => o.value === value))
    choices.push({
      value,
      label: value || "No value",
      meta: "Custom planning label",
      description: customHint,
    });
  let customValue = "__custom__";
  while (choices.some((o) => o.value === customValue)) customValue += "_";
  choices.push({
    value: customValue,
    label: "Use a custom value…",
    meta: "Editable planning label",
    description: customHint,
  });
  return { choices, customValue };
}
