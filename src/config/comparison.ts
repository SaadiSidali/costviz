import { Filter, ManagementMode } from "./values";
export const hostingOptions = [
  { value: Filter.all, label: "Managed and self-hosted" },
  { value: ManagementMode.managed, label: "Managed services" },
  { value: ManagementMode.selfHosted, label: "Self-hosted services" },
];

export const sourceOptions = [
  { value: Filter.all, label: "All current services" },
];

export const keepOptions = [{ value: "", label: "Keep current service" }];
