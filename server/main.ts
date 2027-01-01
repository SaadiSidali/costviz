import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import sirv from "sirv";
import { cloudServer } from "./cloud";

const dir = process.env.COSTVIZ_DATA || "cloud-data";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(dir, "workspace.sqlite"));
const server = cloudServer(db, sirv("dist", { etag: true }));
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4180);
server.listen(port, host, () => console.log(`CostViz at http://${host}:${port}`));
