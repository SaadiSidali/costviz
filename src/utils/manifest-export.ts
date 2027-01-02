import type { Project } from "../models/model";

export function workloads(project: Project) {
  return project.nodes.flatMap(n => n.data.containers ?? []).map((container, i) => {
    const slug = container.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-|-$/g, "");
    return { ...container, name: "app-" + (i + 1) + (slug ? "-" + slug : "") };
  });
}

export async function kubernetesManifest(project: Project) {
  const { stringify } = await import("yaml");
  return "# Planning draft. Review images, replicas, permissions, storage and networking before applying.\n" +
    workloads(project).map(({ name, vcpu, ramGB }) => {
      const labels = { app: name };
      const requests = {
        ...(vcpu ? { cpu: Math.ceil(vcpu * 1000) + "m" } : {}),
        ...(ramGB ? { memory: Math.ceil(ramGB * 1024) + "Mi" } : {}),
      };
      const container = { name, image: "<replace-with-reviewed-image>", resources: { requests } };
      return stringify({
        apiVersion: "apps/v1", kind: "Deployment", metadata: { name },
        spec: {
          replicas: 1, selector: { matchLabels: labels },
          template: { metadata: { labels }, spec: { containers: [container] } },
        },
      }, { aliasDuplicateObjects: false });
    }).join("---\n");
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
