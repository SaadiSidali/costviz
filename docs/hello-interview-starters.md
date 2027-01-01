# Hello Interview deployment starters

Reviewed December 30, 2026 against the public [system design problem catalogue](https://www.hellointerview.com/learn/system-design/in-a-hurry/problem-breakdowns). All 32 linked written breakdowns were checked without signing in: 16 have a free design, and 16 stop at “Purchase Premium to Keep Reading.” A free introduction or video preview alone does not qualify. The four practice-only questions have no written breakdown and are excluded.

There are **80 editable starters**: each free problem has Single VPS, Hybrid, AWS managed, Azure managed and Google Cloud managed variants. Open **Starter templates** in Services, or **Ctrl/Cmd+K → Use a starter template**. Choose a problem and managed provider, select a tier and **Load template**. Loading replaces the canvas and workload; **Keep current stack** downloads the existing JSON first. **Compare stacks** now detects the loaded canvas and suggests relevant service replacements. Save named snapshots to compare different starters explicitly. Both sides receive the current shared workload; JSON/CSV exports continue to work.

These are original Costviz deployment proposals, not copied articles, official Hello Interview answers or production implementations. Read the linked article for full requirements and scale. VPS and hybrid designs target an MVP. Provider-operated infrastructure does not implement your application, access policies or operational procedures.

## Included free breakdowns

| Problem / source | Starter focus |
| --- | --- |
| [Bitly](https://www.hellointerview.com/learn/system-design/problem-breakdowns/bitly) | Link mappings, expiry, redirect cache |
| [Dropbox](https://www.hellointerview.com/learn/system-design/problem-breakdowns/dropbox) | File versions, chunks, permissions, sync workers |
| [Local Delivery Service](https://www.hellointerview.com/learn/system-design/problem-breakdowns/gopuff) | Nearby stock, atomic reservations, inventory cache |
| [Ticketmaster](https://www.hellointerview.com/learn/system-design/problem-breakdowns/ticketmaster) | Event search, seat ownership, hold expiry |
| [FB News Feed](https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-news-feed) | Posts, follows, feed cache, fan-out |
| [Tinder](https://www.hellointerview.com/learn/system-design/problem-breakdowns/tinder) | Geospatial discovery, swipes, matches |
| [LeetCode](https://www.hellointerview.com/learn/system-design/problem-breakdowns/leetcode) | Submission queue, judging capacity, verdicts, standings |
| [WhatsApp](https://www.hellointerview.com/learn/system-design/problem-breakdowns/whatsapp) | Connections, offline delivery, device cursors, media |
| [Rate Limiter](https://www.hellointerview.com/learn/system-design/problem-breakdowns/distributed-rate-limiter) | Gateway checks, rules, atomic counters |
| [YouTube](https://www.hellointerview.com/learn/system-design/problem-breakdowns/youtube) | Upload metadata, rendition jobs, manifests, files |
| [FB Live Comments](https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-live-comments) | Durable history, channels, reconnect cursors |
| [YouTube Top K](https://www.hellointerview.com/learn/system-design/problem-breakdowns/top-k) | Exact window counts, workers, cached rankings |
| [Uber](https://www.hellointerview.com/learn/system-design/problem-breakdowns/uber) | Driver locations, assignments, dispatch timeouts |
| [Web Crawler](https://www.hellointerview.com/learn/system-design/problem-breakdowns/web-crawler) | Frontier, deduplication, politeness, fetching, text |
| [Ad Click Aggregator](https://www.hellointerview.com/learn/system-design/problem-breakdowns/ad-click-aggregator) | Durable capture, deduplication, windows, replay |
| [FB Post Search](https://www.hellointerview.com/learn/system-design/problem-breakdowns/fb-post-search) | Custom postings tables/index workers; no prebuilt full-text engine |

The Premium-gated entries were Yelp, Instagram, Strava, Distributed Cache, Online Auction, Job Scheduler, News Aggregator, Price Tracking Service, Notification System, Robinhood, Google Docs, Payment System, Metrics Monitoring, Online Chess, ChatGPT and Flash Sale. Access can change; recheck public pages before extending coverage. No paywall bypass or Premium content is used.

## Tiers

| Tier | Application | Data and background work |
| --- | --- | --- |
| Single VPS | Contabo EU VPS and co-located NGINX | PostgreSQL, Redis, RabbitMQ, workers and local files as needed |
| Hybrid | Contabo EU VPS and co-located proxy/cache/workers | Single-AZ RDS PostgreSQL in eu-west-1; Cloudflare R2 for file workloads |
| AWS | Two always-on ECS Fargate tasks behind ALB | HA RDS PostgreSQL, ElastiCache, SQS, extra Fargate worker, S3/CloudFront as needed |
| Azure | Two active Container Apps replicas; built-in ingress | HA PostgreSQL, Managed Redis, Standard Service Bus, extra worker, Blob Storage as needed |
| Google Cloud | Two always-on Cloud Run instances; built-in ingress | HA Cloud SQL PostgreSQL, Memorystore, Pub/Sub, extra worker, Cloud Storage as needed |

Each problem includes only its required roles. SQL is an initial store for metadata, transactions and history; partitioned logs, wide-column stores, search clusters and analytical engines are explicit upgrades. SQL HA is selected in the cloud tier where a suitable catalogue plan exists; this does not establish end-to-end availability. Cache/queue HA and retention need review. Cloud variants stay within their selected provider.

Every tier starts with 1,000 monthly users and 100 API calls each. File workloads add 5 downloads per user, 2 MB each (50 MB for YouTube), 100 GB of files and 1,000 uploads. Free allowances are off. SQL disk starts at 20 GB or its plan minimum, independently of file capacity. These are shared MVP assumptions, not the articles' interview-scale workloads or measured capacity.

VPS software nodes use zero compute/disk overrides and **shared VPS** labels: only the host is billed. They share physical CPU/RAM/disk. File starters select at least 200 GB of disk, leaving space for their initial 100 GB of files, SQL and OS. Heavier demos use the existing 300 GB reference. Stored-data changes do not resize the host. Moving software off the VPS requires clearing its zero overrides and allocating a paid host. No offsite backup or failover is included in that tier.

Connections start with illustrative API traffic (0.1 GB requests / 0.4 GB replies), API-to-SQL traffic (0.5 GB writes / 1 GB replies), and 0.1 GB on each managed queue path. These are editable illustrations, not automatic functions of shared sliders. Remaining cache, worker, replication, upload and backend traffic starts at zero. Review it in Connections. Object downloads use the existing viewer model; a single-VPS starter includes its initial file downloads on its audience route instead. Do not enter the same bytes on another route. Queue operation costs follow the existing request budget rather than a per-message simulation.

Managed containers have ephemeral disk; durable databases/buckets are separate. Compute uses 730 active hours/month, giving persistent connections and workers a visible budget floor. AWS task IPv4 is a separate node. Managed-database IPv4, backup/retention, logs/monitoring, domains, taxes, external APIs, queue amplification, extra load-balancer capacity, autoscaling and unmodeled provider minimums need separate budgets. Cloud Run clients must reconnect within request limits; long tasks may require job products and different runtime settings.

Prices come from the existing reviewed catalogue, not a live quote or global optimizer. Bitly's initial estimates are $7.70/month single VPS, $22.74 hybrid and $148.81 AWS. This compares architecture budgets, not equivalent proven throughput. Alternatives and overrides can be cheaper.

## Managed container pricing inputs

Three catalogue entries reuse existing full-month instance billing and proportional sizing; no dependency or billing engine was added.

- [Fargate](https://aws.amazon.com/fargate/pricing/): US East Linux/x86 CPU $0.000011244/vCPU-second plus $0.000001235/GB-second gives $0.0493704/hour for 1 vCPU / 2 GB; 20 GB ephemeral disk. ALB/IPv4/transfer are separate.
- [Container Apps](https://azure.microsoft.com/en-us/pricing/details/container-apps/): editable active-capacity assumption of $0.108/hour for 1 vCPU / 2 GB, not a verified regional SKU quote. Free allowances, idle discounts and request fees are excluded from this capacity entry.
- [Cloud Run](https://cloud.google.com/run/pricing): Tier 1 instance CPU $0.000018/vCPU-second plus memory $0.000002/GiB-second gives $0.0792/hour for 1 vCPU / 2 GB, before allowances. The existing request-based entry remains available.

## Workload-specific limits

LeetCode's single-VPS tier is a **trusted-code demo only**. Public submissions require a separately hardened isolation fleet and strict CPU/memory/time/network limits; an ordinary container is insufficient. The worker budget does not promise that isolation. Messaging needs established end-to-end encryption libraries. Maps, payments, SMS, anti-abuse, CDN agreements and encoding volume need their own engineering and budgets. Nothing is provisioned by these templates.

Implementation: `src/config/system-design-templates.ts`, `src/components/templates/ProblemTemplates.tsx`, the template modal and stack comparison. Tests cover all 80 JSON round trips, graph connectivity, ownership, one-host billing, disk headroom, shared workloads and important problem constraints.

Validation: all 119 tests passed; `npm run build -- --base=/costviz/` passed. Browser checks covered pointer and keyboard selection, Azure/Google template loading, saved-stack restoration after reload, and the template actions at desktop and 500px browser widths. Chrome enforced a 500px minimum window; physical-phone behavior and infrastructure load/capacity were not tested. The production build retains Vite's large-chunk warning.
