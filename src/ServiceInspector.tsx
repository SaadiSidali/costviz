import { useEffect, useState } from "react";
import { configLimits, money, services } from "./model";
import type { CostItem, Rates, ServiceConfig, StackNode } from "./model";
import {
  planOf,
  profileOf,
  rateLabels,
  regions,
  managementDescriptions,
  managementGuidance,
  defaultHostResources,
} from "./catalog";
import ManagementBadge from "./ManagementBadge";
import type { ServiceProfile, UnitRates } from "./catalog";
import { hostSizing, isPlanning, unitRates } from "./billing";
import RichSelect from "./RichSelect";
import { ServiceIcon } from "./ServiceIcon";
import { planHighlights, providerChoices } from "./service-choices";

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 1e9,
  step = "any",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | "any";
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((current) =>
      current.trim() && Number(current) === value ? current : String(value),
    );
  }, [value]);
  return (
    <label className="config-field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (
            e.target.validity.valid &&
            Number.isFinite(e.target.valueAsNumber)
          )
            onChange(e.target.valueAsNumber);
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}
export default function ServiceInspector({
  node,
  rates,
  cost,
  nodes,
  onChange,
}: {
  node: StackNode;
  rates?: Rates;
  cost?: CostItem;
  nodes: StackNode[];
  onChange: (node: StackNode) => void;
}) {
  const p = profileOf(node),
    s = services[node.data.kind],
    plan = planOf(node.data.kind, p);
  const [revision, setRevision] = useState(0);
  const patch = (change: Partial<ServiceProfile>) =>
    onChange({ ...node, data: { ...node.data, profile: { ...p, ...change } } });
  const config = (key: keyof ServiceConfig, value: number) =>
    onChange({
      ...node,
      data: { ...node.data, config: { ...node.data.config, [key]: value } },
    });
  const r = rates ? unitRates(node, rates) : { ...plan.rates, ...p.rates };
  const sizing = hostSizing(node);
  const fields: (keyof ServiceConfig)[] =
    s.billing === "warehouse"
      ? ["diskGB", "scanGB"]
      : s.billing === "cluster"
        ? ["nodeCount", "diskGB"]
        : s.billing === "host"
          ? ["vcpu", "ramGB", "diskGB", "nodeCount"]
          : ["lambda", "serverless"].includes(s.billing)
            ? ["memoryMB", "durationMs", "cpuMs"]
            : s.billing === "workers"
              ? ["cpuMs"]
              : s.billing === "network"
                ? ["nodeCount"]
                : s.billing === "requests"
                  ? ["diskGB"]
                  : [];
  const labels: Partial<Record<keyof ServiceConfig, string>> = {
    vcpu: "vCPU per instance",
    ramGB: "Memory per instance · GB",
    nodeCount:
      s.billing === "cluster" ? "Worker nodes" : "Instances / replicas",
    diskGB: "Disk per instance · GB",
    memoryMB: "Memory · MB",
    durationMs: "Duration per request · ms",
    cpuMs: "CPU time per request · ms",
    scanGB: "Query data scanned · GB / month",
  };
  return (
    <div className="catalog-inspector">
      <div
        className="service-config-summary"
        aria-live="polite"
        aria-atomic="true"
      >
        <div>
          <strong>
            {cost ? money(cost.total) : "—"}
            <small> / month</small>
          </strong>
          <p>{cost?.detail}</p>
        </div>
      </div>
      <span
        className={`pricing-status ${isPlanning(node) ? "planning" : "published"}`}
      >
        {isPlanning(node)
          ? "Editable planning estimate"
          : "Published reference + editable assumptions"}
      </span>
      <ManagementBadge kind={node.data.kind} />
      <label className="config-field">
        <span>Instance name</span>
        <input
          key={node.id}
          defaultValue={p.label}
          maxLength={100}
          onBlur={(e) => {
            if (e.target.value.trim()) patch({ label: e.target.value.trim() });
            else e.target.value = p.label;
          }}
        />
      </label>
      <div className="config-field">
        <span>Plan / database engine</span>
        <RichSelect
          label="Plan / database engine"
          value={p.plan}
          onChange={(value) => {
            const next = s.plans.find((plan) => plan.id === value)!;
            onChange({
              ...node,
              data: {
                ...node.data,
                profile: { ...p, plan: next.id, rates: {} },
                config:
                  s.billing === "host"
                    ? {
                        ...node.data.config,
                        ...(next.resources ?? defaultHostResources),
                      }
                    : node.data.config,
              },
            });
          }}
          options={s.plans.map((plan, index) => ({
            value: plan.id,
            label: plan.name,
            icon: <ServiceIcon kind={node.data.kind} small />,
            meta: planHighlights(
              plan,
              rates
                ? unitRates(
                    {
                      ...node,
                      data: {
                        ...node.data,
                        profile: { ...p, plan: plan.id, rates: {} },
                      },
                    },
                    rates,
                  )
                : plan.rates,
            ),
            description: plan.resources
              ? `${index === 0 ? "Lower fixed budget; less CPU and memory headroom." : "More CPU, memory and disk headroom; a higher fixed budget."} You manage the OS, patches and backups. Prices are editable planning budgets.`
              : plan.note,
          }))}
        />
      </div>
      <div className="config-fields">
        {fields.map((key) => (
          <NumberField
            key={key}
            label={labels[key] ?? key}
            value={node.data.config[key]}
            min={configLimits[key][0]}
            max={configLimits[key][1]}
            step={configLimits[key][2]}
            onChange={(v) => config(key, v)}
          />
        ))}
      </div>
      <div className="management-guidance">
        <strong>
          When to choose{" "}
          {s.management === "self-hosted"
            ? "self-hosted"
            : s.management === "managed"
              ? "managed"
              : "this approach"}
        </strong>
        <p>{managementGuidance[s.management].use}</p>
        <p>{managementGuidance[s.management].tradeoff}</p>
      </div>
      {s.billing === "host" && (
        <p className="sizing-note">
          <strong>
            {sizing.multiplier > 1
              ? `${Number(sizing.multiplier.toFixed(2))}× custom sizing budget`
              : "Base plan capacity"}
          </strong>{" "}
          · {sizing.reference.vcpu} vCPU / {sizing.reference.ramGB} GB RAM
          {!plan.resources && " (assumed sizing baseline)"}
          {sizing.bundledDisk
            ? ` / ${sizing.reference.diskGB} GB SSD included`
            : ""}
          . Larger resources scale the base compute budget by the largest
          capacity ratio; smaller sizes keep the plan minimum.
          {sizing.multiplier > 1 &&
            " This is a planning estimate, not an available provider SKU."}
          {!sizing.bundledDisk &&
            " Disk is billed separately at the editable storage rate; a zero rate assumes it is included."}
        </p>
      )}
      <details>
        <summary>Deployment & operating notes</summary>
        <div className="management-callout">
          <p>{managementDescriptions[s.management]}</p>
          {s.management === "self-hosted" && (
            <p>
              Each host budget adds capacity. If this application shares an
              existing VM, set its host/disk rates to zero to avoid counting the
              same machine twice.
            </p>
          )}
        </div>
        <p className="config-caption">
          {plan.note}{" "}
          <a href={s.source} target="_blank" rel="noreferrer">
            Provider / project source ↗
          </a>
        </p>
        {p.provider === "Hetzner" && (
          <p className="config-caption">
            Cloud traffic defaults use a European planning allowance. Update
            included outbound GB and overage rates for US/Asia and your chosen
            product. Incoming transfer is free; private endpoints and gateways
            may still have processing charges.
          </p>
        )}
        {p.provider === "Contabo" && (
          <p className="config-caption">
            Traffic is included in these planning budgets. Confirm regional
            port-speed and fair-use terms. Your OS, application and database
            operations remain self-hosted on VPS/VDS products.
          </p>
        )}
        <div className="deployment-fields">
          <div className="config-field">
            <span>Provider</span>
            <RichSelect
              label="Deployment provider"
              disabled={!s.movable}
              value={p.provider}
              options={providerChoices}
              onChange={(value) => {
                const provider = value as ServiceProfile["provider"];
                patch({ provider, region: regions[provider][0] });
              }}
            />
          </div>
          <label className="config-field">
            <span>Region</span>
            <input
              key={p.provider}
              defaultValue={p.region}
              list={`regions-${node.id}`}
              maxLength={100}
              onBlur={(e) => {
                if (e.target.value.trim())
                  patch({ region: e.target.value.trim() });
                else e.target.value = p.region;
              }}
            />
            <datalist id={`regions-${node.id}`}>
              {regions[p.provider].map((region) => (
                <option key={region}>{region}</option>
              ))}
            </datalist>
          </label>
          <label className="config-field">
            <span>Availability zone</span>
            <input
              defaultValue={p.zone}
              maxLength={100}
              onBlur={(e) => {
                if (e.target.value.trim())
                  patch({ zone: e.target.value.trim() });
                else e.target.value = p.zone;
              }}
            />
          </label>
          <label className="config-field">
            <span>Private network / VPC name</span>
            <input
              key={`${p.provider}-network`}
              defaultValue={p.network}
              maxLength={100}
              placeholder="Empty = public network"
              list={`networks-${node.id}`}
              onBlur={(e) => patch({ network: e.target.value.trim() })}
            />
            <datalist id={`networks-${node.id}`}>
              {nodes
                .filter(
                  (n) =>
                    services[n.data.kind].billing === "vpc" &&
                    profileOf(n).provider === p.provider &&
                    profileOf(n).region === p.region,
                )
                .map((n) => (
                  <option key={n.id} value={profileOf(n).label} />
                ))}
            </datalist>
          </label>
        </div>
        <p className="config-caption">
          Matching provider, region, zone and network names model a private
          path. Same provider alone does not make traffic free. Non-reference
          regions use planning rates.
        </p>
        {s.billing === "vpc" && (
          <p className="config-caption">
            Use this instance name as the private network name on connected
            services. Add NAT, VPN or endpoints separately when your topology
            needs them.
          </p>
        )}
        {["frontdoor", "cloudcdn", "cfcdn"].includes(node.data.kind) && (
          <p className="config-caption">
            This CDN receives the shared download workload. For a storage
            origin, turn off its viewer delivery and configure origin traffic in
            Connections. Automatic cache-hit reduction currently applies to
            CloudFront → S3.
          </p>
        )}
      </details>
      {s.category === "Storage" &&
        ["s3", "r2", "object"].includes(s.billing) && (
          <label className="catalog-checkbox">
            <input
              type="checkbox"
              checked={p.viewerDelivery}
              onChange={(e) => patch({ viewerDelivery: e.target.checked })}
            />
            Serve shared viewer downloads from this bucket
          </label>
        )}
      <details>
        <summary>Unit prices & included allowances</summary>
        <p className="config-caption">
          USD, 730 hours/month. These rates are saved with this instance.
          Editing a rate marks the result as a planning estimate. Published free
          allowances are shared across repeated products. Workers Paid uses one
          subscription per selected plan, with shared request/CPU inclusions.
        </p>
        <div key={`${p.plan}-${revision}`} className="config-fields">
          {Object.entries(r).map(([key, value]) => (
            <NumberField
              key={key}
              label={rateLabels[key as keyof UnitRates]}
              value={value}
              onChange={(v) => patch({ rates: { ...p.rates, [key]: v } })}
            />
          ))}
          {!("monthly" in r) && (
            <NumberField
              label="Additional USD / month (licenses / support)"
              value={p.rates.monthly ?? 0}
              onChange={(v) => patch({ rates: { ...p.rates, monthly: v } })}
            />
          )}
        </div>
        <button
          className="button secondary"
          onClick={() => {
            patch({ rates: {} });
            setRevision((v) => v + 1);
          }}
        >
          Reset plan rates
        </button>
      </details>
      <div className="service-line-items">
        {cost &&
          Object.entries({
            Storage: cost.storage,
            Requests: cost.requests,
            "Compute & infrastructure": cost.compute,
            "Network & processing": cost.bandwidth,
          }).map(([label, value]) => (
            <p key={label}>
              <span>{label}</span>
              <strong>{money(value)}</strong>
            </p>
          ))}
      </div>
    </div>
  );
}
