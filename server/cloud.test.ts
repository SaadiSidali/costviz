import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { makeProject } from "../src/models/model";
import { cloudServer } from "./cloud";

const db = new DatabaseSync(":memory:");
const server = cloudServer(db);
beforeAll(() => new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve)));
afterAll(() => { server.close(); db.close(); });
async function api(action: string, data = {}, token = "") {
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Server unavailable");
  const res = await fetch("http://127.0.0.1:" + address.port + "/api", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token },
    body: JSON.stringify({ action, ...data }),
  });
  return { status: res.status, data: await res.json() };
}

it("isolates accounts, validates stacks and rejects stale versions", async () => {
  const login = { name: "owner", password: "local-test-only" };
  const { token } = (await api("register", login)).data;
  const project = makeProject("edge");
  const { id } = (await api("create", { project }, token)).data;
  expect((await api("read", { id })).status).toBe(401);
  const other = (await api("register", { ...login, name: "other" })).data.token;
  expect((await api("read", { id }, other)).status).toBe(403);
  expect((await api("list", {}, other)).data).toEqual([]);
  expect((await api("save", { id, rev: 1, project: {} }, token)).status).toBe(400);
  project.name = "Updated";
  expect((await api("save", { id, rev: 1, project }, token)).data.rev).toBe(2);
  expect((await api("save", { id, rev: 1, project }, token)).status).toBe(409);
  await api("logout", {}, token);
  expect((await api("list", {}, token)).status).toBe(401);
  const again = (await api("login", login)).data.token;
  expect((await api("read", { id }, again)).data.project).toEqual(project);
}, 20000);

it("enforces invitation permissions, wakes listeners and supports revocation", async () => {
  const password = "local-test-only";
  const owner = (await api("register", { name: "lead", password })).data.token;
  const other = (await api("register", { name: "peer", password })).data.token;
  const project = makeProject("edge");
  const { id } = (await api("create", { project }, owner)).data;
  const { token } = (await api("invite", { id, role: "viewer", password }, owner)).data;
  expect((await api("join", { token, password: "wrong" }, other)).status).toBe(403);
  expect((await api("join", { token, password }, other)).data.id).toBe(id);
  expect((await api("save", { id, rev: 1, project }, other)).status).toBe(403);
  expect((await api("approve", { id, rev: 1 }, other)).status).toBe(403);
  expect((await api("member", { id, name: "peer", role: "editor" }, owner)).status).toBe(200);
  const review = { id, rev: 1 };
  const comment = { ...review, node: project.nodes[0].id, message: "Check sizing" };
  expect((await api("comment", { ...comment, node: "unknown" }, other)).status).toBe(400);
  expect((await api("comment", comment, other)).data[0].author).toBe("peer");
  await api("approve", review, owner);
  expect((await api("approve", review, owner)).data).toHaveLength(2);
  expect((await api("publish", review, other)).status).toBe(403);
  expect((await api("template", review)).status).toBe(404);
  expect((await api("publish", review, owner)).status).toBe(200);
  expect((await api("catalogue")).data[0]).toEqual({ ...review, title: project.name, owner: "lead" });
  const watch = api("wait", { id, role: "owner", rev: 1 }, owner);
  expect((await api("save", { id, rev: 1, project }, other)).data.rev).toBe(2);
  expect((await watch).data.refresh).toBe(true);
  expect((await api("history", { id }, owner)).data[0].author).toBe("peer");
  expect((await api("approve", review, other)).status).toBe(409);
  expect((await api("reviews", { id, rev: 2 }, owner)).data).toEqual([]);
  expect((await api("template", review)).data).toEqual(project);
  expect((await api("template", { id, rev: 2 })).status).toBe(404);
  expect((await api("publish", review, owner)).status).toBe(409);
  await api("unpublish", { id }, owner);
  expect((await api("template", review)).status).toBe(404);
  await api("revokeLinks", { id }, owner);
  await api("member", { id, name: "peer", role: "remove" }, owner);
  expect((await api("join", { token, password }, other)).status).toBe(403);
  expect((await api("read", { id }, other)).status).toBe(403);
}, 20000);
