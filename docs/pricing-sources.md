# Pricing coverage and refresh

The app bundles **94 region/SKU references** with individual review dates across AWS, Azure, Google Cloud, Hetzner, Contabo and Cloudflare. These are selected published base prices, not every service, region, contract or invoice component. Custom-host infrastructure needs your own quote. The rest of the catalogue remains editable planning estimates.

| Provider     | Imported scope                                                                                                      | Source and method                                                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AWS          | PostgreSQL/MySQL RDS db.t4g.micro/small/medium, Single-AZ and Multi-AZ, gp3; us-east-1, us-west-2, eu-west-1        | [Public regional RDS price feed](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-east-1/index.json), downloaded by the refresh script                                            |
| Azure        | PostgreSQL/MySQL Flexible Server D2ds v5, single/derived identical HA standby, storage; eastus, westus2, westeurope | [Retail Prices API](https://prices.azure.com/api/retail/prices), downloaded with consumption/service/region filters and pagination                                                                            |
| Google Cloud | Cloud SQL PostgreSQL/MySQL Enterprise N2 2 vCPU / 8 GiB, zonal/HA, SSD; us-central1                                 | [Cloud SQL pricing](https://cloud.google.com/sql/pricing), automated on-demand CPU/RAM, SSD hourly × 730 and internet egress                                                                                                   |
| Hetzner      | CX23/33/43/53 and CAX11/21/31/41 monthly USD caps at active FSN1/NBG1/HEL1 locations, IPv6 only                     | [Public website price data](https://www.hetzner.com/_resources/app/data/app/live_data_prices.json), downloaded; capacities from [Cloud product specifications](https://www.hetzner.com/cloud/cost-optimized/) |
| Contabo      | Cloud VPS 4–18, VPS Plus 4–18, VDS S–XXL monthly USD contracts                                                      | [Official pricing overview](https://help.contabo.com/en/support/solutions/articles/103000428079-contabo-cloud-server-pricing-overview), automated USD monthly column; unverified capacities remain planning assumptions  |
| Cloudflare   | R2 current storage/request allowances and separate future new-subscription plan                                     | [R2 pricing](https://developers.cloudflare.com/r2/pricing/), manually reviewed transition terms                                                                                                               |

The existing `public/pricing.json` retains selected S3, CloudFront, Lambda, Workers and EKS reference inputs and source links. This refresh does not establish comprehensive current pricing for those families or the remaining catalogue. Prices are USD; 730 running hours approximate a full month. Billing units, account allowances and capacity equivalence need confirmation.

## Refresh from GitHub Actions

Open [Refresh pricing](https://github.com/SaadiSidali/costviz/actions/workflows/refresh-pricing.yml), choose **Run workflow**, select **main** and run. Enable **Preview only** to test the regenerated files without committing. The default run pushes changes to the two pricing snapshots only after validation, tests and a Pages build succeed. A new verification date can cause a commit even if unit prices stay the same. The workflow uses the repository token. No provider keys are required.

Inspect the fetch log for changed rates and the review step for the full diff. Missing or additional region/SKU pairs require a deliberate coverage review. If main advances during the run, rerun from the latest main. The workflow never force-pushes. Use **Deploy GitHub Pages** separately to publish the new build.

## Refresh locally

Use `npm run pricing:refresh -- --check` for a read-only live comparison.

```sh
npm run pricing:refresh
npm test
npm run build -- --base=/costviz/
```

The script uses public unauthenticated feeds; no cloud credentials are needed. It validates nonnegative finite prices and capacities, and finishes all network requests before replacing `public/provider-pricing.json`. Feed failure stops generation instead of silently accepting a partial provider catalogue. Inspect the diff before committing; upstream feed formats and SKUs can change.

Google Cloud, Contabo and Cloudflare inputs live in `scripts/reviewed-pricing.json`. Check the linked official pages, update values and their `checkedAt` date, then run the script. Refreshing automated feeds **does not advance manual review dates**. The script also updates R2's current default in the primary snapshot. Other primary snapshot inputs and their review date require separate review. Reload the app to fetch the updated snapshot. GitHub Pages remains a static build: commit updated data and manually deploy to publish it. No browser-side cloud API or scheduled GitHub workflow is added.

## Interpretation and limits

- Regional references are selected by plan and region. Unknown regions fall back to an explicitly labelled planning estimate; overrides win. Saved legacy plan IDs and custom prices are preserved. New nodes prefer available published selections.
- RDS Multi-AZ means one primary plus a non-readable standby. Azure/Cloud SQL HA totals derive primary plus standby compute/storage. Separate read replicas are separately billed. This does not model Aurora/shared-storage clusters, multi-writer databases or arbitrary cascading replication.
- Minimum disks are enforced for imported SQL plans. Full-copy replica disk budgets cannot fall below their writer allocation. IOPS, throughput, CPU credits, extra backup retention, initial copy, extended support, public IPs, licenses, support, setup, VAT/tax, discounts and commitments can change the invoice.
- Hetzner caps assume a full month and IPv6. The 20 TB allowance and USD/TB overage are converted to GB for marginal planning; decimal/binary units and partial-month billing are not invoice exact. Contabo contract/location/surcharge terms still apply.
- R2 defaults to $0.015/GB-month. The separate $0.0185 plan applies to new subscriptions from January 1, 2027; existing subscriptions before then retain the previous rate until March 15, 2027 under the published transition. Verify subscription eligibility.
- SQL replication traffic starts at zero with a warning. Enter measured or budgeted WAL/binlog GB; downloads and API requests do not determine replication volume. Published transfer rules cover the modeled paths; gateways and processing remain extra.
- [AWS AZ names](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-regions-availability-zones.html) and [Azure zone numbers](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview) are account/subscription mapped. [Google zones](https://cloud.google.com/compute/docs/regions-zones) and all product/SKU placements require availability checks. This app neither connects to cloud accounts nor provisions or promotes database instances.
