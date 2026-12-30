import { useState } from "react";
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
import {
  EditableSelectField,
  NumberField,
  SelectField,
  TextField,
  ToggleField,
} from "./SettingsField";
import { ServiceIcon } from "./ServiceIcon";
import { planHighlights, providerChoices } from "./service-choices";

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
      <TextField
        label="Instance name"
        value={p.label}
        onChange={(label) => patch({ label })}
      />
      <SelectField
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
          <SelectField
            label="Deployment provider"
            disabled={!s.movable}
            value={p.provider}
            options={providerChoices}
            onChange={(value) => {
              const provider = value as ServiceProfile["provider"];
              patch({ provider, region: regions[provider][0] });
            }}
          />
          <EditableSelectField
            key={`${node.id}-${p.provider}-region`}
            label="Region"
            value={p.region}
            onChange={(region) => patch({ region })}
            options={regions[p.provider].map((region, i) => ({
              value: region,
              label: region === "global" ? "Global · provider managed" : region,
              meta: i === 0 ? "Reference region" : "Planning region",
              description:
                region === "global"
                  ? "This catalogue models Cloudflare with a global region. A custom label does not pin a bucket's location."
                  : "Used to classify network paths. Regional prices are editable planning assumptions, not a live regional quote.",
            }))}
            customHint="Use a region or location label for your topology. Update unit prices for your actual region; this does not provision or move a service."
          />
          <EditableSelectField
            key={`${node.id}-${p.provider}-zone`}
            label="Availability zone"
            value={p.zone}
            onChange={(zone) => patch({ zone })}
            options={(p.provider === "Cloudflare"
              ? ["a"]
              : ["a", "b", "c"]
            ).map((zone) => ({
              value: zone,
              label:
                p.provider === "Cloudflare"
                  ? "Default · provider managed"
                  : `${zone} · planning zone`,
              description:
                "A logical label used for same-zone and cross-zone traffic. These choices are not a list of available provider capacity.",
            }))}
            customHint="Enter your actual provider zone or a planning label. Matching zones help classify traffic; they do not guarantee capacity or free transfer."
          />
          <EditableSelectField
            key={`${node.id}-${p.provider}-network`}
            label="Private network / VPC name"
            value={p.network}
            allowEmpty
            onChange={(network) => patch({ network })}
            options={[
              {
                value: "",
                label: "Public network",
                description:
                  "No private network name. Routes may use internet transfer pricing.",
              },
              {
                value: "default",
                label: "default",
                description:
                  "Shared planning network label. Provider, region and zone still determine the path and its charges.",
              },
              ...nodes
                .filter(
                  (n) =>
                    n.data.kind !== "users" &&
                    services[n.data.kind].billing === "vpc" &&
                    profileOf(n).provider === p.provider &&
                    profileOf(n).region === p.region,
                )
                .map((n) => ({
                  value: profileOf(n).label,
                  label: profileOf(n).label,
                  meta: "Network on this canvas",
                  description:
                    "Use the same network name on related services. Add any required gateway or peering separately.",
                })),
            ]}
            customHint="Enter a VPC or private-network name. Matching names only apply within the relevant provider and location; an empty value uses the public network."
          />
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
          <ToggleField
            label="Serve shared viewer downloads from this bucket"
            checked={p.viewerDelivery}
            onChange={(viewerDelivery) => patch({ viewerDelivery })}
          />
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
