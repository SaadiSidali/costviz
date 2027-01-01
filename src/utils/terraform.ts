import { defaultProfile, type ServiceId } from "../config/catalog";
import { ProjectLimits } from "../config/values";
import { makeNode, makeProject, parseProject } from "../models/model";

const kinds = new Map<string, ServiceId>([
  ["aws_instance", "ec2"], ["aws_s3_bucket", "s3"], ["aws_lambda_function", "lambda"],
  ["aws_cloudfront_distribution", "cloudfront"], ["aws_eks_cluster", "eks"],
  ["aws_db_instance", "rds"], ["aws_dynamodb_table", "dynamodb"], ["aws_sqs_queue", "sqs"],
  ["google_compute_instance", "gce"], ["google_storage_bucket", "gcs"],
  ["google_container_cluster", "gke"], ["azurerm_kubernetes_cluster", "aks"],
  ["azurerm_linux_virtual_machine", "azurevm"], ["azurerm_windows_virtual_machine", "azurevm"],
]);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function terraformStack(data: Record<string, unknown>) {
  const project = makeProject("blank");
  const skipped = new Set<string>();
  function add(type: string, name: string, count: unknown) {
    const kind = kinds.get(type);
    if (!kind || !Number.isSafeInteger(count) || typeof count !== "number" || count < 0) {
      skipped.add(type);
      return;
    }
    if (count + project.nodes.length > ProjectLimits.nodes) throw Error("Too many resources.");
    for (let i = 0; i < count; i++) {
      const index = project.nodes.length - 1;
      const node = makeNode(kind, { x: 330 + (index % 4) * 310, y: 40 + Math.floor(index / 4) * 230 }, "tf-" + index);
      node.data.profile = { ...defaultProfile(kind), label: (name + (count > 1 ? "-" + (i + 1) : "")).slice(0, 48) };
      project.nodes.push(node);
    }
  }
  const values = data.planned_values ?? data.values;
  if (record(values) && record(values.root_module)) {
    const modules = [values.root_module];
    for (const mod of modules) {
      if (Array.isArray(mod.child_modules)) modules.push(...mod.child_modules.filter(record));
      if (Array.isArray(mod.resources)) for (const item of mod.resources) {
        if (record(item) && item.mode === "managed" && typeof item.type === "string" && typeof item.name === "string")
          add(item.type, item.name, 1);
      }
    }
  } else if (record(data.resource)) {
    if (data.module) skipped.add("module");
    for (const [type, resources] of Object.entries(data.resource)) {
      if (!record(resources)) throw Error("Invalid Terraform resource.");
      for (const [name, config] of Object.entries(resources)) {
        if (!record(config)) throw Error("Invalid Terraform configuration.");
        add(type, name, "for_each" in config ? null : config.count ?? 1);
      }
    }
  }
  if (project.nodes.length === 1) throw Error("No supported Terraform resources.");
  project.name = "Terraform inventory";
  return { project: parseProject(project), skipped: [...skipped] };
}
