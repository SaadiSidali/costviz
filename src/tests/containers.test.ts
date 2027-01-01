import { expect, it } from "vitest";
import snapshot from "../../public/pricing.json";
import { estimate, makeNode, makeProject, parseProject, parseRates } from "../models/model";
import { allocated } from "../utils/containers";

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
