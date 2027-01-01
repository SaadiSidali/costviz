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
