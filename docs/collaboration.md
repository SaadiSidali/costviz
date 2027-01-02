# CostViz collaboration server

Use Node 22.23 or newer with node:sqlite. Run `npm ci`, `npm run build:cloud` and `npm start`. Open http://127.0.0.1:4180. The default static build remains local-only.

This is a single-process service. Put an HTTPS proxy in front of the loopback listener before exposing it. Set HOST and PORT for other bindings. Keep COSTVIZ_DATA on persistent private storage outside dist (default cloud-data). Back up the SQLite database and WAL together using SQLite backup tools. Restrict requests at the proxy, including registration. Set COSTVIZ_REGISTRATION=closed after onboarding a private team. Usernames are local to this server. There is no email verification or password reset. Sessions expire after 24 hours. Never submit secrets in diagrams.

The server validates projects and compares revision numbers before saving. Project history is retained on disk. Monitor storage and back up before upgrading. To update prices, rebuild after pulling the pricing commit.

Open Cloud, register and upload the current stack. Under Share & manage access, grant a username access or create a seven-day link. Recipients sign in before joining. All members can export previous revisions. Editors and owners can restore one as a new revision. Remove members and revoke outstanding links separately.

Public templates are opt-in. Publishing makes the owner username and full saved project snapshot publicly downloadable on this server, including custom prices, names and usage. Comments, members and other revisions stay private. Unpublishing stops future downloads but cannot recall copies. Reopen the catalogue to refresh listings.

Live sessions merge independent edits. On conflict, export or fork your draft before returning to the local canvas and reopening the shared copy. Reloading ends the browser session. Wait for Live before leaving.
