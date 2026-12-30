# Hosting ownership and directional traffic

## Hetzner and Contabo

The catalogue includes these additional product families:

| Provider | Self-hosted products                                                 | Managed products                                                                               |
| -------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Hetzner  | Shared x86/Arm Cloud, dedicated-vCPU Cloud, Dedicated Root Server    | Managed Server hosting, S3-compatible Object Storage, Storage Box, Cloud Volume, Load Balancer |
| Contabo  | Cloud VPS, Performance VPS, Cloud VDS, Dedicated Server, Storage VPS | S3-compatible Object Storage                                                                   |

Plan selections are **editable full-month USD budgets**, not currency conversions, live quotes or claims of equal capacity. Some choices are descriptive capacity budgets rather than exact retail SKUs. Default boot disks are included in the VM monthly budget, with no second per-GB boot-disk charge. VM and load-balancer monthly budgets multiply by the selected instance count. Add setup, tax, primary IPv4, licenses, backups, location surcharges and enterprise agreements to your budget as appropriate.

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
