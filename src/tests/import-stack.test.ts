import { expect, it } from "vitest";
import { makeProject } from "../models/model";
import { importStack } from "../utils/import-stack";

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

it("imports saved stacks and rejects incomplete or oversized files", async () => {
  const project = makeProject("edge");
  expect(await importStack(new File([JSON.stringify(project)], "stack.json"))).toEqual(project);
  await expect(importStack(new File(["{}"], "bad.json"))).rejects.toThrow();
  await expect(importStack(new File([new Uint8Array(8388609)], "big.json"))).rejects.toThrow(/8 MB/);
});
