import { expect, it } from "vitest";
import { avoidServiceOverlaps, replicaPrimary } from "../utils/canvas/canvas-layout";
import { makeNode, makeProject, parseProject, parseRates, estimate } from "../models/model";
import { addDatabaseReplicas } from "../utils/database";
import { costShade, parseViewSettings, defaultViewSettings } from "../config/view-settings";
import { providerGroups, flattenGroups, arrangeProviders } from "../utils/canvas/provider-groups";
import snapshot from "../../public/pricing.json";
import type { StackNode } from "../models/model";

const card = (id: string, x = 0, y = 0, width = 222, height = 170) => ({
  ...makeNode("postgres", { x, y }, id), measured: { width, height },
});
function assertSeparated(nodes: StackNode[]) {
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      expect(a.position.x + (a.measured?.width ?? 222) <= b.position.x ||
        b.position.x + (b.measured?.width ?? 222) <= a.position.x ||
        a.position.y + (a.measured?.height ?? 170) <= b.position.y ||
        b.position.y + (b.measured?.height ?? 170) <= a.position.y).toBe(true);
    }
}
it("dodges above or below fixed services without moving the obstacle or changing requested x", () => {
  const fixed = card("fixed", 100, 100);
  for (const y of [80, 130]) {
    const moving = card("moving", 120, y);
    const next = avoidServiceOverlaps([fixed, moving], new Set(["moving"]));
    expect(next[0]).toBe(fixed);
    expect(next[1].position.x).toBe(120);
    expect(next[1].position.y).toBe(y < 100 ? -94 : 294);
    assertSeparated(next);
  }
});
it("finds a free slot around chains, measured sizes, multiple drags and audience cards", () => {
  const nodes = Array.from({ length: 20 }, (_, i) => card(`node${i}`, i % 3 * 50, i % 4 * 90, 310, 240));
  nodes[0].data.kind = "users";
  const next = avoidServiceOverlaps(nodes, new Set(["node2", "node8"]));
  assertSeparated(next);
  expect(avoidServiceOverlaps(next).map((n) => n.position)).toEqual(next.map((n) => n.position));
  expect(next.map(({ position, ...n }) => n)).toEqual(nodes.map(({ position, ...n }) => n));
  expect(nodes[1].position.y).toBe(90);
  const compact = avoidServiceOverlaps([card("small1", 0, 0, 222, 80), card("small2", 0, 90, 222, 80)]);
  expect(Math.abs(compact[1].position.y - compact[0].position.y)).toBeGreaterThanOrEqual(154);
});
it("stacks separately billed replicas below their primary, keeps cards readable and moves the whole family", () => {
  const project = makeProject("blank");
  project.nodes.push(card("writer", 400, 200));
  const family = addDatabaseReplicas(project, "writer", "read-replica", 3, ["reader1", "reader2", "reader3"]);
  const arranged = avoidServiceOverlaps(family.nodes);
  const writer = arranged.find((n) => n.id === "writer")!;
  for (let i = 1; i <= 3; i++) {
    const replica = arranged.find((n) => n.id === `reader${i}`)!;
    expect(replicaPrimary(replica, arranged)?.id).toBe("writer");
    expect(replica.position.x).toBe(writer.position.x + 26);
    expect(replica.position.y).toBeGreaterThan(writer.position.y);
  }
  assertSeparated(arranged);
  for (const draggedId of ["writer", "reader2"]) {
    const requested = arranged.map((n) => n.id === draggedId ? { ...n, position: { x: n.position.x + 100, y: n.position.y + 80 } } : n);
    const moved = avoidServiceOverlaps(requested, new Set([draggedId]), arranged);
    for (const n of moved.filter((n) => n.id !== "users")) {
      const before = arranged.find((b) => b.id === n.id)!;
      expect(n.position).toEqual({ x: before.position.x + 100, y: before.position.y + 80 });
    }
  }
  const rates = parseRates(snapshot);
  expect(estimate({ ...family, nodes: arranged }, rates).total).toBe(estimate(family, rates).total);
  expect(parseProject(JSON.parse(JSON.stringify({ ...family, nodes: arranged })))).toBeDefined();
  const obstacle = card("unrelated", writer.position.x, writer.position.y + 300);
  const dodged = avoidServiceOverlaps([...arranged, obstacle], new Set(["unrelated"]), arranged);
  assertSeparated(dodged);
});
it("keeps unlinked databases independent and supports disabling replica stacking", () => {
  const writer = card("writer", 500, 500);
  writer.data.database = { role: "writer", primaryId: "" };
  const reader = card("reader", 900, 400);
  reader.data.database = { role: "read-replica", primaryId: "writer" };
  const independent = card("independent", 1200, 0);
  expect(replicaPrimary(independent, [writer, reader, independent])).toBeUndefined();
  expect(avoidServiceOverlaps([writer, reader], new Set(), [writer, reader], false)).toEqual([writer, reader]);
  expect(avoidServiceOverlaps([])).toEqual([]);
});
it("keeps generated coordinates inside saved-project limits near canvas bounds", () => {
  const nodes = [card("one", 99990, 99990), card("two", 99990, 99990)];
  const next = avoidServiceOverlaps(nodes, new Set(["two"]));
  assertSeparated(next);
  expect(next.every((n) => Math.abs(n.position.x) <= 100000 && Math.abs(n.position.y) <= 100000)).toBe(true);
});
it("defaults to provider boundaries only and validates each independent saved switch", () => {
  expect(costShade(0, 100)).toBe(costShade(undefined, undefined));
  expect(new Set([0, 5, 10, 25].map(cost => costShade(cost, 100))).size).toBe(4);
  expect(parseViewSettings({ minimap: true }).minimap).toBe(true);
  expect(parseViewSettings({ snap: true }).snap).toBe(true);
  expect(parseViewSettings({ snap: "false" }).snap).toBe(false);
  expect(parseViewSettings(null)).toEqual(defaultViewSettings);
  expect(parseViewSettings({ provider: false, zone: true, details: false, network: "false", stackReplicas: false })).toEqual({ ...defaultViewSettings, provider: false, zone: true, details: false, stackReplicas: false });
  for (const key of ["provider", "region", "network", "zone"] as const) {
    const visible = { provider: false, region: false, network: false, zone: false, [key]: true };
    const nodes = [card("database", 400, 200)];
    const groups = flattenGroups(providerGroups(nodes, visible)).filter((g) => visible[g.level]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ x: 376, y: 152, width: 270, height: 242 });
    expect(groups[0].level).toBe(key);
    assertSeparated(arrangeProviders(nodes, visible));
  }
});
