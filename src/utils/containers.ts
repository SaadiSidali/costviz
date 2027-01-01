import type { StackNode } from "../models/model";
import { planOf, profileOf } from "../config/catalog";

export const resources = { vcpu: "vCPU", ramGB: "RAM (GB)", diskGB: "Disk (GB)" };
export type Resource = keyof typeof resources;
export const resourceKeys = Object.keys(resources) as Resource[];
export type Container = { name: string } & Record<Resource, number>;
export const maxContainers = 100;

export function fitHost(node: StackNode) {
  const { containers, config, kind } = node.data;
  if (!containers?.length) return;
  const plan = planOf(kind, profileOf(node));
  const next = { ...config };
  for (const key of resourceKeys) {
    const minimum = key === "diskGB" ? plan.minimumDiskGB ?? 0 : key === "ramGB" ? 0.5 : 1;
    next[key] = Math.max(minimum, Math.ceil(allocated(containers, key)));
    if (next[key] > config[key]) return;
  }
  return { ...node, data: { ...node.data, config: next } };
}

export function parseContainers(value: unknown): Container[] {
  if (!Array.isArray(value) || value.length > maxContainers) throw Error("Invalid container list.");
  return value.map((item) => {
    if (!item || typeof item.name !== "string" || !item.name.trim() || item.name.length > 80 ||
        resourceKeys.some((key) => !Number.isFinite(item[key]) || item[key] < 0 || item[key] > 1e9))
      throw Error("Invalid container allocation.");
    const { name, vcpu, ramGB, diskGB } = item;
    return { name, vcpu, ramGB, diskGB };
  });
}

export function allocated(items: Container[], key: Resource) {
  return Number(items.reduce((sum, item) => sum + item[key], 0).toFixed(9));
}
