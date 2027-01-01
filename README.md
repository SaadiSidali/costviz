# Cost Viz

A visual cloud-cost playground built with React 19, TypeScript, Vite, Zustand, React Flow, and Three.js.

Interface decisions and component rules are documented in [design.md](design.md). Reuse the shared form fields for settings; native select/datalist menus are prohibited by a regression test.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. `npm run build` checks TypeScript and produces `dist/`; `npm test` runs the cost-model and input-validation tests. `npm run preview` serves the production build.

## GitHub and Pages

Repository: [SaadiSidali/costviz](https://github.com/SaadiSidali/costviz). For accounts and synced projects see the [optional collaboration server](docs/collaboration.md). The default build runs entirely in the browser. GitHub Pages serves the static `dist/` files. No application server, database, or deployment secrets are required.

There are three GitHub Actions workflows:

- **[Refresh pricing](https://github.com/SaadiSidali/costviz/actions/workflows/refresh-pricing.yml)** runs on demand from main. It fetches supported provider feeds, validates coverage, tests and builds, then commits changed pricing files to main. Select **Preview only** to inspect changes without pushing. Deployment stays separate.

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

- Open Templates → Architecture assistant to describe an app and preview monthly costs. CostViz uses an already available browser [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) model or local keyword matching. Check the selected design and sizing before loading.
- Templates → Local project versions saves independent named copies in this browser. Preview a version before restoring, or download JSON to move it to a different device.

- Open directly into your saved stack on a full-screen canvas. Services, usage, costs, comparisons, and service settings live in floating panels instead of a dashboard layout.
- Drag panel headers, use their chevrons to collapse them, or close/reopen them from the bottom toolbar. Click a move handle for directional buttons, or focus it and use arrow keys (Shift for larger steps). Positions and collapse states stay local, with separate layouts for compact and desktop viewports.
- Press **Ctrl+K** (or **Cmd+K**) to search services and commands. Arrow keys select an option; Enter runs it; Escape closes the menu. Choosing a new service enters placement mode: click the canvas to place it, press Enter to place at the cursor, or Escape to cancel. Right-clicking empty canvas also opens quick commands.

- Drag services onto the canvas, connect them, move them, and remove them. Services dodge collisions vertically, including when added or moved with the keyboard. Database replicas form a labelled stack beneath their primary and move with it; turn stacking off for independent positioning. Every instance retains its own plan, placement, configuration and cost.
- Browse 126 entries across infrastructure and AI providers, including Cloudflare Queues. SQL/NoSQL, cache, queues, search, analytics, monitoring, VM/serverless, Kubernetes, storage, DNS/CDN, load balancers, private networking and hosted LLMs are covered. See the [primer coverage map](docs/primer-coverage.md).
- Visible badges distinguish **Self-hosted**, **Managed service**, **Managed control plane** and research architecture budgets. A PostgreSQL engine on a Contabo/Hetzner VM remains self-hosted; managed object storage and managed hosting are separate products. [Provider and traffic notes](docs/providers-and-traffic.md) describe the scope.
- Click a service to slide in its draggable settings card with a live monthly cost. Host cards expose vCPU, RAM, disk and replicas; runtime services expose their own inputs. Select plans, edit unit prices and included allowances, or expand deployment notes. Custom host sizing uses an explicitly labelled proportional planning budget with a plan minimum, not automatic provider SKU matching. Sources are linked per service; archived and research systems are labelled clearly.
- Rich dropdowns show icons, plan capacity, base pricing and explanatory details. The service library filters by provider and operating model, with guidance on when to use managed, self-hosted or managed-control-plane services and what maintenance remains yours. Comparison and network pickers explain their alternatives. Arrow keys, Home/End and type-ahead navigate; Enter/Space select, Escape cancels, and Tab moves on. Reconfirming the selected plan preserves custom rates.
- Regions, zones and private-network names use the same rich picker, including a custom-value editor. Existing custom labels survive reload. Text, numeric, select and boolean settings share labelled components and control styling; empty private-network names still represent public routing.
- PostgreSQL/MySQL writers can add individually priced read replicas across zones. Self-hosted databases can add a failover standby; published managed HA plans include their standby without a second fee. Each replica has its own size, disk, region, zone and replication connection. Enter WAL/binlog transfer GB separately; a read replica is not an automatic-failover standby.
- Add hosted LLM API nodes for OpenAI, Anthropic, Google Gemini, DeepSeek, Mistral and Grok. Model menus show per-million input/output/cache rates and trade-offs. Shared calls per user, token averages and cache shares drive both comparisons; each node can receive a chosen percentage of calls. AI token charges have their own cost category, CSV column and dated source links. Compare any of the 17 model/tier presets directly.
- The guided AI planner asks whether you need chat, coding/agents, document analysis, image understanding or image creation. It budgets model steps/retries, document text, reference images, generated image tokens, search operations and optional routing overhead, with an itemized action list and per-task / 1K-task / monthly totals. Compatible model selection and active long-context pricing follow the task. Image-token and document assumptions remain editable.
- In **Compare stacks → Same AI task**, enter one batch (default: 1,000 images), then add individual models or **Add all compatible models**. A ranking table and detail cards automatically sort from cheapest to most expensive, showing the extra cost above the lowest estimate and joint-lowest badges for displayed ties. Every model receives the full task count, prompt, retries, document/reference inputs and extra actions. Image comparisons share exact 1K/2K square dimensions and a quality target, while displaying each provider's actual quality mapping and output-token budget. Google has no equivalent quality tier in the listed prices; equal visual quality is not assumed. Model-specific overrides stay attached when ranks change. Export the sorted models, assumptions, mappings and action rows as CSV; the scenario is saved locally without changing your stack.
- Save named AI comparisons such as Product images, Support chat and Coding through **Your AI comparisons**. The picker restores the full task, selected models and overrides. Edits to a selected named comparison save automatically; **Save as new comparison** makes an independent copy. Use Working draft before editing a different task, or copy the current comparison first. Rename, delete and Undo are available. Comparisons stay in this browser and use current catalogue prices when loaded.
- Additional frontier routes and Meta Llama models are available through OpenRouter, alongside direct GPT Terra, Claude Fable and OpenAI/Gemini image generators. All 17 original choices remain, with 17 additive API choices. ChatGPT Plus and editable Pro seat budgets are separate from application API usage.
- Click a connection or open **Connections** to set backend traffic in each direction, public/private routing, NAT/VPN/endpoints, and editable ingress/egress prices. Costs distinguish transfer and processing, including cross-zone and cross-region hops.
- Use **All routes** to isolate a connection and read both directions. Blue arrows travel from source to destination and orange arrows return. Active internet paths are blue and private paths are green. Idle routes are dotted gray. Entered GB take precedence over illustrative viewer requests and responses. Workload previews do not add charges. Pause and reduced motion keep the static directions visible in both views.
- Adjust monthly users, downloads per user, file size, stored data, API calls, uploads, cache hits, and traffic variation.
- Inspect the cost breakdown and low/high traffic scenarios. Toggle eligible free allowances; switch to a yearly projection of 12 equal months.
- Open **Compare stacks** to detect every current service, then keep or swap any combination. Choose managed equivalents or dedicated VPS hosting for self-hosted software; SQL replicas follow their writer. Compare the combined stack, including ingress, egress and processing, then **Apply alternative to current stack**. Apply saves the previous stack in comparisons for recovery. Missing cross-provider transfer GB and Pub/Sub throughput suppress savings claims. Unsupported services remain visibly kept. See [comparison matching and limits](docs/current-stack-comparisons.md).
- Save the current builder as a comparison snapshot, edit the builder, and compare the new version with the saved architecture. Snapshots retain service settings while using the current shared sliders. Save names come from the builder's stack-name field. Saved snapshots persist locally and can be removed. Export the comparison as CSV with both configurations and all shared assumptions.
- Provider outlines are the default in both 2D and 3D. Open **View settings** from the bottom toolbar or Ctrl/Cmd+K to independently show/hide provider, region, VPC/network and availability-zone boundaries, service details and connection labels. Turn every boundary off for a plain service diagram. Preferences stay in this browser. **Arrange by provider** uses the selected levels and separates cards without changing settings or prices. See [canvas controls and layout](docs/canvas-visibility-and-layout.md).
- Optional inner boundaries use the configured **region → VPC/network → availability zone** placements. Azure uses VNet labels. Connection labels can display **same AZ**, **cross-AZ**, **cross-region**, **cross-network**, **Internet** and cross-provider paths. Hiding a label or boundary leaves the underlying placements and charges intact; the Connections inspector always retains full details. Matching network labels do not provision connectivity or guarantee free traffic.
- The 3D view handles missing module loads and graphics failures with recovery controls that keep the stack available in 2D. Editing a mounted scene and pausing traffic reuse its renderer; leaving 3D releases its graphics context.
- Actual service, provider, project or host artwork appears in the library, canvas, 3D labels, estimates, templates and comparison. Asset sources and notices are in `public/icons/README.md`.
- Explore the same architecture in an on-demand Three.js view. Drag to orbit, scroll to zoom, and click blocks to configure services. A WebGL failure leaves the 2D editor usable.
- The 3D view uses recognisable service models: racks for servers, cylinders for databases, buckets for object storage, disk enclosures, cache memory, message queues, routers, CDN clouds, discovery globes, search lenses, analytics charts, monitoring screens, container clusters and AI/function processors. Model parts share provider accents and open the existing inspector when clicked. Shapes illustrate roles; hardware counts and capacities come from settings. See [3D model notes](docs/3d-service-models.md).
- Start from AWS, Cloudflare edge, Kubernetes, or blank templates, or choose any of the 16 free Hello Interview problems. Each problem has single-VPS, hybrid and separate managed AWS/Azure/Google Cloud starters (80 variants), with monthly previews, source links and scale limits. Load a starter to compare its detected services, or save starters as named comparison snapshots. See [coverage and assumptions](docs/hello-interview-starters.md). The current project saves automatically to local browser storage. CSV exports include inputs and assumptions; JSON exports preserve the stack.

## Pricing model

The pricing refresh updates direct API estimates via LiteLLM and OpenRouter routes via its models endpoint. It includes Standard/global direct API rates, provider-specific long-context thresholds, short-TTL cache writes, and separate DeepSeek peak/off-peak choices. Input includes system prompts and history; output must include billable reasoning. Cached reads, cache writes and uncached input are disjoint portions of total input. Model tokenizers, output lengths, context limits and quality differ; equal token counts do not prove equivalent capability. No API keys or billable inference calls are used. See [LLM pricing notes](docs/llm-pricing.md).

The Zustand store in `src/store/workspace-store.ts` shares the active project, billing period, notices and pricing across panels. The app fetches and validates `public/pricing.json` at startup and keeps it in memory until reload. Failed requests retry once, then show a manual retry button. The catalogue also bundles `public/provider-pricing.json`: scoped region/SKU references with individual review dates, covering all six external providers. This is **not a live provider-pricing API** or an exhaustive price list. Run `npm run pricing:refresh` to pull selected AWS, Azure, Hetzner, Google Cloud, Contabo and Cloudflare prices. See [pricing sources and refresh instructions](docs/pricing-sources.md).

The catalogue adds per-plan reference rates and **editable planning budgets** in `src/config/catalog.ts`. Published selections show their region, SKU, date, source and minimum disk allocation. Unsupported regions, custom sizing and overrides remain planning estimates. Defaults use USD and 730 running hours/month; European host plans retain their quoted location. Generic capacity plans, enterprise budgets and services outside the imported scope require your own rates. R2 defaults to the current $0.015/GB-month rate; a separate dated plan offers the announced $0.0185 rate for new subscriptions from January 1, 2027. Existing-subscription transition terms differ. Every unit price can be overridden locally.

An explicit **CloudFront → S3** edge activates automatic cache modeling: cache hits reduce origin GETs, origin transfer is free, and CloudFront bills viewer delivery. Other CDN origins require explicit backend traffic and disabling automatic viewer delivery on the internal bucket. Global object capacity is divided equally across buckets; downloads only across viewer-enabled buckets. Each API service independently receives the entire API request volume.

Connections add explicitly entered **additional backend GB/month**, independently in each direction. Provider, private-network name, region and availability zone determine the default marginal transfer class; all route prices are editable. Selecting a gateway includes its network legs and per-GB processing; its base fee is billed once per provisioned resource. Ingress transfer is generally free, while processing may be charged. Matching network names across providers never makes traffic free. Avoid entering the same bytes both as viewer downloads and as backend traffic, or on overlapping logical and physical routes. GB/MB inputs represent GiB/MiB; verify provider billing units.

Comparison alternatives are evaluated separately: **each stack gets the full shared workload**, rather than dividing traffic between the two cards. Each alternative assumes its own unused eligible allowances; these are not simultaneous deployments with a pooled quota. Storage-only presets exclude API compute and databases. Comparing full stacks does not establish equivalent capacity, features, or performance. Estimates that round to the same displayed cent are treated as a tie. Changing shared usage never changes a saved architecture's configuration or overwrites the builder's services.

Free allowances assume an eligible account with no outside usage; repeated products share modeled quotas within an alternative. Workers Paid fees and request/CPU inclusions are shared per selected plan even with the optional allowance switch off. Hetzner/Contabo paid storage and traffic inclusions also apply with that switch off: shared object-storage base fees are charged once, and viewer downloads consume included outbound traffic before additional backend routes. Monthly VM/LB budgets apply per replica. Explicit route egress-rate overrides use flat marginal pricing; other providers' backend routes retain marginal planning rates without account transfer allowances. The range is a **traffic sensitivity scenario**, not a confidence interval: viewer/API/backend traffic and scanned query data vary, while provisioned resources and stored data stay fixed. Autoscaling and capacity adequacy are not predicted.

Unconfigured infrastructure/traffic, detailed database I/O/RU/IOPS, burst credits, retention/early deletion, EKS Auto Mode, contract discounts, credits, taxes and capacity guarantees are excluded. Use editable monthly budgets for licenses/support. No cloud accounts are connected and no infrastructure is provisioned. Existing drafts and comparison snapshots are migrated without replacing their architecture; the old unused PostgreSQL cluster count is normalized to its original single-host bill.

## Loading and configuration

Production builds use React's production runtime even when the shell sets NODE_ENV to development. The main workspace and React load first. Chrome can defer offscreen service icons. The service inspector, connections, pricing details, starter templates, stack comparison, AI comparison and Three.js view load on demand. Closing stack comparison preserves its snapshots and stops recalculating alternatives.

Use named values from [the typed configuration](src/config/values.ts) in components. For example, compare a plan's billing model with `Billing.host`, a provider with `ProviderName.hetzner`, and a service kind with `Service.s3` from [the catalogue](src/config/catalog.ts). Persisted values keep their existing spelling. Add feature options to the relevant module under `src/config/` and import it directly so optional tools stay out of the initial bundle.

## Project layout

- `src/config/catalog.ts` defines services, providers and plans. `src/config/defaults.ts` holds workload defaults and validation limits.
- `src/config/ai.ts`, `src/config/inspector.ts`, `src/config/traffic.ts` and `src/config/templates.ts` define feature-specific options.
- `src/utils/format.ts` and `src/utils/downloads.ts` handle formatting and exports.
- `src/models/model.ts`: project types, templates and runtime validation/migration.
- `src/utils/pricing/estimate.ts`, `src/utils/pricing/billing.ts`, `src/utils/pricing/network.ts`: service prices, account allowances, traffic and processing.
- `src/components/services/ServiceInspector.tsx`, `src/components/network/Connections.tsx`: editable plans, deployment settings, unit rates and backend routes.
- `src/components/shared/RichSelect.tsx`, `src/styles/rich-select.css`, `src/components/services/service-choices.tsx`: shared detailed pickers, keyboard/focus behavior and plan/provider option metadata.
- `src/components/shared/SettingsField.tsx`, `src/styles/form-controls.css`, `src/utils/field-options.ts`: shared labels, text/numeric/select/custom-value fields, switches and control tokens; Connections reuses these instead of depending on the inspector.
- `src/components/services/ManagementBadge.tsx`, `src/components/canvas/TrafficEdge.tsx`, `src/components/canvas/TrafficLegend.tsx`, `src/utils/canvas/route-appearance.ts`: operating-model labels, directional ingress styles, internet activity and its key/pause control.
- `src/tests/model.test.ts`: pricing examples, connection semantics, extremes, and malformed data.
- `src/components/workspace/App.tsx`: service library, React Flow editor, usage inputs, estimate and dialogs.
- `src/components/canvas/Scene3D.tsx`: lazy-loaded visualization with renderer/resource cleanup.
- `src/components/comparison/Comparison.tsx`: side-by-side estimates, saved architecture snapshots, shared billing-period/allowance controls, and comparison export.
- `src/components/services/ServiceIcon.tsx`: original local provider SVGs and the audience icon.
- `src/components/workspace/FloatingPanel.tsx`, `src/utils/canvas/panel-position.ts`: panel movement, collapse, local layout, and viewport bounds.
- `src/components/workspace/CommandMenu.tsx`: searchable keyboard command menu and service placement entry points.
- `src/styles/workspace.css`: the canvas-first workspace and floating controls.
- `src/styles/styles.css`: responsive interface and reduced-motion support.
- `public/pricing.json`: rates, metadata, and official references.
- `src/utils/database.ts`, `src/components/services/DatabaseTopology.tsx`, `src/utils/locations.ts`: writer/replica validation, topology controls and provider zone labels.
- `public/provider-pricing.json`, `scripts/refresh-pricing.mjs`: regional base references and their repeatable public-feed refresh.

Project data stays on the device. If a stored draft is invalid, its original JSON is kept under `costviz:recovery` before a fresh draft is created. Saved comparison snapshots use `costviz:comparisons:v1`; invalid saved comparisons are backed up under `costviz:comparisons:recovery`. Export important stacks; browser data can be cleared. Google Fonts is the only optional external presentation resource; system sans-serif is the fallback. No analytics or application backend is included.

Provider references: [S3](https://aws.amazon.com/s3/pricing/), [CloudFront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/), [Lambda](https://aws.amazon.com/lambda/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/), [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [EKS](https://aws.amazon.com/eks/pricing/).
