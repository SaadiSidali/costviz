import { expect, it } from "vitest";
import snapshot from "../../public/pricing.json";
import { estimate, makeNode, makeProject, parseProject, parseRates } from "../models/model";
import { allocated, fitHost } from "../utils/containers";

it("only suggests smaller hosts that fit all declared allocations", () => {
  const host = makeNode("hetznercloud", { x: 0, y: 0 });
  host.data.config.vcpu = 8;
  host.data.containers = [{ name: "api", vcpu: 2.25, ramGB: 1, diskGB: 1 }];
  expect(fitHost(host)?.data.config.vcpu).toBe(3);
  expect(host.data.config.vcpu).toBe(8);
  host.data.containers[0].vcpu = 9;
  expect(fitHost(host)).toBeUndefined();
});

it("persists shared containers without billing a second machine", () => {
  const project = makeProject("blank");
  const host = makeNode("hetznercloud", { x: 40, y: 60 }, "host");
  project.nodes.push(host);
  const rates = parseRates(snapshot);
  const before = estimate(project, rates).total;
  const app = { name: "API", vcpu: 0.1, ramGB: 1, diskGB: 10 };
  host.data.containers = [app, { ...app, name: "Worker", vcpu: 0.2 }];
  const restored = parseProject(project);
  expect(restored.nodes[1].data.containers).toEqual(host.data.containers);
  expect(allocated(host.data.containers, "vcpu")).toBe(0.3);
  expect(estimate(restored, rates).total).toBe(before);
  app.ramGB = -1;
  expect(() => parseProject(project)).toThrow(/allocation/);
});
