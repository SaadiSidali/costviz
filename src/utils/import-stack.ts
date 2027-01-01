import { makeNode, makeProject, parseProject } from "../models/model";

import { terraformStack } from "./terraform";
import { maxContainers, parseContainers } from "./containers";

function memoryGB(value: unknown) {
  if (value === undefined) return 0;
  const match = /^(\d+(?:\.\d+)?)\s*([kmgt]?)i?b?$/i.exec(String(value));
  if (!match) throw Error("Unsupported memory limit.");
  return Number(match[1]) * 1024 ** (" kmgt".indexOf(match[2].toLowerCase() || " ") - 3);
}

function composeStack(data: unknown) {
  if (!data || typeof data !== "object" || !("services" in data) ||
      !data.services || typeof data.services !== "object" || Array.isArray(data.services))
    throw Error("Missing Compose services.");
  const containers = [];
  for (const [name, service] of Object.entries(data.services)) {
    if (!/^[a-zA-Z0-9._-]{1,80}$/.test(name) || !service || typeof service !== "object" ||
        Array.isArray(service) || (!service.image && !service.build))
      throw Error("Invalid Compose service.");
    const replicas = Number(service.deploy?.replicas ?? service.scale ?? 1);
    if (!Number.isInteger(replicas) || replicas < 0 || replicas + containers.length > maxContainers)
      throw Error("Invalid replica count.");
    const limits = service.deploy?.resources?.limits;
    const vcpu = Number(limits?.cpus ?? service.cpus ?? 0);
    const ramGB = memoryGB(limits?.memory ?? service.mem_limit);
    for (let i = 0; i < replicas; i++)
      containers.push({ name: replicas > 1 ? name + "-" + (i + 1) : name, vcpu, ramGB, diskGB: 0 });
  }
  if (!containers.length) throw Error("No enabled services.");
  const project = makeProject("blank");
  project.name = "Compose · shared VPS";
  const host = makeNode("hetznercloud", { x: 350, y: 155 });
  host.data.containers = parseContainers(containers);
  project.nodes.push(host);
  return project;
}

export async function importStack(file: File, reportSkipped?: (types: string[]) => void) {
  if (file.size > 8 * 1024 * 1024) throw Error("Choose a file up to 8 MB.");
  const text = await file.text();
  if (/\.ya?ml$/i.test(file.name)) {
    const { parse } = await import("yaml");
    return composeStack(parse(text, { maxAliasCount: 50, merge: true }));
  }
  const data = JSON.parse(text);
  if (data?.resource || data?.planned_values || data?.values?.root_module) {
    const { project, skipped } = terraformStack(data);
    reportSkipped?.(skipped);
    return project;
  }
  return data?.services ? composeStack(data) : parseProject(data);
}
