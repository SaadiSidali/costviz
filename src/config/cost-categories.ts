import type { Estimate } from "../models/model";

export const categoryRows = [
  { label: "Storage", key: "storage", color: "#b49aeb" },
  { label: "Requests", key: "requests", color: "#e8bd82" },
  { label: "Compute", key: "compute", color: "#7e70db" },
  { label: "AI tokens", key: "ai", color: "#6198cf" },
  { label: "Bandwidth", key: "bandwidth", color: "#a9c8b2" },
] as const;

export function categoryTotal(
  estimate: Estimate,
  key: (typeof categoryRows)[number]["key"],
) {
  return estimate.items.reduce((sum, item) => sum + item[key], 0);
}
