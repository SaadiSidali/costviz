export const resources = { vcpu: "vCPU", ramGB: "RAM (GB)", diskGB: "Disk (GB)" };
export type Resource = keyof typeof resources;
export const resourceKeys = Object.keys(resources) as Resource[];
export type Container = { name: string } & Record<Resource, number>;
export const maxContainers = 100;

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
