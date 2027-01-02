# CostViz product plan

Help people design infrastructure, estimate spending, simulate growth and compare trade-offs. Keep local use available without an account. These are proposals, including extensions to existing features.

## Delivery roadmap

| Phase | Focus | Deliverables |
| --- | --- | --- |
| 1 | Financial planning | Monthly budgets, warnings, unit economics, growth charts, forecasts and SaaS profitability (complete) |
| 2 | Self-hosting | Shared VPS, nested containers and resource allocation |
| 3 | Optimization | Savings recommendations, rightsizing and break-even analysis |
| 4 | Canvas productivity | Undo and redo, grouping, multi-select and automatic layout |
| 5 | Traffic simulation | Live workloads, request propagation and bottlenecks |
| 6 | Reliability | Failure simulation, availability and architecture review |
| 7 | Pricing accuracy | Automatic updates, regional rates and historical prices |
| 8 | Import and export | Docker Compose, Terraform, PDF and diagram exports |
| 9 | AI assistance | Architecture generation, optimization and explanations |
| 10 | Collaboration | Cloud projects, sharing, teams and version history |

## Top ten product priorities

1. Shared VPS and container resource planning
2. Interactive traffic and user growth simulation
3. Automatic cost optimization recommendations
4. Monthly budget and overspending warnings
5. Cost vs. user growth charts
6. Architecture bottleneck detection
7. Server failure and recovery simulation
8. Visual cost heatmap
9. Docker Compose and Terraform import
10. AI architecture generation

## Feature backlog

### 1. Cost estimation and financial planning

- [x] Monthly budget with overspending warnings
- [x] Cost per user, request, transaction and customer
- [x] Interactive cost vs. traffic charts
- [x] Growth forecasts over 12, 24 and 36 months
- [x] Architecture break-even intervals and one-time migration payback in Compare stacks
- [x] Preview the three lowest-priced complete single-service replacements matching service and hosting filters, ranked by whole-stack monthly cost.
- [ ] Optimize combinations under capacity and reliability constraints.
- [x] Preview reserved compute, savings commitments and spot fallback using user-supplied eligibility, discounts and contract terms. Assumes steady usage.
- [x] Model monthly quotes in ten currencies using supplied exchange rates, negotiated percentage discounts, credits and tax or VAT.
- [x] Allocate monthly charges by environment, project, team or feature, including unassigned costs. Save per-environment budgets and show overruns.
- [x] Include engineering rates, one-time migration hours and monthly maintenance on both sides in Compare stacks.
- [x] SaaS profitability and gross margin
- [x] Record historical monthly estimates for new comparison snapshots and reprice the original workload against current rates.
- [x] Record, change or clear a monthly bill on a saved comparison and measure dollar and percentage variance from its original estimate.
- [x] Save service unit prices and allowances with new comparison quotes and highlight changes at the original usage. Excludes tier schedules and route-specific rates.

### 2. Intelligent optimization

- [x] Preview monthly savings and rightsize a host from its declared container reservations.

- Detect oversized and underused resources from supplied utilization. Recommend equivalent providers, consolidation or separation, caching, storage lifecycle policies and cheaper transfer paths.
- Compare serverless and dedicated hosting. Find minimum viable capacity and the lowest cost meeting reliability requirements.
- Rank actions by savings and effort. Explain trade-offs, preview combined savings and support reversible application.

### 3. Traffic and workload simulation

- [x] Interactive requests per second, equal splits over shortest audience paths and per-service bottleneck limits in Usage.

- [x] Play, pause, rewind and scrub a week of hourly traffic with daily peaks, weekend dips, launch spikes or gradual growth at three playback speeds.
- [x] Simulate exponential viral growth with a configurable doubling time and peak requests per second.
- [x] Replay 1–168 consecutive hourly request rates from a local hour,rps CSV and project costs at the selected hour.
- [x] Estimate concurrent demand from mean service time. Apply the tighter of measured throughput and connection pool capacity and display spare requests/s.
- [x] Split demand into reads and writes, serve cached reads locally and propagate misses and writes through capacity limits and merges.
- [x] Model independent timeouts and up to ten retries per service. Count attempts against capacity and forward successful requests only.
- [x] Add daily scheduled request bursts across midnight to any scenario, including CSV playback and its cost projection.
- [x] Replay capacity overflow through bounded hourly queues with read/write mix, downstream processing, dropped counts and deterministic rewind.
- [x] Live monthly cost at the selected hour’s sustained API request rate, with other workload inputs held constant.
- [x] Trace directed per-link request rates through the stack with healthy baselines.

### 4. Performance and capacity

- [x] Show required Mbps and IOPS from average request size and disk operations. Apply measured network and disk limits alongside request and connection capacity.
- [x] Estimate average CPU and working memory demand and cap throughput using measured CPU time, service duration and memory per attempt.
- [x] Limit database demand by measured query throughput and show active user capacity per service, including retry overhead.
- [x] Replay hourly autoscaling using per-replica benchmarks, target utilization and replica ceilings. Reduce average capacity during cold starts and scale back to one warm replica at idle.
- [x] Flag bottlenecks, remaining capacity and predicted storage exhaustion in the simulator.
- [x] Show editable throughput sensitivity ranges around the tightest benchmark and optionally replay at the lower limit.

### 5. Canvas and diagrams

- [x] Undo and redo up to 50 project edits per session through shortcuts and the command menu.
- [x] Ctrl/Cmd-click multiple nodes. Use Group selected nodes, Select whole group and Ungroup nodes in the command menu.
- [x] Automatic layout by provider or request flow, available through the command menu.
- [x] Toggle 24 px grid snapping for 2D dragging in View settings. Overlap prevention takes priority.
- [x] Align and distribute selected cards in a row or column with equal gaps. Reject colliding layouts without changing the stack.
- [x] Copy, paste and duplicate selected services and internal links with Ctrl/Cmd+C, V or D. The clipboard stays in this tab. Include required database writers and gateways.
- [x] Lock and unlock selected nodes against dragging, including stacked database families. Explicit layout commands still apply.
- [x] Bulk assign or clear environment, team, project and feature labels on selected services from Costs in one undoable edit.
- [x] Search existing services in Quick command by label, ID, provider or region and zoom to the matching node in 2D.
- [x] Toggle an interactive cost minimap in View settings. Gray indicates zero or unpriced nodes. Blue darkens at 10% and 25% of monthly cost.
- Colors, notes, headings, resizable and collapsible containers, nested diagrams, reusable groups, linked canvases, layers and presentation mode.
- Editable paths and bends, dense routing, merged parallel links, ports, HTTP, gRPC, TCP, WebSocket, messaging, payloads, transfer costs, end-to-end traces and synchronous vs. asynchronous links.
- Views for architecture, cost, traffic, utilization, latency, reliability, security, capacity and savings.

### 6. 3D visualization

- Detailed racks and machines, buildings, geographic environments, world map and interregional links.
- Animate scaling, queues, status lights, utilization, failures and recovery.
- Exploded views, camera presets, first-person exploration, walkthroughs, video exports, editing, lighting and device quality settings.

### 7. Reliability and failure simulation

- [x] Take individual services offline, compare healthy traffic, flag lost paths and restore services in the request simulator.

- [x] Add provider-specific regional or availability-zone outages to the current simulation.
- [x] Cut or restore individual network links and recompute shortest surviving routes independently of service outages.
- [x] Forecast disk exhaustion from occupied capacity and net growth. Reroute from the first full hour and compare with the healthy baseline.
- [x] Trace minimum and maximum cumulative service and network times over active shortest audience paths. Excludes queue and retry delays.
- [x] Show lost dependencies, extra failover traffic and per-service user equivalents from supplied request rates. Report single points of failure and suggest independent routes.
- [x] Compare active-active and active-passive assumptions against recovery time and data-loss targets. Estimate annual availability, downtime exposure and incremental recovery costs.

### 8. Architecture review

- [x] Detect single points of failure by removing each reachable service and reporting downstream services that lose every audience path.

- [x] Check hourly service budgets against current and maximum replica charges using an editable replica-hour rate.
- Check public databases, backups, single targets, expensive routes, missing caches, connection limits, unconsumed queues, storage, replica placement and disconnected services.
- Explain severity, impact and corrections. Publish scoring rules for efficiency, reliability, scalability, security, maintainability and overall score.

### 9. Provider and service catalogue

- Add or deepen Oracle, IBM, Alibaba, Tencent, Scaleway, OVHcloud, Vultr, Linode/Akamai, DigitalOcean, Hetzner, Contabo, Railway, Render, Fly.io, Vercel, Netlify, Coolify, Supabase, Neon, PlanetScale, Upstash, Backblaze, Wasabi, Bunny.net, MongoDB Atlas, Aiven, Elastic Cloud and Grafana Cloud.
- Cover physical servers, bare metal, GPUs, Kubernetes pools, registries, CI/CD, email, SMS, OTP, push, authentication, payments, DNS, domains, certificates, WAF, DDoS protection, secrets and backups.
- Extend logs, monitoring, error tracking, video, image processing, maps, vector databases, warehouses, ETL, IoT, WebSockets and custom APIs.

### 10. Self-hosting and VPS planning

- [x] Named containers inside each host with CPU, RAM and disk allocations, manual overhead reservations and overcommit warnings.
- [ ] Distribute workloads automatically across hosts.
- Compare Compose and Kubernetes, reverse proxies, shared databases and Redis, backup storage, maintenance and shared vs. dedicated hosts.
- [x] Compare the whole stack with owned hardware, including power, upkeep, depreciation, lifetime savings and cash break-even month.

### 11. AI and LLM planning

- Refresh prices, estimate tokens from text and files, model caching, batches, streaming, reasoning, transcription, speech, video, embeddings, fine-tuning, vector storage and RAG.
- Include tool calls, multi-agent workflows, growing histories, fallback, retries and routing. Compare quality, latency and cost using supplied benchmarks.
- Estimate GPU memory, quantization, model size, tokens per second, concurrency, multi-GPU inference, utilization, idle costs, power, rental, ownership and API break-even.
- Calculate cost per conversation, image, document, coding session and subscriber. Model target margins, free usage and token limits.

### 12. Architecture comparisons

- Compare multiple complete stacks side by side. Highlight additions, removals and edits. Rank cost, performance and reliability with user weights.
- Vary traffic, regions and providers. Compare managed vs. self-hosted including maintenance, monoliths vs. microservices and serverless vs. VPS.
- [x] Compare crossover intervals, payback, net savings and ROI over 1–120 months at constant usage.
- Save named versions, freeze rates and export reports.

### 13. Pricing engine

- [x] Refresh direct text and image model prices via LiteLLM with provider checks, cache pricing, context tiers and DeepSeek peak periods.

- [x] Fetch OpenRouter route prices, including Meta Llama, prompt/output, cache, search and long-context charges.

- [x] Refresh Cloudflare R2 Standard pricing, allowances and subscription transition from the official pricing table.

- [x] Fetch Google Cloud SQL Iowa on-demand CPU, RAM, zonal and HA SSD rates and internet egress.

- [x] Fetch Contabo monthly USD contracts from the official pricing overview. Keep hardware assumptions separate.

- [x] Show base and regional snapshot dates separately in the pricing dialog and printable report, with provider review ranges in the dialog.

- [x] Run Refresh pricing on demand in GitHub Actions for all six regional providers and 34 AI entries. Source configuration holds hardware metadata and links only. Preview changes or commit validated snapshots to main.

- [x] Compare downloaded prices with existing coverage and reject missing, duplicate, stale or malformed regional rates before writing snapshots.

- [x] Use each regional reference’s own verification date when deciding whether an announced rate is active.

- [x] Inspect current stack pricing sources, reference age, planning assumptions and custom rates. Flag missing dates and references at least 90 days old. Editable PostgreSQL host rates have no catalogue verification date.

- Synchronize rates, show individual verification dates, freshness, confidence and sources. Keep snapshots and notify about changes.
- Support regional pricing, shared allowances, progressive tiers, minimum durations, second/minute billing and calendar months.
- Custom providers, services, formulas, CSV rates and project overrides. Expand formulas, flag gaps and reconcile invoices.

### 14. Projects and collaboration

- [x] Invite registered members, join by password-protected or open invitation, change roles, revoke links and export or restore prior revisions.

- [x] Sign in, upload a private project, sync edits in real time, merge independent changes, preserve conflicts and return to the separate local draft.

- [x] Server-side project membership, viewer/editor permissions, optional password-protected invitation links, contributor history and live change notifications.

- [x] Optional Node and SQLite project service with password accounts, private projects, persisted revisions and stale-write rejection.

- [x] Save independent named versions in this browser, preview and restore them, export JSON and confirm deletions.
- [x] Search local versions by name, folder and tags with diagram thumbnails. Shared projects record history automatically.
- [x] Project teams can comment on services. Owners and editors can approve the current saved revision. Refresh the review panel for the latest 100 entries.
- [x] Publish or withdraw a specific stack snapshot in the server’s public template catalogue. Visitors can download the latest 100 listings without an account.

### 15. Import and export

- [x] Validate and preview CostViz stack JSON locally in Templates before loading.
- [x] Inspect service names, container lists and monthly estimates for imported inventories before replacing the canvas.

- [x] Import Compose YAML or JSON into a single example VPS, using service names, replica counts and CPU/RAM limits. Review resource gaps and networking manually.
- [x] Import selected AWS, Azure and Google Cloud inventory from .tf.json or terraform show -json plans and state. Use catalogue defaults, discard resource attributes and report skipped types.
- [x] Import Kubernetes Pods, Deployments, StatefulSets and ReplicaSets from YAML or JSON for shared-host sizing. Report unsupported kinds and omit environment data.
- Import native Terraform HCL, Helm, CloudFormation, Bicep, Mermaid, Draw.io, billing CSV, Prometheus, OpenTelemetry and read-only cloud inventories.
- [x] Export static SVG diagrams with routed links and monthly costs from Costs.
- [x] Print an architecture report or save it to PDF through the browser, including workload assumptions and monthly charges by service.
- [x] Download a self-contained HTML report from print preview with embedded diagram, usage and pricing dates.
- [x] Export a Mermaid flowchart with directed connections from Costs.
- [x] Download Markdown reports with workload assumptions, embedded Mermaid diagrams and monthly service costs.
- [x] Export a PNG of the routed cost diagram, up to 4096 pixels on the longer side.
- [x] Export uncompressed Draw.io XML with editable nodes, canvas positions and directed connectors.
- [x] Export host containers as a Compose draft with CPU and memory limits. Image variables require explicit configuration.
- [x] Export a Kubernetes Deployment draft per planned container. Review placeholder images and rounded-up resource requests before use.
- [x] Export dated quotations for a recipient as printable HTML or PDF with adjustments, currency conversion and the original service breakdown.
- Export Excel, Terraform and slides. Require review before deploying generated configurations.

### 16. Architecture assistant

- [x] Match descriptions to starter designs using installed browser AI with keyword fallback. Compare costs, set user and budget assumptions, filter managed HA options and preview before loading.

- [x] Preview constrained edits to the current stack using plain-language user counts, monthly budgets and flow layout. Confirm before publishing a replacement to a shared canvas.
- [x] Explain traffic paths and monthly charge components, check budgets, download a text review and preview a lower-cost replacement for the largest charge when comparable usage is available.
- [x] Explore user growth interactively. Explain request and download demand, identify the largest charge change and suggest assumptions to verify against logs.

### 17. Templates

- Budget, balanced and highly available variants for multi-tenant SaaS, subscriptions, CRM, stores, marketplaces, inventory, social, chat, communities, streaming, image hosting, multiplayer, leaderboards and matchmaking.
- Mobile APIs, auth, push, chatbots, RAG, image generation, agents, analytics, warehouses, events, ERP, internal tools, documents, WordPress, Laravel, Next.js, Django, CI/CD, monitoring and logging. Include MVP through production stages.

### 18. Learning and system design

- Guided tutorials, interviews, budget, scalability and recovery challenges, grading, quizzes and progress tracking.
- Explain services and removal impacts. Include a glossary, patterns, anti-patterns, beginner and advanced modes and a walkthrough from one to ten million users.

### 19. User experience

- Themes, mobile editing, tablet layouts, touch controls, density, docking, resizing, focus mode and shortcuts.
- Recent and favorite services, drag from search, presets, inline costs, onboarding, contextual help, progressive disclosure and empty states.
- Accessibility, color-blind-friendly views, localization and offline PWA.

### 20. Engineering

- [x] Separate fixed AI billing examples and tie checks from live provider price changes.

- Benchmark dense graphs and 500+ services. Evaluate workers, incremental calculations, caching, geometry and material reuse and adaptive quality.
- Visual, browser, pricing, catalogue, migration and simulation tests. Improve error recovery, backups, corruption handling and dependency and bundle monitoring.
- Calculation API, embeddable calculator and provider plugins.
