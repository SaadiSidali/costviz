import { expect, it } from "vitest";
import { Box3, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from "three";
import { serviceIds, services, providerColors } from "../config/catalog";
import { createServiceModel, serviceModelShape } from "../utils/canvas/scene-models";

it("gives service roles recognisable forms instead of using one block for every service", () => {
  const examples = {
    users: "clients", chatgpt: "clients", ec2: "server", postgres: "database", rds: "database",
    s3: "bucket", r2: "bucket", ebs: "disks", redis: "memory", sqs: "queue",
    elb: "router", vpc: "router", route53: "globe", cloudfront: "edge", eks: "cluster",
    fargate: "containers", containerapps: "containers", cloudruninstance: "containers", lambda: "function",
    openai: "ai", opensearch: "search", redshift: "analytics", cloudwatch: "monitor",
  } as const;
  for (const [kind, shape] of Object.entries(examples))
    expect(serviceModelShape(kind as keyof typeof examples)).toBe(shape);
});

it("builds every catalogue service inside the existing footprint with finite, batched, clickable geometry", () => {
  for (const kind of ["users", ...serviceIds] as const) {
    const [color, tint] = providerColors[services[kind].provider];
    const model = createServiceModel(kind, `instance:${kind}`, color, tint);
    expect(model.children.length).toBeGreaterThan(1);
    expect(model.children.length).toBeLessThanOrEqual(6);
    const bounds = new Box3().setFromObject(model);
    expect(bounds.min.x).toBeGreaterThanOrEqual(-1.36);
    expect(bounds.max.x).toBeLessThanOrEqual(1.36);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-0.9);
    expect(bounds.max.z).toBeLessThanOrEqual(0.9);
    expect(bounds.min.y).toBeGreaterThanOrEqual(0);
    expect(bounds.max.y).toBeLessThanOrEqual(1.85);
    for (const child of model.children) {
      expect(child).toBeInstanceOf(Mesh);
      const mesh = child as Mesh;
      expect(mesh.userData.id).toBe(`instance:${kind}`);
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
      expect(mesh.geometry.attributes.position.count).toBeGreaterThan(0);
      expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(mesh.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  }
});

it("keeps replica/standby identity and provider accents on meshes that can be raycast", () => {
  for (const role of ["writer", "read-replica", "standby"]) {
    const model = createServiceModel("postgres", role, "#b92336", "#fff0f2", role);
    model.updateMatrixWorld(true);
    const hits = new Raycaster(new Vector3(0, 4, 0), new Vector3(0, -1, 0)).intersectObjects(model.children);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.object.userData.id === role)).toBe(true);
    expect(model.children.some((m) => ((m as Mesh).material as MeshStandardMaterial).color.getHexString() === "b92336")).toBe(true);
    for (const child of model.children) {
      (child as Mesh).geometry.dispose();
      ((child as Mesh).material as MeshStandardMaterial).dispose();
    }
  }
});
