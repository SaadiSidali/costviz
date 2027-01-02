import { EventEmitter } from "node:events";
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
    CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY, rev INTEGER);
    CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, salt TEXT, hash BLOB);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, name TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, owner TEXT);
    CREATE TABLE IF NOT EXISTS members(id TEXT, name TEXT, role TEXT, PRIMARY KEY(id,name));
    CREATE TABLE IF NOT EXISTS invites(id TEXT, token TEXT PRIMARY KEY, role TEXT, salt TEXT, hash BLOB, expires INTEGER);
    CREATE TABLE IF NOT EXISTS reviews(id TEXT, rev INTEGER, author TEXT, node TEXT, message TEXT, saved INTEGER);
    CREATE INDEX IF NOT EXISTS review_revision ON reviews(id,rev);
    CREATE UNIQUE INDEX IF NOT EXISTS approval ON reviews(id,rev,author) WHERE node IS NULL;
    CREATE TABLE IF NOT EXISTS revisions(id TEXT, rev INTEGER, author TEXT, saved INTEGER,
      title TEXT, body TEXT, PRIMARY KEY(id,rev));
  `);
  const changes = new EventEmitter();
  changes.setMaxListeners(0);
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
      if (["login", "register", "invite", "join"].includes(action)) {
        const { name, password } = data;
        if (action === "login" || action === "register") {
        if (typeof name !== "string" || !/^[a-z0-9_-]{3,40}$/.test(name) ||
          typeof password !== "string" || password.length < 12 || password.length > 256)
          throw new Problem("Use a lowercase username (3–40 letters, digits, _ or -) and a 12–256 character password.");
        }
        if (now > reset) { attempts.clear(); reset = now + 60000; }
        const ip = req.socket.remoteAddress ?? "";
        const count = (attempts.get(ip) ?? 0) + 1;
        attempts.set(ip, count);
        if (count > 30 || authBusy >= 2) throw new Problem("Please retry in a minute.", 429);
        if (action === "login" || action === "register") {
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
      }
      if (action === "catalogue") return send(db.prepare(`SELECT id,rev,title,owner FROM templates
        JOIN revisions USING(id,rev) JOIN projects USING(id) ORDER BY saved DESC LIMIT 100`).all());
      if (action === "template" && typeof id === "string" && Number.isInteger(data.rev)) {
        const row = db.prepare("SELECT body FROM templates JOIN revisions USING(id,rev) WHERE id=? AND rev=?").get(id,data.rev);
        if (!row) throw new Problem("Template unavailable.", 404);
        return send(JSON.parse(String(row.body)));
      }
      const user = db.prepare("SELECT name FROM sessions WHERE id=? AND expires>?").get(session, now)?.name;
      if (typeof user !== "string") throw new Problem("Sign in to continue.", 401);
      if (action === "logout") {
        db.prepare("DELETE FROM sessions WHERE id=?").run(session);
        return send({});
      }
      if (action === "list") {
        return send(db.prepare(`SELECT id,title,max(rev) rev,saved,owner FROM revisions
          JOIN projects USING(id) WHERE owner=? OR id IN (SELECT id FROM members WHERE name=?)
          GROUP BY id ORDER BY saved DESC`).all(user,user));
      }
      if (action === "join") {
        if (typeof data.token !== "string") throw new Problem("Invalid invitation.");
        const token = digest(data.token);
        const link = db.prepare("SELECT * FROM invites WHERE token=? AND expires>?").get(token, now);
        if (!link) throw new Problem("Expired or revoked link.", 403);
        if (link.hash) {
          authBusy++;
          try {
            if (typeof data.password !== "string" || data.password.length > 256 ||
                !timingSafeEqual(link.hash as Uint8Array, await derive(data.password, String(link.salt))))
              throw new Problem("Invalid link password.", 403);
          } finally { authBusy--; }
        }
        if (!db.prepare("SELECT token FROM invites WHERE token=? AND expires>?").get(token, Date.now()))
          throw new Problem("Expired or revoked link.", 403);
        db.prepare(`INSERT INTO members VALUES(?,?,?) ON CONFLICT(id,name) DO UPDATE
          SET role=excluded.role WHERE members.role='viewer'`).run(link.id, user, link.role);
        changes.emit(String(link.id));
        return send({ id: link.id });
      }
      function save(key: string, rev: number) {
        let project;
        try { project = parseProject(data.project); }
        catch { throw new Problem("Invalid stack. Check services and connections."); }
        db.prepare("INSERT INTO revisions VALUES(?,?,?,?,?,?)")
          .run(key, rev, user!, Date.now(), project.name, JSON.stringify(project));
        changes.emit(key);
        return { id: key, rev, project, author: user, role: action === "create" ? "owner" : role };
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
      if (typeof id !== "string") throw new Problem("Invalid project.");
      const access = () => db.prepare(`SELECT CASE WHEN owner=? THEN 'owner' ELSE
        (SELECT role FROM members WHERE id=? AND name=?) END AS role FROM projects WHERE id=?`)
        .get(user,id,user,id)?.role;
      const role = access();
      if (!role) throw new Problem("No access to this project.", 403);
      if (action === "team" && role === "owner") {
        return send(db.prepare("SELECT name,role FROM members WHERE id=? AND name<>?").all(id,user));
      }
      if (action === "revokeLinks" && role === "owner") {
        db.prepare("DELETE FROM invites WHERE id=?").run(id);
        return send({});
      }
      if (action === "member" && role === "owner") {
        if (typeof data.name !== "string" || data.name === user ||
            !db.prepare("SELECT name FROM accounts WHERE name=?").get(data.name))
          throw new Problem("Choose another registered username.");
        if (data.role === "remove") db.prepare("DELETE FROM members WHERE id=? AND name=?").run(id,data.name);
        else if (["editor","viewer"].includes(data.role))
          db.prepare("INSERT OR REPLACE INTO members VALUES(?,?,?)").run(id,data.name,data.role);
        else throw new Problem("Invalid permission.");
        changes.emit(id);
        return send({});
      }
      if (action === "invite" && role === "owner") {
        if (!["viewer","editor"].includes(data.role) || typeof data.password !== "string" ||
            (data.password && (data.password.length < 12 || data.password.length > 256)))
          throw new Problem("Choose a role and optionally a password of at least 12 characters.");
        const token = randomBytes(32).toString("base64url");
        const salt = randomBytes(16).toString("hex");
        authBusy++;
        try {
          const hash = data.password ? await derive(data.password, salt) : null;
          db.prepare("INSERT INTO invites VALUES(?,?,?,?,?,?)").run(id,digest(token),data.role,salt,hash,now+604800000);
        } finally { authBusy--; }
        return send({ token });
      }
      if (action === "history") return send(db.prepare(
        "SELECT rev,author,saved,title FROM revisions WHERE id=? ORDER BY rev DESC LIMIT 100").all(id));
      if (action === "version" && Number.isInteger(data.rev)) {
        const row = db.prepare("SELECT body FROM revisions WHERE id=? AND rev=?").get(id,data.rev);
        if (!row) throw new Problem("Unknown revision");
        return send(JSON.parse(String(row.body)));
      }
      const current = db.prepare("SELECT * FROM revisions WHERE id=? ORDER BY rev DESC LIMIT 1").get(id)!;
      if (action === "publish" || action === "unpublish") {
        if (role !== "owner") throw new Problem("Owner permission required.", 403);
        if (action === "publish") {
          if (data.rev !== current.rev) throw new Problem("Review the latest version first.", 409);
          db.prepare("INSERT OR REPLACE INTO templates VALUES(?,?)").run(id,data.rev);
        } else db.prepare("DELETE FROM templates WHERE id=?").run(id);
        return send({});
      }
      if (action === "reviews" || action === "comment" || action === "approve") {
        if (data.rev !== current.rev) throw new Problem("Review the latest revision first.", 409);
        if (action === "comment") {
          const { node, message } = data;
          if (typeof message !== "string" || !message.trim() || message.length > 1000 ||
              !parseProject(JSON.parse(String(current.body))).nodes.some(n => n.id === node))
            throw new Problem("Choose a service and enter up to 1000 characters.");
          db.prepare("INSERT INTO reviews VALUES(?,?,?,?,?,?)").run(id,data.rev,user,node,message.trim(),now);
        }
        if (action === "approve") {
          if (role === "viewer") throw new Problem("Editor permission required.", 403);
          db.prepare("INSERT OR IGNORE INTO reviews VALUES(?,?,?,NULL,NULL,?)").run(id,data.rev,user,now);
        }
        return send(db.prepare(`SELECT author,node,message,saved FROM reviews
          WHERE id=? AND rev=? ORDER BY rowid DESC LIMIT 100`).all(id,data.rev));
      }
      if (action === "wait" && current.rev === data.rev && role === data.role) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            changes.off(id, finish);
            res.off("close", finish);
            resolve();
          };
          const timer = setTimeout(finish, 20000);
          changes.once(id, finish);
          res.once("close", finish);
        });
        if (res.destroyed) return;
        if (!access() || !db.prepare("SELECT name FROM sessions WHERE id=? AND expires>?").get(session, Date.now()))
          throw new Problem("Access ended.", 403);
        return send({ refresh: true });
      }
      if (action === "wait") return send({ refresh: true });
      if (action === "read") return send({ id, role, rev: current.rev, project: JSON.parse(String(current.body)), author: current.author });
      if (action === "save") {
        if (role === "viewer") throw new Problem("Read-only access.", 403);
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
