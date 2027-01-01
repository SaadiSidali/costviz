# CostViz collaboration server

Use Node 22.23 or newer with node:sqlite. Run `npm ci`, `npm run build:cloud` and `npm start`. Open http://127.0.0.1:4180. The default static build remains local-only.

This is a single-process service. Put an HTTPS proxy in front of the loopback listener before exposing it. Set HOST and PORT for other bindings. Keep COSTVIZ_DATA on persistent private storage outside dist (default cloud-data). Back up the SQLite database and WAL together using SQLite backup tools. Restrict requests at the proxy, including registration. Set COSTVIZ_REGISTRATION=closed after onboarding a private team. Usernames are local to this server. There is no email verification or password reset. Sessions expire after 24 hours. Never submit secrets in diagrams.

The server validates projects and compares revision numbers before saving. Project history is retained on disk. Monitor storage and back up before upgrading. To update prices, rebuild after pulling the pricing commit.
