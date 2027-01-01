import { ArrowDownToLine, ExternalLink, Globe2 } from "lucide-react";
import { regionalSnapshotDate } from "../../config/catalog";
import { hoursPerMonth } from "../../config/values";
import type { Estimate } from "../../models/model";
import { serviceIds, services } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { nodeLabel, priceReview } from "../../utils/pricing/billing";
import { dataSize } from "../../utils/format";
import { providerChoices } from "../services/service-choices";
import Modal from "../shared/Modal";

export default function PricingDialog({
  result,
  onClose,
}: {
  result: Estimate | null;
  onClose: () => void;
}) {
  const w = useWorkspace((s) => s.project.workload);
  const rates = useWorkspace((s) => s.rates);
  const nodes = useWorkspace((s) => s.project.nodes);
  const today = new Date();
  const reviews = rates ? nodes.filter((n) => n.id !== "users").map((node) => ({
    id: node.id, name: nodeLabel(node), ...priceReview(node, rates, today),
  })).sort((a, b) => Number(b.review) - Number(a.review)) : [];
  return (
    <Modal
      title="Clarity includes the fine print."
      eyebrow="PRICING & ASSUMPTIONS"
      onClose={onClose}
      wide
    >
      <div className="pricing-meta">
        <Globe2 size={18} />
        <span>Regional references · USD · editable planning assumptions</span>
        <span>Base snapshot · {rates?.checkedAt ?? "loading"}</span>
        <span>Regional refresh · {regionalSnapshotDate}</span>
      </div>
      {reviews.length > 0 && (
        <details className="cost-plan">
          <summary>Review stack pricing · {reviews.filter(r => r.review).length} of {reviews.length} flagged</summary>
          <p>Review custom rates, planning estimates and references with missing dates or at least 90 days since review. Dates and sources refer to base pricing only.</p>
          {reviews.map((row) => (
            <p key={row.id}>
              <strong>{row.name} · {row.status}</strong>{row.review && " · Review"}<br />
              {row.age === undefined ? "No verified age" : row.checked + " · " + row.age + " days ago"}
              {" · "}<a href={row.source} target="_blank" rel="noreferrer">Pricing source ↗</a>
            </p>
          ))}
        </details>
      )}
      <div className="pricing-coverage">
        <h3>Published reference coverage</h3>
        <p>
          The regional refresh checks AWS RDS, Azure databases and Hetzner. Other sources keep separate review dates. Regional SKU references are verified base rates, not complete
          invoices. Other catalogue plans remain editable budgets. Custom-host
          software needs your own hardware/hosting quote. Account terms, setup,
          tax, backups, CPU credits, I/O and transfer allowances may change the
          total.
        </p>
        <div>
          {providerChoices.map(({ value: provider }) => {
            const plans = serviceIds
              .filter((id) => services[id].provider === provider)
              .flatMap((id) => services[id].plans);
            const references = plans.filter((p) => p.references || p.llm);
            const dates = references.flatMap((plan) => [
              ...Object.values(plan.references ?? {}).map((r) => r.checkedAt),
              ...(plan.llm ? [plan.llm.checkedAt] : []),
            ]).sort();
            const latest = dates[dates.length - 1];
            return (
              <p key={provider}>
                <strong>{provider}</strong>
                <span>
                  {dates.length} regional/model references ·{" "}
                  {plans.length - references.length} other plans / budgets
                  {dates.length > 0 && <small style={{ display: "block" }}>
                    Reviewed {dates[0]}{latest !== dates[0] && " – " + latest}
                  </small>}
                </span>
              </p>
            );
          })}
        </div>
        <p>
          R2: $0.015/GB-month for existing subscriptions before 2027-01-01 until
          2027-03-15. New subscriptions from 2027-01-01 use $0.0185; choose that
          announced plan explicitly.
        </p>
      </div>
      <div className="assumptions-grid">
        <section>
          <h3>What we count</h3>
          <ul>
            <li>
              Object storage, read/write operations, and internet delivery.
            </li>
            <li>
              CloudFront cache misses reduce S3 reads only when connected
              CloudFront → S3. AWS origin transfer is free; all viewer delivery
              is counted.
            </li>
            <li>
              Lambda GB-seconds and invocations; Workers Paid requests and CPU
              time.
            </li>
            <li>
              SQL/NoSQL hosts, caches, queues, search, analytics and managed
              Kubernetes plans. Provisioned resources use {hoursPerMonth}{" "}
              hours/month.
            </li>
            <li>
              Explicit backend routes: egress, ingress and gateway processing in
              both directions, based on provider, region, zone and private
              network.
            </li>
          </ul>
        </section>
        <section>
          <h3>How usage is allocated</h3>
          <ul>
            <li>
              Multiple instances of each service, with independent plans and
              deployment settings. Storage splits across buckets; downloads
              split across viewer-enabled buckets.
            </li>
            <li>
              Each API service receives the full API volume. Connections add
              manually specified backend GB/month. Disable a bucket’s viewer
              delivery when modeling it as an internal-only origin.
            </li>
            <li>
              Upload count × file size estimates direct object-storage ingress.
              Add API response and backend bytes in Connections; those are
              additional to shared viewer downloads.
            </li>
            <li>
              The range varies traffic by ±{w.uncertainty}%. Fixed
              infrastructure and stored data stay constant.
            </li>
          </ul>
        </section>
        <section>
          <h3>Rates that need your input</h3>
          <ul>
            <li>
              Most catalogue plans are labelled editable planning budgets. Each
              service links its project or provider source. Change its unit
              prices to match your quote.
            </li>
            <li>
              Non-reference regions, enterprise agreements, database engines,
              licenses, worker capacity and disks need your provider’s rates.
              Plan names do not guarantee equivalent capacity or autoscaling.
            </li>
            <li>
              R2 defaults to $0.015/GB-month. Its separate announced plan uses
              $0.0185 for new subscriptions from January 1, 2027.
            </li>
            <li>
              Free allowances are shared across repeated products within an
              alternative. Workers Paid subscription fees and inclusions are
              shared. Hetzner/Contabo paid traffic inclusions also apply;
              explicit route egress overrides use marginal rates.
            </li>
          </ul>
        </section>
        <section>
          <h3>Outside this estimate</h3>
          <ul>
            <li>
              Taxes, support, discounts, credits, and CloudFront flat-rate
              plans.
            </li>
            <li>
              Unconfigured routes or infrastructure, API Gateway, logs, backups
              and public IPv4. Add licenses or support through a service’s
              monthly budget if needed.
            </li>
            <li>
              Database I/O, burst CPU credits, early deletion, minimum storage
              retention and EKS Auto Mode. Research systems are architecture
              budgets, not purchasable SKUs.
            </li>
            <li>
              Stored GB are treated as GiB; MB as MiB. AWS bandwidth is tiered,
              storage uses the first tier. Verify your provider’s billing units.
            </li>
          </ul>
        </section>
      </div>
      <div className="bandwidth-note">
        <ArrowDownToLine size={18} />
        <div>
          <strong>
            Incoming {dataSize(result?.ingressGB ?? 0)} · Outgoing{" "}
            {dataSize(result?.egressGB ?? 0)}
          </strong>
          <p>
            Shared viewer payloads. Explicit backend ingress, egress and
            processing are listed separately in Connections. A VPC is not a VPN,
            and a private path does not waive every transfer charge.
          </p>
        </div>
      </div>
      <h3 className="sources-title">Go straight to the source</h3>
      <div className="source-links">
        {rates?.sources.map((s) => (
          <a href={s.url} target="_blank" rel="noreferrer" key={s.name}>
            {s.name}
            <ExternalLink size={13} />
          </a>
        ))}
      </div>
      <p className="modal-fine-print">
        CostViz uses a versioned planning snapshot. Refresh provider quotes
        before committing spend.
      </p>
    </Modal>
  );
}
