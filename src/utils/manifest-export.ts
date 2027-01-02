import type { Project } from "../models/model";

export function workloads(project: Project) {
  return project.nodes.flatMap(n => n.data.containers ?? []).map((container, i) => {
    const slug = container.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-|-$/g, "");
    return { ...container, name: "app-" + (i + 1) + (slug ? "-" + slug : "") };
  });
}

export async function composeManifest(project: Project) {
  const { stringify } = await import("yaml");
  const services = Object.fromEntries(workloads(project).map(({ name, vcpu, ramGB }, i) => {
    const limits = {
      ...(vcpu ? { cpus: String(vcpu) } : {}),
      ...(ramGB ? { memory: Math.ceil(ramGB * 1024) + "M" } : {}),
    };
    return [name, {
      image: "${IMAGE_" + (i + 1) + ":?Review and set the container image}",
      ...(vcpu || ramGB ? { deploy: { resources: { limits } } } : {}),
    }];
  }));
  return "# Planning draft. Review images, networks, secrets, storage and host placement before running.\n" +
    stringify({ services });
}
