import { getText, contaboPrices, googlePrices, r2Prices } from "./provider-tables.mjs";
import { refreshRoutes, refreshDirect } from "./ai-prices.mjs";
import { validateRefresh } from "./validate-pricing.mjs";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const root = new URL("../", import.meta.url);
const reviewed = JSON.parse(
  await fs.readFile(new URL("scripts/reviewed-pricing.json", root), "utf8"),
);
const checkedAt = new Date().toISOString().slice(0, 10);
const entries = [];
async function json(url) {
  console.log("Fetching", url);
  const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw Error(`${r.status}: ${url}`);
  return r.json();
}
function add(service, id, name, region, rates, source, sku, options = {}) {
  for (const value of Object.values(rates))
    assert(Number.isFinite(value) && value >= 0, `${sku}: invalid rate`);
  if (options.resources)
    assert(
      Number.isInteger(options.resources.vcpu) &&
        options.resources.vcpu > 0 &&
        Number.isFinite(options.resources.ramGB) &&
        options.resources.ramGB > 0 &&
        (options.resources.diskGB === undefined ||
          (Number.isFinite(options.resources.diskGB) &&
            options.resources.diskGB >= 0)),
      `${sku}: invalid capacity`,
    );
  entries.push({
    service,
    id,
    name,
    region,
    rates,
    source,
    sku,
    checkedAt,
    effective: checkedAt,
    ...options,
  });
}
function one(values, predicate, what) {
  const found = values.filter(predicate);
  assert(found.length > 0, `No price matched ${what}`);
  return found.sort((a, b) =>
    (b.effectiveStartDate ?? "").localeCompare(a.effectiveStartDate ?? ""),
  )[0];
}
async function aws(region) {
  const source = `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/${region}/index.json`;
  const data = await json(source),
    products = Object.values(data.products);
  function price(product, unit) {
    const dimensions = Object.values(
      data.terms.OnDemand[product.sku] ?? {},
    ).flatMap((t) => Object.values(t.priceDimensions));
    return Number(
      one(dimensions, (p) => p.unit === unit, `${product.sku}/${unit}`)
        .pricePerUnit.USD,
    );
  }
  for (const engine of ["PostgreSQL", "MySQL"])
    for (const size of ["micro", "small", "medium"])
      for (const ha of [false, true]) {
        const deployment = ha ? "Multi-AZ" : "Single-AZ";
        const product = one(
          products,
          (p) =>
            p.attributes.instanceType === `db.t4g.${size}` &&
            p.attributes.databaseEngine === engine &&
            p.attributes.deploymentOption === deployment &&
            !Object.values(data.terms.OnDemand[p.sku] ?? {}).some((t) =>
              Object.values(t.priceDimensions).some((d) =>
                d.description.includes("unused capacity reservation"),
              ),
            ),
          `${engine}/${size}/${deployment}`,
        );
        const storage = one(
          products,
          (p) =>
            p.productFamily === "Database Storage" &&
            p.attributes.databaseEngine === engine &&
            p.attributes.deploymentOption === deployment &&
            p.attributes.volumeType === "General Purpose-GP3",
          `gp3 ${engine}/${deployment}`,
        );
        const id = `${engine === "PostgreSQL" ? "postgres" : "mysql"}-t4g-${size}${ha ? "-ha" : ""}`;
        add(
          "rds",
          id,
          `${engine} · db.t4g.${size} · ${ha ? "Multi-AZ + standby" : "Single-AZ"}`,
          region,
          {
            hourly: price(product, "Hrs"),
            storage: price(storage, "GB-Mo"),
            ingress: 0,
          },
          source,
          product.sku,
          {
            resources: {
              vcpu: Number(product.attributes.vcpu),
              ramGB: parseFloat(product.attributes.memory),
            },
            minimumDiskGB: 20,
            haIncluded: ha,
            effective: Object.values(
              data.terms.OnDemand[product.sku],
            )[0].effectiveDate.slice(0, 10),
            note: "On-demand, PostgreSQL/MySQL, gp3; 730 hours/month. Multi-AZ bundle includes one non-readable standby and its storage. Read replicas are separate Single-AZ instances. CPU credits, backups, IOPS/throughput above baseline, IPv4, extended support, tax and discounts are additional.",
          },
        );
      }
}
async function azure(region, engine) {
  const service = `Azure Database for ${engine}`;
  const filter = `serviceName eq '${service}' and armRegionName eq '${region}' and priceType eq 'Consumption'`;
  const source =
    "https://prices.azure.com/api/retail/prices?$filter=" +
    encodeURIComponent(filter);
  let url = source,
    items = [];
  while (url) {
    assert.equal(new URL(url).origin, "https://prices.azure.com");
    const data = await json(url);
    items.push(...data.Items);
    url = data.NextPageLink;
  }
  const compute = one(
    items,
    (p) =>
      p.currencyCode === "USD" && p.effectiveStartDate.slice(0, 10) <= checkedAt &&
      p.productName ===
        `${service} Flexible Server General Purpose Ddsv5 Series Compute` &&
      p.unitOfMeasure === "1 Hour" &&
      (engine === "PostgreSQL"
        ? p.skuName === "2 vCore"
        : p.skuName === "1 vCore"),
    `Azure ${engine} D2ds v5`,
  );
  const storage = one(
    items,
    (p) =>
      p.currencyCode === "USD" && p.effectiveStartDate.slice(0, 10) <= checkedAt &&
      p.productName ===
        `${service} ${engine === "PostgreSQL" ? "Flex" : "Flexible"} Server Storage` &&
      p.skuName === "Storage" &&
      p.unitOfMeasure === "1 GB/Month",
    `Azure ${engine} storage`,
  );
  for (const ha of [false, true])
    add(
      engine === "PostgreSQL" ? "azurepg" : "azuremysql",
      `d2ds-v5${ha ? "-ha" : ""}`,
      `${engine} · D2ds v5 · ${ha ? "HA + standby" : "Single server"}`,
      region,
      {
        hourly:
          compute.retailPrice * (engine === "MySQL" ? 2 : 1) * (ha ? 2 : 1),
        storage: storage.retailPrice * (ha ? 2 : 1),
        ingress: 0,
      },
      source,
      compute.meterId,
      {
        resources: { vcpu: 2, ramGB: 8 },
        minimumDiskGB: 32,
        haIncluded: ha,
        effective: compute.effectiveStartDate.slice(0, 10),
        note: "Flexible Server General Purpose, D2ds v5, 2 vCore / 8 GiB. HA derives primary + identical standby compute/storage; do not double-bill it. Backups, IOPS, IP/network, licenses, support and tax are additional. Replicas are separately billed. Zone/HA support and quotas must be checked.",
      },
    );
}
async function hetzner() {
  const source =
    "https://www.hetzner.com/_resources/app/data/app/live_data_prices.json";
  const data = await json(source),
    products = data.products;
  for (const [service, sku, key, cpu, ram, disk] of [
    ["hetznercloud", "CX23", "CLOUD_132", 2, 4, 40],
    ["hetznercloud", "CX33", "CLOUD_133", 4, 8, 80],
    ["hetznercloud", "CX43", "CLOUD_134", 8, 16, 160],
    ["hetznercloud", "CX53", "CLOUD_135", 16, 32, 320],
    ["hetznerarm", "CAX11", "CLOUD_111", 2, 4, 40],
    ["hetznerarm", "CAX21", "CLOUD_112", 4, 8, 80],
    ["hetznerarm", "CAX31", "CLOUD_113", 8, 16, 160],
    ["hetznerarm", "CAX41", "CLOUD_114", 16, 32, 320],
  ])
    for (const location of products[key].locations.filter(
      (l) => l.active && l.prices.monthly?.USD,
    )) {
      add(
        service,
        sku.toLowerCase(),
        `${sku} · published monthly cap · IPv6`,
        location.datacenter.toLowerCase(),
        {
          monthly: Number(location.prices.monthly.USD),
          hourly: 0,
          storage: 0,
          ingress: 0,
          egress:
            Number(
              products.CLOUD_66.locations.find((l) => l.datacenter === "ALL")
                .prices.hourly.USD,
            ) / 1000,
          freeEgress: 20000,
        },
        source,
        key,
        {
          resources: { vcpu: cpu, ramGB: ram, diskGB: disk },
          note: "Full-month USD cap, net VAT, IPv6-only; add IPv4, backups and any setup separately. EU traffic includes 20 TB; overage is a marginal planning conversion. Region/capacity availability is not guaranteed. Partial-month hourly billing is not modeled.",
        },
      );
    }
}
await Promise.all([
  ...["us-east-1", "us-west-2", "eu-west-1"].map(aws),
  ...["eastus", "westus2", "westeurope"].flatMap((r) =>
    ["PostgreSQL", "MySQL"].map((e) => azure(r, e)),
  ),
  hetzner(),
]);
const g = reviewed.cloudsql;
const sql = googlePrices(await getText(g.source));
for (const engine of ["postgres", "mysql"])
  for (const ha of [false, true])
    add(
      "cloudsql",
      `${engine}-n2-2-8${ha ? "-ha" : ""}`,
      `${engine === "postgres" ? "PostgreSQL" : "MySQL"} · Enterprise N2 2 vCPU / 8 GiB · ${ha ? "HA" : "Zonal"}`,
      g.region,
      {
        hourly: ha ? 2 * sql.haCpu + 8 * sql.haRam : 2 * sql.cpu + 8 * sql.ram,
        storage: ha ? sql.haDisk : sql.disk,
        ingress: 0,
        egress: sql.egress,
      },
      g.source,
      "N2 custom 2 vCPU / 8 GiB",
      {
        resources: { vcpu: 2, ramGB: 8 },
        minimumDiskGB: 10,
        haIncluded: ha,
        note: g.note,
      },
    );
const c = reviewed.contabo;
const monthlyPrices = contaboPrices(await getText(c.source));
for (const [family, service, prefix] of [
  ["vps", "contabovps", "Cloud VPS"],
  ["plus", "contaboperformance", "Cloud VPS Plus"],
  ["vds", "contabovds", "Cloud VDS"],
])
  for (const [sku, , vcpu, ramGB, diskGB] of c[family])
    add(
      service,
      `official-${String(sku).toLowerCase()}`,
      `${prefix} ${sku} · USD monthly contract`,
      "EU",
      { monthly: monthlyPrices.get(`${prefix} ${sku}`), hourly: 0, storage: 0, egress: 0, ingress: 0 },
      c.source,
      `${prefix} ${sku}`,
      {
        ...(vcpu ? { resources: { vcpu, ramGB, diskGB } } : {}),
        note: c.note,
      },
    );
const cf = r2Prices(await getText(reviewed.cloudflare.source + "index.md"), checkedAt);
add(
  "r2",
  "standard-2027",
  "Standard · new subscriptions from 2027-01-01",
  "global",
  {
    storage: cf.newSubscriptionStorage2027,
    read: cf.readPerMillion,
    write: cf.writePerMillion,
    egress: 0,
    freeStorage: cf.freeStorage,
    freeReads: cf.freeReads,
    freeWrites: cf.freeWrites,
  },
  reviewed.cloudflare.source,
  "R2 Standard 2027 new subscription",
  {
    effective: "2027-01-01",
    note: "Standard new-subscription rate. Check account terms. Egress remains free.",
  },
);
const output = {
  checkedAt,
  currency: "USD",
  note: "Scoped published base references, not an exhaustive live catalogue or invoice. Unknown SKUs/regions remain editable planning budgets.",
  entries: entries.sort((a, b) =>
    (a.service + a.id + a.region).localeCompare(b.service + b.id + b.region),
  ),
};
const target = new URL("public/provider-pricing.json", root);
const additionsTarget = new URL("public/ai-additions.json", root);
const additions = JSON.parse(await fs.readFile(additionsTarget, "utf8"));
const directTarget = new URL("public/llm-pricing.json", root);
const direct = JSON.parse(await fs.readFile(directTarget, "utf8"));
await refreshRoutes(additions, checkedAt);
await refreshDirect(direct, additions, checkedAt);
const previous = JSON.parse(await fs.readFile(target, "utf8"));
const changes = validateRefresh(previous, output);
console.log(`${entries.length} references checked for coverage; ${changes.length} changed rate fields.`);
for (const change of changes) console.log(change);
const primary = JSON.parse(
  await fs.readFile(new URL("public/pricing.json", root), "utf8"),
);
primary.r2 = {
  storage: cf.currentStorage,
  readPerMillion: cf.readPerMillion,
  writePerMillion: cf.writePerMillion,
  freeStorageGB: cf.freeStorage,
  freeReads: cf.freeReads,
  freeWrites: cf.freeWrites,
};
for (const value of Object.values(primary.r2)) assert(Number.isFinite(value) && value >= 0);
if (process.argv.includes("--check")) {
  console.log("Validation only. No snapshots written.");
} else {
  const primaryTarget = new URL("public/pricing.json", root);
  const files = [[target, output], [primaryTarget, primary], [additionsTarget, additions], [directTarget, direct]];
  for (const [url, data] of files)
    await fs.writeFile(new URL(url.href + ".tmp"), JSON.stringify(data, null, 2) + "\n");
  for (const [url] of files) await fs.rename(new URL(url.href + ".tmp"), url);
}
console.log(
  `Processed ${entries.length} region/SKU references from AWS, Azure, Google Cloud, Hetzner, Contabo and Cloudflare. Custom hosts require user prices.`,
);
