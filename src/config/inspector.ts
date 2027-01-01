import type { ServiceConfig } from "../models/model";
import type { Kind } from "./catalog";
import { Billing } from "./values";

const functionFields: (keyof ServiceConfig)[] = [
  "memoryMB",
  "durationMs",
  "cpuMs",
];
const fieldGroups: Partial<Record<Billing, (keyof ServiceConfig)[]>> = {
  seats: ["nodeCount"],
  warehouse: ["diskGB", "scanGB"],
  cluster: ["nodeCount", "diskGB"],
  host: ["vcpu", "ramGB", "diskGB", "nodeCount"],
  lambda: functionFields,
  serverless: functionFields,
  workers: ["cpuMs"],
  network: ["nodeCount"],
  requests: ["diskGB"],
};
export const bundledHA: readonly Kind[] = ["azurepg", "azuremysql", "cloudsql"];
export const sharedCDNs: readonly Kind[] = ["frontdoor", "cloudcdn", "cfcdn"];
export function inspectorFields(billing: Billing, database: boolean) {
  const fields = fieldGroups[billing] ?? [];
  const labels: Partial<Record<keyof ServiceConfig, string>> = {
    vcpu: "vCPU per instance",
    ramGB: "Memory per instance · GB",
    nodeCount:
      billing === Billing.cluster
        ? "Worker nodes"
        : billing === Billing.seats
          ? "Paid ChatGPT seats"
          : "Instances / replicas",
    diskGB: "Disk per instance · GB",
    llmTrafficPercent: "Share of shared LLM calls · %",
    memoryMB: "Memory · MB",
    durationMs: "Duration per request · ms",
    cpuMs: "CPU time per request · ms",
    scanGB: "Query data scanned · GB / month",
  };
  return {
    fields:
      database && billing === Billing.host
        ? fields.filter((field) => field !== "nodeCount")
        : fields,
    labels,
  };
}

export const networkOptions = [
  {
    value: "",
    label: "Public network",
    description:
      "No private network name. Routes may use internet transfer pricing.",
  },
  {
    value: "default",
    label: "default",
    description:
      "Shared planning network label. Provider, region and zone still determine the path and its charges.",
  },
];

export const standbyOptions = [
  {
    value: "",
    label: "Provider-selected standby zone",
    description:
      "The HA bundle includes the standby's compute and storage. Actual AZ placement is subject to provider support and capacity.",
  },
];
