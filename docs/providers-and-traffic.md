# Hosting ownership and directional traffic

## Hetzner and Contabo

The catalogue includes these additional product families:

| Provider | Self-hosted products                                                 | Managed products                                                                               |
| -------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Hetzner  | Shared x86/Arm Cloud, dedicated-vCPU Cloud, Dedicated Root Server    | Managed Server hosting, S3-compatible Object Storage, Storage Box, Cloud Volume, Load Balancer |
| Contabo  | Cloud VPS, Performance VPS, Cloud VDS, Dedicated Server, Storage VPS | S3-compatible Object Storage                                                                   |

Plan selections include scoped **published USD references** alongside **editable full-month planning budgets**. Published Hetzner CX/CAX and Contabo VPS/VDS selections show their source, region and date; other choices remain descriptive budgets. See [pricing coverage](pricing-sources.md). Default boot disks are included in the VM monthly budget, with no second per-GB boot-disk charge. VM and load-balancer monthly budgets multiply by the selected instance count. Add setup, tax, primary IPv4, licenses, backups, location surcharges and enterprise agreements to your budget as appropriate.

Click a node to open its sliding, movable settings card. Host cards expose vCPU, RAM in GB, disk and replica count, with the live monthly total pinned above the controls. Contabo VPS 4/6/8 resource baselines follow the [provider's VPS capacity list](https://contabo.com/en/vps/) (SSD capacity); other host plans use an explicitly assumed 2 vCPU / 4 GB baseline. Changing the plan resets its sizing inputs and unit-price overrides. Changing resources scales the base compute budget by the largest CPU/RAM ratio, and by the disk ratio when an included-disk baseline is known. The minimum is one base plan. Separately priced disk remains a per-GB charge and does not scale compute. Replicas multiply the resulting compute and disk budgets. This proportional custom sizing is an editable planning estimate, not a claim that a matching provider SKU exists or has been provisioned. Use plan selections or unit-price overrides for an actual quote. Older saved projects without sizing fields inherit their saved plan's baseline without changing their existing bills or disk values; custom sizing survives JSON export, autosave and comparison snapshots.

A self-hosted database remains self-hosted when you change its deployment provider. If it shares an existing VM, zero its separate host/disk rates to avoid budgeting two machines. Kubernetes entries are labelled **Managed control plane**, since control-plane management does not automatically cover your workloads and workers. Research systems keep a separate **Architecture budget** label.

Sources reviewed December 30, 2026: [Hetzner Cloud](https://www.hetzner.com/cloud/), [Managed Server](https://www.hetzner.com/managed-server/), [Storage Box](https://www.hetzner.com/storage/storage-box/), [Object Storage](https://www.hetzner.com/storage/object-storage/), [Contabo VPS](https://contabo.com/en/vps/), [Performance VPS](https://contabo.com/en/vps-performance/), [Cloud VDS](https://contabo.com/en/vps-dedicated/), and [Object Storage](https://contabo.com/en/object-storage/). Managed hosting is not represented as a generic managed PostgreSQL offering; confirm each provider's supported application and maintenance scope.

## Included traffic

[Hetzner's billing FAQ](https://docs.hetzner.com/cloud/billing/faq/) distinguishes incoming/internal traffic from billable outbound overage. Defaults for Cloud VM/LB plans use an editable European traffic budget. Change included GB and rates for your product and location, especially US/Asia. Matching European Cloud locations are grouped into one network zone for internal transfer. Contabo defaults use transfer-included planning rates; verify port-speed, region and fair-use restrictions.

Paid allowances apply even when optional free-tier benefits are switched off. A VM's allowance is shared across its backend routes and scales with replica count. Object-storage paid base fees, included storage and included outbound traffic are shared across its buckets. Viewer downloads consume that outbound quota before additional backend traffic; it cannot be reused for both. An explicit per-GB egress override means marginal pricing and bypasses the modeled included allowance for that direction.

Object storage uses continuous capacity/traffic budgets. Provider storage tiers, minimums, 100 MB billing increments, TB-hours, decimal/binary unit differences and negotiated invoice terms are not fully reproduced. Edit the displayed base price, included GB and overage rates to your quote. No cloud infrastructure is provisioned.

## Reading routes

- Each route has **one connector** between its services. Ingress and egress in each direction remain separate in the inspector.
- **Solid amber** means an ingress rate is chargeable in at least one direction. The label says “Some paid in” when the directions differ. It stays marked paid when traffic is zero; zero usage does not imply a free rate.
- **Dotted teal** means ingress transfer is free in both directions. Egress and gateway/endpoint processing can still cost money. The compact label summarizes the connection's ingress, egress and processing; click it to open the directional breakdown and rate controls.
- **Gray** means pricing is unavailable, rather than asserting that ingress is free.
- **White moving dots** indicate a public/internet path, including zero-egress paths. **Teal dots** show activity on a private/provider-internal path. Intermediate gateway legs are included in access detection.
- One-way activity travels along the whole connector, in the direction with configured traffic. With traffic in both directions, opposing dots meet at the middle. The Route key can instead make them spread from the center toward both services. When both configured volumes are zero, schematic forward activity illustrates the link.
- Directional ingress totals include gateway legs when a gateway is selected. These are path charges; a provider invoice may allocate them to different individual resources. Processing remains separate.

The same single connector, colors, dashes and activity patterns appear in 3D. Arrowheads render above moving dots in both views. Labels sit off the 2D line so the meeting point is visible. The Route key explains the styles, chooses the two-way pattern, and pauses/resumes activity. Operating-system reduced-motion settings disable the settings-card entrance animation, hide 2D activity and stop the 3D animation loop. Activity is an illustration of connectivity, **not measured or live traffic**.

Existing project JSON remains version 1. New ownership labels are catalogue metadata; persisted provider/plan/rate overrides and connection volumes retain their previous meaning.

## Provider boundaries

Provider boundaries in both views use each node's configured deployment/billing provider. A PostgreSQL engine configured on AWS groups with AWS; Meta Llama billed through OpenRouter groups with OpenRouter. The audience remains outside these groups. Cross-provider route labels include gateway excursions, even when the endpoints return to the same provider. These labels describe boundaries independently of paid/free ingress and do not infer a shared VPC, region or free transfer. The toolbar and Ctrl/Cmd+K **Arrange by provider** action separates groups without changing service settings or cost assumptions. Existing freehand positions are preserved until you arrange them, so their outlines may overlap.

## Regions, networks and route transport

Region, VPC/network and AZ boxes are nested within each provider in both views. They use the existing Region, Private network / VPC name and Availability zone controls. Same-named networks are scoped by provider and region; for Google Cloud these are regional views of the configured VPC, not a claim that a global VPC has been split into separate resources. Azure uses VNet labels. Legacy zone aliases are canonicalized. Public/unassigned networks, global managed placement, CDN edges and locations without a selected AZ have explicit labels rather than implying customer-owned VPCs or independent zones.

Route labels inspect every gateway leg and share the costing model's internet/private decision. Cross-AZ is shown for differing configured AWS, Azure or Google Cloud AZs in the same region. Cross-region and cross-network boundaries are independent of the transport label: a public route can cross AZs, and an explicitly private route can cross VPCs, regions or providers when the required peering/VPN/private endpoint is assumed. These are user-entered planning assumptions; no connectivity is discovered, provisioned or verified. Private paths may still have transfer and processing charges. Paid/free ingress line styles remain unchanged.

## SQL scaling and failure domains

PostgreSQL/MySQL writers can add named read replicas, each with independent compute, disk, region and zone. Self-hosted writers can add one separately budgeted failover standby. Managed HA bundles include their standby; do not add another standby fee. The planner conservatively budgets full-copy replica disk at least at the writer allocation. It does not validate live account quotas, predict capacity or configure replication. Deleting a writer preserves the other planner nodes as independent writers, without performing a cloud promotion.

AWS, Azure and Google zone choices use provider naming conventions. Account mappings and supported SKUs still matter. A Hetzner/Contabo location label is not a guarantee of an independent availability zone; verify physical separation. Cloudflare placement remains provider managed.

Enter replication GB on each connection, including initial copies where applicable. Same-region RDS replication receives its published transfer waiver. For EC2 ↔ RDS across availability zones, only the EC2 endpoint receives the modeled $0.01/GB directional charge; RDS has no additional transfer charge for that path. Cloud SQL same-region transfer to Cloud SQL/Compute Engine is free on that leg; cross-region Cloud SQL egress uses $0.12/GiB and internet egress $0.19/GiB. Gateway legs, processing and unrelated cross-zone traffic remain separately billed. These rules do not make every private route free. Sources: [RDS pricing](https://aws.amazon.com/rds/pricing/), [RDS read replicas](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html), [Cloud SQL pricing](https://cloud.google.com/sql/pricing).
