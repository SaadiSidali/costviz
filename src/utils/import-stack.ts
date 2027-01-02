import { makeNode, makeProject, parseProject } from "../models/model";

import { terraformStack } from "./terraform";
import { maxContainers, parseContainers, type Container } from "./containers";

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
  return sharedHost(containers, "Compose");
}

function sharedHost(containers: Container[], source: string) {
  if (!containers.length) throw Error("No enabled services.");
  const project = makeProject("blank");
  project.name = source + " · shared VPS";
  const host = makeNode("hetznercloud", { x: 350, y: 155 });
  host.data.containers = parseContainers(containers);
  project.nodes.push(host);
  return project;
}

function record(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid manifest.");
  return value as Record<string, unknown>;
}

function quantity(value: unknown, cpu: boolean) {
  if (value === undefined) return 0;
  if (typeof value !== "string" && typeof value !== "number") throw Error("Invalid resource quantity.");
  const match = /^(\d+(?:\.\d+)?|\.\d+)(m|[kKMGT]i?)?$/.exec(String(value));
  if (!match) throw Error("Unsupported resource quantity.");
  const unit = match[2] ?? "";
  if (cpu) {
    if (unit && unit !== "m") throw Error("Unsupported CPU unit.");
    return Number(match[1]) / (unit ? 1000 : 1);
  }
  if (unit === "m") throw Error("Unsupported memory unit.");
  const power = unit ? " KMGT".indexOf(unit[0].toUpperCase()) : 0;
  return Number(match[1]) * (unit.endsWith("i") ? 1024 : 1000) ** power / 1024 ** 3;
}

function kubernetesStack(docs: unknown[], reportSkipped?: (types: string[]) => void) {
  const containers: Container[] = [];
  const skipped = new Set<string>();
  for (const doc of docs) {
    const { kind, spec, metadata } = record(doc);
    if (typeof kind !== "string") throw Error("Missing resource kind.");
    if (!["Pod", "Deployment", "StatefulSet", "ReplicaSet"].includes(kind)) {
      skipped.add(kind.slice(0, 80));
      continue;
    }
    const workload = record(spec);
    const replicas = kind === "Pod" ? 1 : workload.replicas ?? 1;
    const pod = kind === "Pod" ? workload : record(record(workload.template).spec);
    const items = pod.containers;
    if (!Array.isArray(items) || !items.length || typeof replicas !== "number" ||
        !Number.isInteger(replicas) || replicas < 0 || replicas * items.length + containers.length > maxContainers)
      throw Error("Invalid container count.");
    if (pod.initContainers) skipped.add("initContainers");
    for (const item of items) {
      const { name, resources } = record(item);
      if (typeof name !== "string" || !name.trim()) throw Error("Missing container name.");
      const { requests, limits } = record(resources ?? {});
      const request = record(requests ?? {});
      const limit = record(limits ?? {});
      const vcpu = quantity(request.cpu ?? limit.cpu, true);
      const ramGB = quantity(request.memory ?? limit.memory, false);
      const owner = record(metadata ?? {}).name;
      const label = typeof owner === "string" ? owner + "/" + name : name;
      for (let i = 0; i < replicas; i++)
        containers.push({ name: label.slice(0, 75) + (replicas > 1 ? "-" + (i + 1) : ""), vcpu, ramGB, diskGB: 0 });
    }
  }
  reportSkipped?.([...skipped]);
  return sharedHost(containers, "Kubernetes");
}

export async function importStack(file: File, reportSkipped?: (types: string[]) => void) {
  if (file.size > 8 * 1024 * 1024) throw Error("Choose a file up to 8 MB.");
  const text = await file.text();
  if (/\.ya?ml$/i.test(file.name)) {
    const { parseAllDocuments } = await import("yaml");
    const docs = parseAllDocuments(text, { merge: true }).map(doc => {
      if (doc.errors.length) throw doc.errors[0];
      return doc.toJS({ maxAliasCount: 50 });
    }).filter(doc => doc !== null);
    if (docs.length === 1 && docs[0]?.services) return composeStack(docs[0]);
    return kubernetesStack(docs, reportSkipped);
  }
  const data = JSON.parse(text);
  if (data?.kind && data.apiVersion) return kubernetesStack([data], reportSkipped);
  if (data?.resource || data?.planned_values || data?.values?.root_module) {
    const { project, skipped } = terraformStack(data);
    reportSkipped?.(skipped);
    return project;
  }
  return data?.services ? composeStack(data) : parseProject(data);
}
