import { expect, it } from "vitest";
import {
  providerGroups,
  providerBoundary,
  arrangeProviders,
} from "./provider-groups";
import {
  makeProject,
  makeNode,
  parseRates,
  estimate,
  parseProject,
} from "./model";
import { defaultProfile } from "./catalog";
import snapshot from "../public/pricing.json";

it("groups by the configured deployment provider, excluding the audience and model creator", () => {
  const p = makeProject("blank"),
    db = makeNode("postgres", { x: 400, y: 300 }),
    llama = makeNode("llama", { x: 800, y: 50 });
  db.data.profile = {
    ...defaultProfile("postgres"),
    provider: "AWS",
    region: "us-east-1",
  };
  p.nodes.push(db, makeNode("s3", { x: 400, y: 0 }), llama);
  const groups = providerGroups(p.nodes);
  expect(groups.map((g) => g.provider)).toEqual(["AWS", "OpenRouter"]);
  expect(groups[0].members).toHaveLength(2);
  expect(groups[1].members[0].id).toBe("llama");
  for (const g of groups)
    for (const n of g.members) {
      expect(n.position.x).toBeGreaterThan(g.x);
      expect(n.position.y).toBeGreaterThan(g.y);
      expect(n.position.x + 222).toBeLessThan(g.x + g.width);
    }
});
it("identifies cross-provider and gateway excursions independently of transfer prices", () => {
  const p = makeProject("blank");
  p.nodes.push(
    makeNode("ec2", { x: 0, y: 0 }),
    makeNode("s3", { x: 300, y: 0 }),
    makeNode("gemini", { x: 600, y: 0 }),
  );
  expect(
    providerBoundary(p.nodes, { id: "1", source: "ec2", target: "s3" }),
  ).toMatchObject({ crosses: false, external: false, path: "AWS" });
  expect(
    providerBoundary(p.nodes, { id: "2", source: "ec2", target: "gemini" }),
  ).toMatchObject({ crosses: true, path: "AWS → Google AI" });
  expect(
    providerBoundary(p.nodes, { id: "3", source: "users", target: "ec2" }),
  ).toMatchObject({
    crosses: false,
    external: true,
    path: "Internet / audience → AWS",
  });
  expect(
    providerBoundary(p.nodes, {
      id: "4",
      source: "ec2",
      target: "s3",
      data: { route: { via: "gemini" } },
    }),
  ).toMatchObject({ crosses: true, path: "AWS → Google AI → AWS" });
});
it("arranges separate provider boxes without changing service costs, settings or persisted identities", () => {
  const p = makeProject();
  p.nodes.push(makeNode("gemini", { x: 295, y: 40 }));
  const before = JSON.stringify(p),
    rates = parseRates(snapshot),
    arranged = { ...p, nodes: arrangeProviders(p.nodes) };
  const boxes = providerGroups(arranged.nodes);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i],
        b = boxes[j];
      expect(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      ).toBe(true);
    }
  expect(estimate(arranged, rates).total).toBe(estimate(p, rates).total);
  expect(arranged.nodes.map(({ position, ...node }) => node)).toEqual(
    p.nodes.map(({ position, ...node }) => node),
  );
  expect(arranged.edges).toEqual(p.edges);
  expect(parseProject(arranged).nodes.map((n) => n.id)).toEqual(
    p.nodes.map((n) => n.id),
  );
  expect(JSON.stringify(p)).toBe(before);
  expect(providerGroups([])).toEqual([]);
  expect(arrangeProviders([])).toEqual([]);
});
