import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import {
  catalog,
  defaultProfile,
  profileOf,
  serviceIds,
  services,
} from "../config/catalog";
import { unitRates } from "../utils/pricing/billing";
import {
  compareStacks,
  estimate,
  makeDeliveryProject,
  makeNode,
  makeProject,
  parseProject,
  parseRates,
} from "../models/model";
import type { Project, ServiceId, StackNode } from "../models/model";
import { defaultRoute } from "../utils/pricing/network";
import type { RouteConfig } from "../utils/pricing/network";
import snapshot from "../../public/pricing.json";
const rates = parseRates(snapshot);
function instance(kind: ServiceId, id = kind as string): StackNode {
  const n = makeNode(kind, { x: 0, y: 0 }, id);
  n.data.profile = defaultProfile(kind);
  return n;
}
function routeProject(
  from: StackNode,
  to: StackNode,
  config: Partial<RouteConfig> = {},
  extra: StackNode[] = [],
): Project {
  const p = makeProject("blank");
  p.nodes.push(from, to, ...extra);
  p.edges.push({
    id: `${from.id}-${to.id}`,
    source: from.id,
    target: to.id,
    type: "smoothstep",
    data: {
      route: { ...defaultRoute, forwardGB: 100, returnGB: 20, ...config },
    },
  });
  return p;
}
describe("expanded catalogue and saved deployments", () => {
  it("covers every named primer technology and ships every referenced icon", () => {
    const primer: ServiceId[] = [
      "bigtable",
      "cassandra",
      "celery",
      "cloudfront",
      "consul",
      "couchdb",
      "dynamodb",
      "ec2",
      "elasticsearch",
      "elb",
      "hadoop",
      "haproxy",
      "hbase",
      "kafka",
      "memcached",
      "mongodb",
      "mysql",
      "neo4j",
      "nginx",
      "oracle",
      "postgres",
      "rabbitmq",
      "rds",
      "redis",
      "route53",
      "s3",
      "solr",
      "spark",
      "sqs",
      "varnish",
      "zookeeper",
      "cfdns",
      "cfcdn",
      "etcd",
      "flockdb",
      "hazelcast",
      "ironmq",
      "lucene",
      "nutch",
      "storm",
      "redshift",
      "bigquery",
      "spanner",
      "hdfs",
      "gfs",
      "chubby",
      "dapper",
      "cloudwatch",
      "nagios",
      "statsd",
      "graphite",
      "ipv4",
    ];
    for (const id of primer) expect(catalog[id]).toBeDefined();
    for (const id of serviceIds) {
      expect(existsSync(`public/icons/${services[id].icon}`), id).toBe(true);
      expect(services[id].source.startsWith("https://")).toBe(true);
    }
  });
  it("prices and round-trips every selectable plan without nonfinite or negative totals", () => {
    for (const kind of serviceIds)
      for (const plan of services[kind].plans) {
        const p = makeProject("blank"),
          n = instance(kind);
        n.data.profile!.plan = plan.id;
        p.nodes.push(n);
        const saved = parseProject(JSON.parse(JSON.stringify(p)));
        expect(saved, `${kind}/${plan.id}`).toEqual(p);
        const cost = estimate(saved, rates).total;
        expect(Number.isFinite(cost)).toBe(true);
        expect(cost).toBeGreaterThanOrEqual(0);
      }
  });
  it("retains independent database IDs, prices, replicas and connections", () => {
    const a = instance("postgres", "db:primary"),
      b = instance("postgres", "db:replica");
    a.data.profile!.provider = b.data.profile!.provider = "AWS";
    a.data.profile!.region = b.data.profile!.region = "us-east-1";
    b.data.profile!.rates.hourly = 0.1;
    b.data.config.nodeCount = 2;
    const p = routeProject(a, b),
      saved = parseProject(JSON.parse(JSON.stringify(p)));
    expect(saved).toEqual(p);
    const items = estimate(saved, rates).items;
    expect(items.find((i) => i.id === a.id)!.compute).toBeCloseTo(0.025 * 730);
    expect(items.find((i) => i.id === b.id)!.compute).toBeCloseTo(
      0.1 * 730 * 2,
    );
    const shared = compareStacks(p, makeProject("blank"), p.workload, rates);
    expect(shared.results[0].estimate.total).toBe(estimate(p, rates).total);
  });
  it("migrates the old unused PostgreSQL cluster count without changing its bill", () => {
    const p = makeProject();
    p.nodes.find((n) => n.id === "postgres")!.data.config.nodeCount = 3;
    expect(
      parseProject(p).nodes.find((n) => n.id === "postgres")!.data.config
        .nodeCount,
    ).toBe(1);
  });
  it("rejects corrupt profiles, prices, IDs, routes and dangling gateways", () => {
    for (const mutate of [
      (n: StackNode) => {
        n.data.profile!.rates.hourly = -1;
      },
      (n: StackNode) => {
        n.data.profile!.rates.hourly = Infinity;
      },
      (n: StackNode) => {
        n.data.profile!.plan = "missing";
      },
      (n: StackNode) => {
        n.id = "bad/../../id";
      },
      (n: StackNode) => {
        n.data.profile!.region = "";
      },
    ]) {
      const p = makeProject("blank"),
        n = instance("azurevm");
      mutate(n);
      p.nodes.push(n);
      expect(() => parseProject(p)).toThrow();
    }
    const p = routeProject(instance("ec2"), instance("rds"), {
      via: "missing",
    });
    expect(() => parseProject(p)).toThrow();
    p.edges[0].data = { route: { ...defaultRoute, forwardGB: NaN } };
    expect(() => parseProject(p)).toThrow();
    p.edges[0].data = { route: null };
    expect(() => parseProject(p)).toThrow();
  });
  it("compares Azure, Google and AWS object stores against the identical workload", () => {
    for (const kind of ["azureblob", "gcs"] as const) {
      const p = makeDeliveryProject(kind),
        comparison = compareStacks(
          p,
          makeDeliveryProject("s3-direct"),
          p.workload,
          rates,
        );
      expect(comparison.results[0].estimate.egressGB).toBe(
        comparison.results[1].estimate.egressGB,
      );
      expect(comparison.results[0].estimate.items[0].storage).toBeCloseTo(
        500 * unitRates(p.nodes[1], rates).storage!,
      );
    }
  });
  it("keeps internal bucket capacity but removes automatic viewer download charges", () => {
    const p = makeDeliveryProject("s3-direct"),
      before = estimate(p, rates);
    p.nodes[1].data.profile = {
      ...profileOf(p.nodes[1]),
      viewerDelivery: false,
    };
    const after = estimate(p, rates);
    expect(after.items[0].storage).toBe(before.items[0].storage);
    expect(after.items[0].bandwidth).toBe(0);
    expect(after.items[0].requests).toBeLessThan(before.items[0].requests);
  });
  it("shares free allowances and R2 rounding across repeated buckets without wasting unused quota", () => {
    const p = makeDeliveryProject("r2");
    p.workload.users = 100001;
    p.workload.downloads = 100;
    const single = estimate(p, rates);
    p.nodes.push(instance("r2", "r2:second"));
    const multiple = estimate(p, rates);
    expect(multiple.items.reduce((sum, i) => sum + i.requests, 0)).toBeCloseTo(
      single.items[0].requests,
    );
    expect(multiple.items.reduce((sum, i) => sum + i.storage, 0)).toBeCloseTo(
      single.items[0].storage,
    );
  });
  it("shares a Workers paid subscription and its quotas across repeated workers", () => {
    const p = makeProject("blank");
    p.workload.users = 30000;
    p.workload.requests = 100;
    p.workload.freeTier = false;
    for (const id of ["worker:one", "worker:two"]) {
      const n = instance("workers", id);
      n.data.config.cpuMs = 7;
      p.nodes.push(n);
    }
    expect(estimate(p, rates).total).toBeCloseTo(5.24);
  });
  it("finds cached origins by instance identity and preserves tiers when an unrelated rate changes", () => {
    const p = makeDeliveryProject("s3-cdn");
    p.nodes.find((n) => n.id === "s3")!.id = "s3:assets";
    p.nodes.find((n) => n.id === "cloudfront")!.id = "cdn:public";
    p.edges = p.edges.map((e) => ({
      ...e,
      source: e.source === "cloudfront" ? "cdn:public" : e.source,
      target: e.target === "cloudfront" ? "cdn:public" : "s3:assets",
    }));
    const before = estimate(p, rates);
    expect(before.cached).toBe(true);
    p.nodes.find((n) => n.id === "cdn:public")!.data.profile = {
      ...defaultProfile("cloudfront"),
      rates: { monthly: 5 },
    };
    expect(estimate(p, rates).total - before.total).toBeCloseTo(5);
  });
});
describe("network transfer and processing", () => {
  it("makes same-zone private traffic free and charges the EC2 endpoint for RDS cross-zone traffic", () => {
    const a = instance("ec2"),
      b = instance("rds");
    const p = routeProject(a, b);
    expect(estimate(p, rates).routes[0].total).toBe(0);
    b.data.profile!.zone = "b";
    const r = estimate(p, rates).routes[0];
    expect(r.egress).toBeCloseTo(1);
    expect(r.ingress).toBeCloseTo(0.2);
    expect(r.total).toBeCloseTo(1.2);
  });
  it("uses Google sender-only cross-zone rates and private cross-region estimates", () => {
    const a = instance("gce"),
      b = instance("cloudsql");
    b.data.profile!.zone = "b";
    const p = routeProject(a, b);
    expect(estimate(p, rates).routes[0].total).toBeCloseTo(1);
    b.data.profile!.region = "us-east1";
    expect(estimate(p, rates).routes[0].total).toBeCloseTo(4.4);
  });
  it("never treats identical VPC names across cloud providers as a free network", () => {
    const p = routeProject(instance("ec2"), instance("azurepg"), {
      mode: "private",
    });
    const r = estimate(p, rates).routes[0];
    expect(r.classification).toBe("Cross-provider");
    expect(r.egress).toBeCloseTo(100 * 0.09 + 20 * 0.087);
    expect(r.ingress).toBe(0);
  });
  it("keeps Azure same-region transfer free on public paths and budgets private VNet peering separately", () => {
    const a = instance("azurevm"),
      b = instance("azurepg");
    b.data.profile!.zone = "b";
    expect(
      estimate(routeProject(a, b, { mode: "public" }), rates).routes[0].total,
    ).toBe(0);
    b.data.profile!.network = "another-vnet";
    expect(
      estimate(routeProject(a, b, { mode: "private" }), rates).routes[0].total,
    ).toBeCloseTo(2.4);
  });
  it("charges public routing even inside a provider and honors editable ingress", () => {
    const p = routeProject(instance("ec2"), instance("rds"), {
      mode: "public",
      ingressRate: 0.02,
    });
    const r = estimate(p, rates).routes[0];
    expect(r.egress).toBeCloseTo(10.8);
    expect(r.ingress).toBeCloseTo(2);
  });
  it("adds NAT base fees once, processing both ways, and extra cross-zone hops", () => {
    const a = instance("ec2"),
      b = instance("rds"),
      nat = instance("nat");
    const p = routeProject(a, b, { via: nat.id }, [nat]);
    const baseline = estimate(p, rates);
    expect(baseline.routes[0].processing).toBeCloseTo(120 * 0.045);
    expect(baseline.items.find((i) => i.id === "nat")!.total).toBeCloseTo(
      730 * 0.045 + 120 * 0.045,
    );
    expect(baseline.total).toBeCloseTo(
      baseline.items.reduce((sum, i) => sum + i.total, 0),
    );
    nat.data.profile!.zone = "b";
    expect(estimate(p, rates).routes[0].egress).toBeCloseTo(2.2);
    expect(estimate(p, rates).routes[0].ingress).toBeCloseTo(1.4);
  });
  it("charges endpoint processing once when it is also the selected route gateway", () => {
    const a = instance("ec2"),
      b = instance("endpoint");
    const p = routeProject(a, b, { via: b.id });
    expect(estimate(p, rates).routes[0].processing).toBeCloseTo(1.2);
  });
  it("models S3 origin responses to CloudFront without internet egress", () => {
    const p = routeProject(instance("cloudfront"), instance("s3"), {
      forwardGB: 0,
      returnGB: 1000,
    });
    const r = estimate(p, rates).routes[0];
    expect(r.egress).toBe(0);
    expect(r.ingress).toBe(0);
  });
  it("varies backend traffic while keeping gateway provisioning costs fixed", () => {
    const p = routeProject(
      instance("ec2"),
      instance("azurevm"),
      { via: "nat" },
      [instance("nat")],
    );
    const low = estimate(p, rates),
      high = estimate(p, rates, 1.5);
    expect(high.routes[0].total).toBeCloseTo(low.routes[0].total * 1.5);
    expect(high.items.find((i) => i.id === "nat")!.compute).toBe(
      low.items.find((i) => i.id === "nat")!.compute,
    );
  });
  it("prices scanned data and migrates pre-catalogue drafts without losing their data", () => {
    const p = makeProject("blank"),
      n = instance("bigquery");
    n.data.config.scanGB = 2048;
    n.data.config.diskGB = 500;
    p.nodes.push(n);
    const item = estimate(p, rates).items[0];
    expect(item.requests).toBeCloseTo(12.5);
    expect(item.storage).toBeCloseTo(10);
    expect(estimate(p, rates, 1.5).items[0].requests).toBeCloseTo(18.75);
    const old = JSON.parse(JSON.stringify(makeProject()));
    old.nodes.forEach((node: StackNode) => {
      delete (node.data.config as Partial<StackNode["data"]["config"]>).scanGB;
    });
    expect(parseProject(old).nodes[0].data.config.scanGB).toBe(1000);
  });
});
