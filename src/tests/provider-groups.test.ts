import { expect, it } from "vitest";
import {
  providerGroups,
  providerBoundary,
  arrangeProviders,
  flattenGroups,
} from "../utils/canvas/provider-groups";
import {
  makeProject,
  makeNode,
  parseRates,
  estimate,
  parseProject,
} from "../models/model";
import { defaultProfile, profileOf } from "../config/catalog";
import type { StackNode } from "../models/model";
import snapshot from "../../public/pricing.json";

function placed(
  id: string,
  region = "us-east-1",
  network = "production",
  zone = "a",
) {
  const n = makeNode("ec2", { x: 0, y: 0 }, id);
  n.data.profile = { ...defaultProfile("ec2"), region, network, zone };
  return n;
}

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

it("nests regions, region-scoped VPCs and canonical AZs with stable collision-free identities", () => {
  const nodes = [
    placed("writer"),
    placed("reader", "us-east-1", "production", "us-east-1a"),
    placed("reader-b", "us-east-1", "production", "b"),
    placed("other-vpc", "us-east-1", "analytics"),
    placed("west", "us-west-2", "production"),
  ];
  const groups = providerGroups(nodes),
    aws = groups[0];
  expect(aws.children.map((g) => g.label)).toEqual([
    "Region · us-east-1",
    "Region · us-west-2",
  ]);
  const networks = aws.children[0].children;
  expect(networks.map((g) => g.label)).toEqual([
    "VPC · production",
    "VPC · analytics",
  ]);
  expect(networks[0].children.map((g) => g.label)).toEqual([
    "AZ · us-east-1a",
    "AZ · us-east-1b",
  ]);
  expect(networks[0].children[0].members.map((n) => n.id)).toEqual([
    "writer",
    "reader",
  ]);
  const all = flattenGroups(groups);
  expect(new Set(all.map((g) => g.id)).size).toBe(all.length);
  for (const g of all)
    for (const child of g.children) {
      expect(child.x).toBeGreaterThan(g.x);
      expect(child.y).toBeGreaterThan(g.y);
      expect(child.x + child.width).toBeLessThan(g.x + g.width);
      expect(child.y + child.height).toBeLessThan(g.y + g.height);
    }
});

it("distinguishes same-AZ, cross-AZ, public and assumed private peering independently of prices", () => {
  const a = placed("a"),
    b = placed("b");
  const route = (mode: "auto" | "private" | "public" = "auto") =>
    providerBoundary([a, b], {
      id: "route",
      source: a.id,
      target: b.id,
      data: { route: { mode } },
    });
  expect(route()).toMatchObject({
    internet: false,
    crossZone: false,
    trafficLabel: "Private · same AZ",
  });
  b.data.profile!.zone = "b";
  expect(route()).toMatchObject({
    internet: false,
    crossZone: true,
    trafficLabel: "Private · cross-AZ",
  });
  expect(route("public")).toMatchObject({
    internet: true,
    crossZone: true,
    trafficLabel: "Internet · cross-AZ",
  });
  b.data.profile!.network = "analytics";
  expect(route()).toMatchObject({ internet: true, crossNetwork: true });
  expect(route("private")).toMatchObject({
    internet: false,
    crossNetwork: true,
  });
  expect(route("private").description).toContain(
    "Private connectivity is explicitly assumed",
  );
  b.data.profile!.region = "us-west-2";
  expect(route("private")).toMatchObject({
    crossRegion: true,
    crossZone: false,
  });
  expect(route("private").description).toContain("us-west-2");
});

it("checks every gateway leg for internet, AZ and region crossings", () => {
  const a = placed("a"),
    b = placed("b"),
    gateway = placed("gateway", "us-east-1", "production", "b");
  gateway.data.kind = "nat";
  const edge = {
    id: "route",
    source: a.id,
    target: b.id,
    data: { route: { via: gateway.id } },
  };
  expect(providerBoundary([a, b, gateway], edge)).toMatchObject({
    internet: false,
    crossZone: true,
  });
  gateway.data.profile!.network = "public-edge";
  expect(providerBoundary([a, b, gateway], edge)).toMatchObject({
    internet: true,
    crossNetwork: true,
  });
  const project = makeProject("blank");
  project.nodes.push(a, b, gateway);
  project.edges.push(edge);
  expect(providerBoundary(project.nodes, edge).internet).toBe(
    estimate(project, parseRates(snapshot)).routes[0].internet,
  );
});

it("keeps managed placement and no-AZ locations distinct from customer AZs and VPCs", () => {
  const nodes = [
    makeNode("gemini", { x: 0, y: 0 }),
    makeNode("cloudfront", { x: 300, y: 0 }),
    makeNode("hetznercloud", { x: 600, y: 0 }),
  ];
  const all = flattenGroups(providerGroups(nodes));
  expect(all.filter((g) => g.level === "zone").map((g) => g.label)).toEqual([
    "Provider-managed placement",
    "Provider-managed placement",
    "No AZ selected",
  ]);
  expect(
    all.find((g) => g.provider === "AWS" && g.level === "network")?.label,
  ).toBe("Public / managed / unassigned");
});

it("arranges every hierarchy level without overlapping siblings or changing configuration", () => {
  const nodes: StackNode[] = [
    placed("a"),
    placed("b", "us-east-1", "production", "b"),
    placed("c", "us-east-1", "analytics"),
    placed("west", "us-west-2"),
    makeNode("gemini", { x: 0, y: 0 }),
  ];
  nodes[0].measured = { width: 310, height: 240 };
  const arranged = arrangeProviders(nodes),
    groups = providerGroups(arranged);
  for (const siblings of [
    groups,
    ...flattenGroups(groups).map((g) => g.children),
  ]) {
    for (let i = 0; i < siblings.length; i++)
      for (let j = i + 1; j < siblings.length; j++) {
        const a = siblings[i],
          b = siblings[j];
        expect(
          a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y,
        ).toBe(true);
      }
  }
  expect(arrangeProviders(arranged).map((n) => n.position)).toEqual(
    arranged.map((n) => n.position),
  );
  expect(arranged.map(profileOf)).toEqual(nodes.map(profileOf));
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
