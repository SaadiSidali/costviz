import { expect, it } from "vitest";
import { makeProject } from "../models/model";
import { composeManifest, kubernetesManifest } from "../utils/manifest-export";
import { importStack } from "../utils/import-stack";

it("imports static counts and reports unsupported and unresolved Terraform types", async () => {
  const resource = { aws_instance: { api: { count: 2 } }, aws_sqs_queue: { q: { for_each: {} } }, other: { x: {} } };
  let skipped: string[] = [];
  const p = await importStack(new File([JSON.stringify({ resource })], "main.tf.json"), (list) => skipped = list);
  expect(p.nodes.map(n => n.data.kind)).toEqual(["users", "ec2", "ec2"]);
  expect(skipped).toEqual(["aws_sqs_queue", "other"]);
});

it("extracts only managed inventory from nested plan modules", async () => {
  const item = { mode: "managed", type: "aws_s3_bucket", name: "files", values: { secret: "sensitive" } };
  const data = { planned_values: { root_module: { child_modules: [{ resources: [item, { ...item, mode: "data" }] }] } } };
  const p = await importStack(new File([JSON.stringify(data)], "plan.json"));
  expect(p.nodes.map(n => n.data.kind)).toEqual(["users", "s3"]);
  expect(JSON.stringify(p)).not.toContain("sensitive");
});

it("reads Compose replicas and limits without retaining environment secrets", async () => {
  const yaml = `services:
  api:
    image: example
    environment:
      TOKEN: private-value
    deploy:
      replicas: 2
      resources:
        limits: { cpus: '0.5', memory: 512M }
  db:
    image: postgres
    mem_limit: 2GiB`;
  const p = await importStack(new File([yaml], "compose.yaml"));
  const items = p.nodes[1].data.containers!;
  expect(items).toHaveLength(3);
  expect(items[1]).toMatchObject({ name: "api-2", vcpu: 0.5, ramGB: 0.5 });
  expect(items[2].ramGB).toBe(2);
  expect(JSON.stringify(p)).not.toContain("private-value");
  await expect(importStack(new File([yaml.replace("replicas: 2", "replicas: 1000")], "a.yml"))).rejects.toThrow();
});

it("reads Kubernetes resource requests, skips secrets and bounds replicas", async () => {
  const yaml = `kind: Deployment
metadata: {name: api}
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: web
          env: [{name: TOKEN, value: private-data}]
          resources:
            requests: {cpu: 250m}
            limits: {cpu: 1, memory: 512Mi}
---
kind: Secret
data: {token: private-data}`;
  let skipped: string[] = [];
  const stack = await importStack(new File([yaml], "app.yml"), list => skipped = list);
  expect(stack.nodes[1].data.containers?.[1]).toMatchObject({ name: "api/web-2", vcpu: 0.25, ramGB: 0.5 });
  expect(skipped).toEqual(["Secret"]);
  expect(JSON.stringify(stack)).not.toContain("private-data");
  await expect(importStack(new File([yaml.replace("replicas: 2", "replicas: 101")], "app.yml"))).rejects.toThrow();
});

it("exports distinct Compose services with required images and resource limits", async () => {
  const project = makeProject("aws");
  const item = { name: "API $TOKEN", vcpu: 0.25, ramGB: 0.5, diskGB: 0 };
  project.nodes[1].data.containers = [item, item];
  const text = await composeManifest(project);
  expect(text).toContain("${IMAGE_1:?");
  expect(text).not.toContain("$TOKEN");
  const copy = await importStack(new File([text], "compose.yaml"));
  expect(copy.nodes[1].data.containers).toHaveLength(2);
  expect(copy.nodes[1].data.containers?.[1]).toMatchObject({ vcpu: 0.25, ramGB: 0.5 });
});

it("round trips Kubernetes draft requests with one deployment per container", async () => {
  const project = makeProject("edge");
  const item = { name: "Backend", vcpu: 0.125, ramGB: 0.75, diskGB: 0 };
  project.nodes[1].data.containers = [item, item];
  const text = await kubernetesManifest(project);
  expect(text).toContain("<replace-with-reviewed-image>");
  expect(text).toContain("125m");
  const copy = await importStack(new File([text], "deployments.yaml"));
  expect(copy.nodes[1].data.containers).toHaveLength(2);
  expect(copy.nodes[1].data.containers?.[1]).toMatchObject({ vcpu: 0.125, ramGB: 0.75 });
});

it("imports saved stacks and rejects incomplete or oversized files", async () => {
  const project = makeProject("edge");
  expect(await importStack(new File([JSON.stringify(project)], "stack.json"))).toEqual(project);
  await expect(importStack(new File(["{}"], "bad.json"))).rejects.toThrow();
  await expect(importStack(new File([new Uint8Array(8388609)], "big.json"))).rejects.toThrow(/8 MB/);
});
