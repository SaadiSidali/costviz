import type { Project } from "../../models/model";

export function simulate(project: Project, requests: number, limits: Record<string, number>, offline = new Set<string>()) {
  const depth = new Map([["users", 0]]);
  const queue = ["users"];
  const load = new Map([["users", requests]]);
  for (const id of queue) {
    const level = depth.get(id)! + 1;
    const targets = project.edges.filter((e) => e.source === id && !offline.has(e.target) &&
      (!depth.has(e.target) || depth.get(e.target) === level));
    const incoming = load.get(id)!;
    const served = limits[id] > 0 ? Math.min(incoming, limits[id]) : incoming;
    for (const { target } of targets) {
      if (!depth.has(target)) {
        depth.set(target, level);
        queue.push(target);
      }
      load.set(target, (load.get(target) ?? 0) + served / targets.length);
    }
  }
  return load;
}
