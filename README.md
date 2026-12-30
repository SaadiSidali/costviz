# Cost Viz

A visual cloud-cost playground built with React 19, TypeScript, Vite, TanStack React Query, React Flow, and Three.js.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. `npm run build` checks TypeScript and produces `dist/`; `npm test` runs the cost-model and input-validation tests. `npm run preview` serves the production build.

## GitHub and Pages

Repository: [SaadiSidali/costviz](https://github.com/SaadiSidali/costviz). The app runs entirely in the browser; GitHub Pages serves the static `dist/` files. No application server, database, or deployment secrets are required.

There are two GitHub Actions workflows:

- **Tests** (`.github/workflows/tests.yml`) installs locked dependencies and runs `npm test` on every push to `main`.
- **Deploy GitHub Pages** (`.github/workflows/deploy-pages.yml`) runs only through `workflow_dispatch`. In the repository, open **Actions → Deploy GitHub Pages → Run workflow**, choose **main**, then click **Run workflow**. It installs dependencies, runs tests, builds the site, and publishes the static artifact. Pushing to `main` does not deploy the site.

GitHub Pages uses **GitHub Actions** as its publishing source. Once you run the deployment, the site URL is [saadisidali.github.io/costviz/](https://saadisidali.github.io/costviz/). Only `main` can deploy. The build reads Pages' base path, so assets, pricing JSON, service images, and home links work under `/costviz/`.

To check that subdirectory build locally:

```sh
npm run build -- --base=/costviz/
npm run preview -- --base=/costviz/
```

Open `http://localhost:4173/costviz/`. The ordinary development server still runs at the root URL printed by `npm run dev`. Provider logos retain their owners' trademarks and usage conditions; see `public/icons/README.md`.

## What you can do

- Open directly into your saved stack on a full-screen canvas. Services, usage, costs, comparisons, and service settings live in floating panels instead of a dashboard layout.
- Drag panel headers, use their chevrons to collapse them, or close/reopen them from the bottom toolbar. Click a move handle for directional buttons, or focus it and use arrow keys (Shift for larger steps). Positions and collapse states stay local, with separate layouts for compact and desktop viewports.
- Press **Ctrl+K** (or **Cmd+K**) to search services and commands. Arrow keys select an option; Enter runs it; Escape closes the menu. Choosing a new service enters placement mode: click the canvas to place it, press Enter to place at the cursor, or Escape to cancel. Right-clicking empty canvas also opens quick commands.

- Drag services onto the canvas, connect them, move them, and remove them. Clicking a library item lets you place it without dragging. Each service can appear once; EKS worker count is configurable.
- Estimate S3, R2, CloudFront, Lambda, Workers Paid, custom-hosted PostgreSQL, and an EKS standard-support cluster including worker compute and disks.
- Adjust monthly users, downloads per user, file size, stored data, API calls, uploads, cache hits, and traffic variation.
- Inspect the cost breakdown and low/high traffic scenarios. Toggle eligible free allowances; switch to a yearly projection of 12 equal months.
- Open **Compare stacks** to compare two architectures using the same live workload. Start with S3 + CloudFront versus R2, direct S3, full starter stacks, or your current canvas. The lower central estimate, savings, cost categories, ranges, and service lists update together.
- Save the current builder as a comparison snapshot, edit the builder, and compare the new version with the saved architecture. Snapshots retain service settings while using the current shared sliders. Save names come from the builder's stack-name field. Saved snapshots persist locally and can be removed. Export the comparison as CSV with both configurations and all shared assumptions.
- Original AWS, Cloudflare, PostgreSQL, and Kubernetes SVG icons appear in the library, canvas, 3D labels, estimates, templates, and comparison. Asset sources and notices are in `public/icons/README.md`.
- Explore the same architecture in an on-demand Three.js view. Drag to orbit, scroll to zoom, and click blocks to configure services. A WebGL failure leaves the 2D editor usable.
- Start from AWS, Cloudflare edge, Kubernetes, or blank templates. The current project saves automatically to local browser storage. CSV exports include inputs and assumptions; JSON exports preserve the stack.

## Pricing model

React Query fetches and caches the versioned, runtime-validated `public/pricing.json` snapshot. It includes provider source URLs and the review date, December 30, 2026. This is **not a live provider-pricing API**. Edit the snapshot and update its query key/date when refreshing prices.

The model assumes US East (N. Virginia), US CloudFront delivery, USD, 730 running hours/month, S3 Standard, R2 Standard, x86 Lambda, and the Workers Paid plan. PostgreSQL hosting/disk and EKS worker/disk prices are **editable illustrative inputs**, not provider quotes. R2 uses the announced $0.0185/GB-month new-subscription rate effective January 1, 2027; eligible existing subscriptions may have lower rates until March 15, 2027. R2 rounds billable storage and operation units.

An explicit **CloudFront → S3** edge activates CDN billing: cache hits reduce S3 GET operations, S3-to-CloudFront transfer is free, and viewer bandwidth is billed by CloudFront. Without that edge, S3 incurs direct internet delivery charges. A disconnected CloudFront node costs zero in this model. Other edges document the architecture; they do not route or multiply traffic.

When both buckets are present, total storage, download requests, uploads, and delivery bytes are split equally. Each serverless service receives the entire API request volume independently. Uploads × average file size estimate ingress, which is free in this model. Uploads are assumed to go directly to storage. API response bytes and compute-to-storage transfer are not modeled. GB/MB inputs represent GiB/MiB; check provider billing-unit conventions before budgeting precisely.

Comparison alternatives are evaluated separately: **each stack gets the full shared workload**, rather than dividing traffic between the two cards. Each alternative assumes its own unused eligible allowances; these are not simultaneous deployments with a pooled quota. Storage-only presets exclude API compute and databases. Comparing full stacks does not establish equivalent capacity, features, or performance. Estimates that round to the same displayed cent are treated as a tie. Changing shared usage never changes a saved architecture's configuration or overwrites the builder's services.

Free allowances assume an eligible account with no other usage consuming the quotas. Workers Paid always includes its subscription allowances, even with the optional allowance switch off. The range is a **traffic sensitivity scenario**, not a statistical confidence interval: traffic changes by the chosen percentage while provisioned capacity and stored data remain fixed. Autoscaling and capacity adequacy are not predicted.

Excluded: taxes, credits, commitments, support, NAT, load balancers, public IPv4, API Gateway, observability, backups, database I/O/burst credits, cross-region/cross-zone transfers, EKS extended support/Auto Mode, and CloudFront flat-rate plans. No cloud accounts are connected and no infrastructure is provisioned.

## Project layout

- `src/model.ts`: catalog, templates, calculation, formatting, validation.
- `src/model.test.ts`: pricing examples, connection semantics, extremes, and malformed data.
- `src/App.tsx`: service library, React Flow editor, usage inputs, estimate and dialogs.
- `src/Scene3D.tsx`: lazy-loaded visualization with renderer/resource cleanup.
- `src/Comparison.tsx`: side-by-side estimates, saved architecture snapshots, shared billing-period/allowance controls, and comparison export.
- `src/ServiceIcon.tsx`: original local provider SVGs and the audience icon.
- `src/FloatingPanel.tsx`, `src/panel-position.ts`: panel movement, collapse, local layout, and viewport bounds.
- `src/CommandMenu.tsx`: searchable keyboard command menu and service placement entry points.
- `src/workspace.css`: the canvas-first workspace and floating controls.
- `src/styles.css`: responsive interface and reduced-motion support.
- `public/pricing.json`: rates, metadata, and official references.

Project data stays on the device. If a stored draft is invalid, its original JSON is kept under `costviz:recovery` before a fresh draft is created. Saved comparison snapshots use `costviz:comparisons:v1`; invalid saved comparisons are backed up under `costviz:comparisons:recovery`. Export important stacks; browser data can be cleared. Google Fonts is the only optional external presentation resource; system sans-serif is the fallback. No analytics or application backend is included.

Provider references: [S3](https://aws.amazon.com/s3/pricing/), [CloudFront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/), [Lambda](https://aws.amazon.com/lambda/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/), [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [EKS](https://aws.amazon.com/eks/pricing/).
