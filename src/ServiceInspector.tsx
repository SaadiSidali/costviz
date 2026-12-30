import { useState } from "react";
import { configLimits, money, services } from "./model";
import type {
  CostItem,
  Rates,
  ServiceConfig,
  StackNode,
  Workload,
} from "./model";
import {
  planOf,
  profileOf,
  rateLabels,
  regions,
  managementDescriptions,
  managementGuidance,
  defaultHostResources,
  hostingProviders,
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
import { canonicalZone, zoneChoices } from "./locations";
import { databaseEngine, requiredDatabaseDisk } from "./database";
import DatabaseTopology from "./DatabaseTopology";
import type { Edge } from "@xyflow/react";
import LLMUsage from "./LLMUsage";
import { llmUsage } from "./llm";
import { compact } from "./model";
import AIWorkflow from "./AIWorkflow";
import { aiPromptTokens } from "./llm";

export default function ServiceInspector({
  node,
  rates,
  cost,
  nodes,
  edges,
  onChange,
  onAddReplica,
  workload,
  onWorkloadChange,
}: {
  node: StackNode;
  rates?: Rates;
  cost?: CostItem;
  nodes: StackNode[];
  edges: Edge[];
  onChange: (node: StackNode) => void;
  onAddReplica: (role: "read-replica" | "standby", count: number) => void;
  workload: Workload;
  onWorkloadChange: (field: keyof Workload, value: number) => void;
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
  const r = rates
    ? unitRates(node, rates, aiPromptTokens(node, workload))
    : { ...plan.rates, ...p.rates };
  const sizing = hostSizing(node);
  const reference = plan.references?.[p.region];
  const linked =
    (!!node.data.database && node.data.database.role !== "writer") ||
    nodes.some((n) => n.data.database?.primaryId === node.id);
  const selectablePlans = s.plans.filter(
    (plan) =>
      (!linked ||
        databaseEngine({
          ...node,
          data: { ...node.data, profile: { ...p, plan: plan.id } },
        }) === databaseEngine(node)) &&
      !(
        node.data.database?.role === "read-replica" &&
        ["azurepg", "azuremysql", "cloudsql"].includes(node.data.kind) &&
        plan.haIncluded
      ),
  );
  const fields: (keyof ServiceConfig)[] =
    s.billing === "seats"
      ? ["nodeCount"]
      : s.billing === "warehouse"
        ? ["diskGB", "scanGB"]
        : s.billing === "cluster"
          ? ["nodeCount", "diskGB"]
          : s.billing === "host"
            ? node.data.database
              ? ["vcpu", "ramGB", "diskGB"]
              : ["vcpu", "ramGB", "diskGB", "nodeCount"]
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
      s.billing === "cluster"
        ? "Worker nodes"
        : s.billing === "seats"
          ? "Paid ChatGPT seats"
          : "Instances / replicas",
    diskGB: "Disk per instance · GB",
    llmTrafficPercent: "Share of shared LLM calls · %",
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
        label={
          s.billing === "llm"
            ? "Model / pricing tier"
            : "Plan / database engine"
        }
        value={p.plan}
        onChange={(value) => {
          const next = s.plans.find((plan) => plan.id === value)!;
          const data = { ...node.data };
          if (
            !linked &&
            !databaseEngine({
              ...node,
              data: { ...data, profile: { ...p, plan: value } },
            })
          )
            delete data.database;
          onChange({
            ...node,
            data: {
              ...data,
              profile: {
                ...p,
                plan: next.id,
                rates: {},
                ...(p.aiTask
                  ? {
                      aiTask:
                        next.rates.imageOutputToken !== undefined
                          ? "image"
                          : p.aiTask === "image" ||
                              (p.aiTask === "vision" && !next.llm?.vision)
                            ? "chat"
                            : p.aiTask,
                    }
                  : {}),
              },
              config:
                s.billing === "host"
                  ? {
                      ...node.data.config,
                      ...(next.resources ?? defaultHostResources),
                      diskGB:
                        next.resources?.diskGB ??
                        Math.max(
                          node.data.config.diskGB,
                          next.minimumDiskGB ?? 0,
                        ),
                    }
                  : node.data.config,
            },
          });
        }}
        options={selectablePlans.map((plan, index) => ({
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
          description: plan.references
            ? plan.note
                .split(/(?<=[.!?])\s+/)
                .slice(0, 2)
                .join(" ")
            : plan.resources
              ? `${index === 0 ? "Lower fixed budget; less CPU and memory headroom." : "More CPU, memory and disk headroom; a higher fixed budget."} You manage the OS, patches and backups. Prices are editable planning budgets.`
              : plan.note,
        }))}
      />
      {reference && (
        <p className="pricing-reference">
          Reference base rates · {p.region} · USD
          <br />
          SKU {reference.sku} · checked {reference.checkedAt} · effective{" "}
          {reference.effective}
          <br />
          <a href={reference.source} target="_blank" rel="noreferrer">
            Official pricing data ↗
          </a>
          {plan.minimumDiskGB
            ? ` · ${plan.minimumDiskGB} GB minimum billable disk`
            : ""}
        </p>
      )}
      <div className="config-fields">
        {s.billing === "llm" && (
          <NumberField
            label={labels.llmTrafficPercent!}
            value={node.data.config.llmTrafficPercent}
            min={0}
            max={100}
            step={1}
            onChange={(v) => config("llmTrafficPercent", v)}
          />
        )}
        {fields.map((key) => (
          <NumberField
            key={key}
            label={labels[key] ?? key}
            value={node.data.config[key]}
            min={
              key === "diskGB"
                ? Math.max(
                    configLimits[key][0],
                    requiredDatabaseDisk(node, nodes),
                  )
                : configLimits[key][0]
            }
            max={configLimits[key][1]}
            step={configLimits[key][2]}
            onChange={(v) => config(key, v)}
          />
        ))}
      </div>
      <div className="management-guidance">
        {s.billing === "seats" && (
          <p className="database-note">
            ChatGPT is a per-seat subscription budget. API tokens, hosted Llama
            and image APIs are billed separately. Included usage/credits and
            caps vary; this is not an unlimited API allowance. Use the OpenAI
            API node for application traffic.
          </p>
        )}
        {s.billing === "llm" && (
          <>
            <p className="pricing-reference">
              {p.provider === "OpenRouter" ? "OpenRouter route" : "Direct API"}{" "}
              · USD / 1M tokens · reviewed {plan.llm?.checkedAt}
              <br />
              <a
                href={plan.llm?.source ?? s.source}
                target="_blank"
                rel="noreferrer"
              >
                Official model pricing ↗
              </a>
              <br />
              {plan.note}
            </p>
            {plan.llm?.longContext && (
              <p className="database-note">
                Long-context pricing starts at{" "}
                {plan.llm.longContext.fromInputTokens.toLocaleString()} input
                tokens per call.{" "}
                {aiPromptTokens(node, workload) >=
                plan.llm.longContext.fromInputTokens
                  ? "Long rates are active for all tokens in each call."
                  : "Short-prompt rates are active."}
              </p>
            )}
            <p className="config-caption">
              This node:{" "}
              {compact(
                llmUsage(workload, node.data.config.llmTrafficPercent).calls,
              )}{" "}
              base tasks/month before model steps. Split its share for
              alternative routes; leave 100% for a model called on every
              request. Each comparison gets the same full workload.
            </p>
            <AIWorkflow
              node={node}
              workload={workload}
              rates={rates}
              onChange={onChange}
            />
            <LLMUsage workload={workload} onChange={onWorkloadChange} />
            <p className="database-note">
              Text and configured action charges are included. Audio/video,
              retained cache storage, batch/priority premiums and taxes remain
              extra. Model tokenizers, quality and output lengths differ. Cache
              writes use this plan's documented short TTL.
            </p>
          </>
        )}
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
      <DatabaseTopology
        key={node.id}
        node={node}
        nodes={nodes}
        edges={edges}
        onAdd={onAddReplica}
      />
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
            options={
              s.movable
                ? providerChoices.filter((o) =>
                    (hostingProviders as readonly string[]).includes(o.value),
                  )
                : providerChoices
            }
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
                  ? "Provider-managed global placement. A custom label does not establish regional processing or its price."
                  : "Used to classify network paths. Regional prices are editable planning assumptions, not a live regional quote.",
            }))}
            customHint="Use a region or location label for your topology. Update unit prices for your actual region; this does not provision or move a service."
          />
          <EditableSelectField
            key={`${node.id}-${p.provider}-zone`}
            label="Availability zone"
            value={canonicalZone(p)}
            onChange={(zone) => patch({ zone })}
            options={zoneChoices(p.provider, p.region)}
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
          {plan.haIncluded && (
            <EditableSelectField
              label="HA standby zone"
              value={p.standbyZone ?? ""}
              allowEmpty
              onChange={(standbyZone) => patch({ standbyZone })}
              options={[
                {
                  value: "",
                  label: "Provider-selected standby zone",
                  description:
                    "The HA bundle includes the standby's compute and storage. Actual AZ placement is subject to provider support and capacity.",
                },
                ...zoneChoices(p.provider, p.region).filter(
                  (z) => z.value !== canonicalZone(p),
                ),
              ]}
              customHint="Use a provider-supported standby zone. A separate failure domain is needed for zone-failure protection; this does not provision HA."
            />
          )}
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
            "AI tokens": cost.ai,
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
