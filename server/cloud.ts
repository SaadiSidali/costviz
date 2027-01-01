import { createServer, type RequestListener } from "node:http";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { parseProject } from "../src/models/model";

class Problem extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}
const digest = (s: string) => createHash("sha256").update(s).digest("hex");

export function cloudServer(db: DatabaseSync, serve?: RequestListener) {
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, salt TEXT, hash BLOB);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, name TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, owner TEXT);
    CREATE TABLE IF NOT EXISTS revisions(id TEXT, rev INTEGER, author TEXT, saved INTEGER,
      title TEXT, body TEXT, PRIMARY KEY(id,rev));
  `);
  let authBusy = 0;
  const attempts = new Map<string, number>();
  let reset = Date.now() + 60000;
  return createServer(async (req, res) => {
    if (req.url !== "/api") {
      if (serve) return serve(req, res);
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const send = (value: unknown) => { res.end(JSON.stringify(value)); };
    try {
      if (req.method !== "POST" || req.headers["content-type"] !== "application/json")
        throw new Problem("JSON POST required", 415);
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8 * 1024 ** 2) throw new Problem("Project exceeds 8 MB", 413);
        chunks.push(chunk);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString());
      const { action, id } = data;
      const session = digest(req.headers.authorization ?? "");
      const now = Date.now();
      if (action === "login" || action === "register") {
        const { name, password } = data;
        if (typeof name !== "string" || !/^[a-z0-9_-]{3,40}$/.test(name) ||
          typeof password !== "string" || password.length < 12 || password.length > 256)
          throw new Problem("Use a lowercase username (3–40 letters, digits, _ or -) and a 12–256 character password.");
        if (now > reset) { attempts.clear(); reset = now + 60000; }
        const ip = req.socket.remoteAddress ?? "";
        const count = (attempts.get(ip) ?? 0) + 1;
        attempts.set(ip, count);
        if (count > 30 || authBusy >= 2) throw new Problem("Please retry in a minute.", 429);
        const row = db.prepare("SELECT salt,hash FROM accounts WHERE name=?").get(name);
        const salt = String(row?.salt ?? randomBytes(16).toString("hex"));
        authBusy++;
        let key;
        try { key = await derive(password, salt); } finally { authBusy--; }
        if (action === "register") {
          if (process.env.COSTVIZ_REGISTRATION === "closed") throw new Problem("Registration is closed.", 403);
          if (!db.prepare("INSERT OR IGNORE INTO accounts VALUES(?,?,?)").run(name, salt, key).changes)
            throw new Problem("Username unavailable.");
        } else if (!row || !timingSafeEqual(row.hash as Uint8Array, key)) {
          throw new Problem("Invalid login.", 401);
        }
        const token = randomBytes(32).toString("base64url");
        db.prepare("DELETE FROM sessions WHERE expires<=?").run(now);
        db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(digest("Bearer " + token), name, now + 86400000);
        return send({ token, name });
      }
      const user = db.prepare("SELECT name FROM sessions WHERE id=? AND expires>?").get(session, now)?.name;
      if (typeof user !== "string") throw new Problem("Sign in to continue.", 401);
      if (action === "logout") {
        db.prepare("DELETE FROM sessions WHERE id=?").run(session);
        return send({});
      }
      if (action === "list") {
        return send(db.prepare(`SELECT id,title,max(rev) rev,saved FROM revisions
          JOIN projects USING(id) WHERE owner=? GROUP BY id ORDER BY saved DESC`).all(user));
      }
      function save(key: string, rev: number) {
        let project;
        try { project = parseProject(data.project); }
        catch { throw new Problem("Invalid stack. Check services and connections."); }
        db.prepare("INSERT INTO revisions VALUES(?,?,?,?,?,?)")
          .run(key, rev, user!, Date.now(), project.name, JSON.stringify(project));
        return { id: key, rev, project, author: user };
      }
      if (action === "create") {
        const key = randomUUID();
        db.exec("BEGIN");
        try {
          db.prepare("INSERT INTO projects VALUES(?,?)").run(key, user);
          const result = save(key, 1);
          db.exec("COMMIT");
          return send(result);
        } catch (error) { db.exec("ROLLBACK"); throw error; }
      }
      if (typeof id !== "string" || !db.prepare("SELECT id FROM projects WHERE id=? AND owner=?").get(id, user))
        throw new Problem("No access to this project.", 403);
      const current = db.prepare("SELECT * FROM revisions WHERE id=? ORDER BY rev DESC LIMIT 1").get(id)!;
      if (action === "read") return send({ id, rev: current.rev, project: JSON.parse(String(current.body)), author: current.author });
      if (action === "save") {
        if (data.rev !== current.rev) throw new Problem("A newer version exists. Reload or save a copy.", 409);
        return send(save(id, Number(current.rev) + 1));
      }
      throw new Problem("Unknown operation");
    } catch (error) {
      res.statusCode = error instanceof Problem ? error.status : error instanceof SyntaxError ? 400 : 500;
      send({ error: error instanceof Problem ? error.message : "Request could not be completed." });
    }
  });
}
