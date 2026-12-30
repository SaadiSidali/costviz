import type { Estimate, Project } from "./model";
import { money, services } from "./model";
import { nodeLabel } from "./billing";
import { defaultRoute, routeOf } from "./network";
import type { RouteConfig } from "./network";
import { NumberField, SelectField } from "./SettingsField";
import { ingressLane } from "./route-appearance";
import { ServiceIcon } from "./ServiceIcon";
import { managementLabels, profileOf } from "./catalog";
import { providerBoundary } from "./provider-groups";

export default function Connections({
  project,
  result,
  focusId,
  onChange,
  onNotice,
}: {
  project: Project;
  result: Estimate | null;
  focusId: string | null;
  onChange: (project: Project) => void;
  onNotice: (text: string) => void;
}) {
  const label = (id: string) => {
    const n = project.nodes.find((n) => n.id === id);
    return n ? nodeLabel(n) : "Missing service";
  };
  const gatewayNodes = project.nodes.filter(
    (n) => services[n.data.kind].billing === "network",
  );
  const nodeChoices = project.nodes.map((n) => ({
    value: n.id,
    label: nodeLabel(n),
    icon: <ServiceIcon kind={n.data.kind} small />,
    description:
      n.data.kind === "users"
        ? "Your audience · the public internet side of the connection."
        : `${profileOf(n).provider} · ${profileOf(n).region} · ${managementLabels[services[n.data.kind].management]}`,
    meta:
      n.data.kind === "users"
        ? undefined
        : `${profileOf(n).network || "Public network"} · zone ${profileOf(n).zone}`,
  }));
  function patch(id: string, change: Partial<RouteConfig>) {
    onChange({
      ...project,
      edges: project.edges.map((e) =>
        e.id === id
          ? { ...e, data: { route: { ...routeOf(e), ...change } } }
          : e,
      ),
    });
  }
  return (
    <div className="network-inspector">
      <p className="modal-description">
        Connections model <strong>additional backend traffic</strong>. Shared
        viewer downloads are already billed by storage / CDN services. For an
        internal-only bucket, turn off viewer delivery in its configuration.
      </p>
      <form
        className="connection-form"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget),
            source = String(form.get("source")),
            target = String(form.get("target"));
          if (
            source === target ||
            project.edges.some(
              (edge) => edge.source === source && edge.target === target,
            )
          ) {
            onNotice(
              "Choose two different services that are not already connected.",
            );
            return;
          }
          onChange({
            ...project,
            edges: [
              ...project.edges,
              {
                id: `${source}-${target}`,
                source,
                target,
                type: "smoothstep",
                data: { route: { ...defaultRoute } },
              },
            ],
          });
        }}
      >
        <SelectField
          name="source"
          label="Connection source"
          options={nodeChoices}
        />
        <SelectField
          name="target"
          label="Connection destination"
          options={nodeChoices.filter(
            (n) =>
              project.nodes.find((node) => node.id === n.value)?.data.kind !==
              "users",
          )}
        />
        <button className="button primary" disabled={project.nodes.length < 2}>
          Connect
        </button>
      </form>
      <div className="network-summary">
        <strong>
          {result
            ? money(result.routes.reduce((sum, r) => sum + r.total, 0))
            : "Awaiting prices"}{" "}
          / month
        </strong>
        <span>Additional transfer & processing</span>
      </div>
      <p className="config-caption">
        US reference marginal transfer rates are editable estimates. Internet
        ingress is normally free; private endpoints and gateways may charge for
        processing in both directions. VPCs do not waive cross-zone or
        cross-region charges. Hetzner/Contabo paid traffic inclusions are
        applied before overage; explicit egress overrides use flat marginal
        rates. Route traffic varies with your usage scenario.
      </p>
      {project.edges.length === 0 && (
        <p>No connections yet. Draw one on the canvas or use the form above.</p>
      )}
      {project.edges.map((edge) => {
        const c = routeOf(edge),
          r = result?.routes.find((r) => r.id === edge.id),
          boundary = providerBoundary(project.nodes, edge);
        return (
          <details
            key={`${edge.id}-${focusId === edge.id}`}
            open={focusId === edge.id ? true : undefined}
            className="network-route"
          >
            <summary>
              {label(edge.source)} → {label(edge.target)}
              <strong>{money(r?.total ?? 0)}</strong>
            </summary>
            <span className="pricing-status planning">
              {r?.classification ?? "Planning estimate"}
            </span>
            <p className="provider-route-note">
              <strong
                className={`route-scope ${boundary.internet ? "scope-internet" : "scope-private"}`}
              >
                {boundary.trafficLabel}
              </strong>
              <br />
              {boundary.crosses
                ? "Cross-provider request: "
                : boundary.external
                  ? "External access: "
                  : "Within provider: "}
              {boundary.path}. Provider grouping does not imply a shared VPC or
              free transfer; the configured route determines charges.
            </p>
            <p className="route-placement-detail">{boundary.description}</p>
            {c.purpose === "replication" && (
              <p className="database-note">
                Database replication path. Enter WAL/binlog GB per month,
                including initial copy if relevant. Same-region RDS replication
                is transfer-free; self-hosted cross-zone paths and cross-region
                replication can incur fees. This traffic is additional to
                application requests.
              </p>
            )}
            <div className="route-ingress-cards">
              {(["forward", "return"] as const).map((direction) => {
                const lane = ingressLane(r, direction),
                  forward = direction === "forward";
                return (
                  <div key={direction}>
                    <strong>
                      {forward ? "→ Forward ingress" : "← Return ingress"}
                    </strong>
                    <span
                      className={`ingress-state ingress-state-${lane.status}`}
                    >
                      {lane.status === "paid"
                        ? "Paid ingress"
                        : lane.status === "free"
                          ? "Free ingress"
                          : "Awaiting prices"}
                    </span>
                    <small>
                      Toward {label(forward ? edge.target : edge.source)}
                    </small>
                    <strong>
                      {r
                        ? money(
                            (forward ? r?.forwardIngress : r?.returnIngress) ??
                              0,
                          )
                        : "—"}{" "}
                      / month
                    </strong>
                    <small>
                      Egress:{" "}
                      {r
                        ? money(
                            (forward ? r?.forwardEgress : r?.returnEgress) ?? 0,
                          )
                        : "—"}{" "}
                      / month
                    </small>
                  </div>
                );
              })}
            </div>
            {c.via && (
              <p className="config-caption">
                Directional ingress includes any incoming-transfer fees along
                the gateway legs. Processing is listed separately.
              </p>
            )}
            <p className="config-caption">
              {r?.internet
                ? "Internet path · white activity dots"
                : "Private / provider-internal path · teal activity dots"}
              . One connector links the services. Solid amber means some ingress
              is paid; dotted teal means ingress is free in both directions.
              Egress and processing are separate.
            </p>
            <p className="config-caption">
              Activity follows configured forward/return traffic. One-way dots
              travel end to end; two-way dots meet at the center or spread from
              it, selected in Route key. With zero configured GB, the line shows
              schematic forward activity.
            </p>
            {!!r?.includedEgressGB && (
              <p className="config-caption">
                {r.includedEgressGB.toLocaleString("en-US", {
                  maximumFractionDigits: 1,
                })}{" "}
                outgoing GB covered by the paid plan's included traffic.
              </p>
            )}
            <SelectField
              label="Connection route"
              value={c.mode}
              onChange={(value) =>
                patch(edge.id, {
                  mode: value as RouteConfig["mode"],
                })
              }
              options={[
                {
                  value: "auto",
                  label: "Auto · match private network",
                  description:
                    "Infer a private path from matching provider, network, region and zone. Otherwise model internet transfer.",
                  meta: "Useful while sketching a topology",
                },
                {
                  value: "private",
                  label: "Private / peered path",
                  description:
                    "Use for an intentional private connection. Cross-zone, region, peering and gateway charges may still apply; cross-provider paths need private connectivity.",
                  meta: "Network isolation does not guarantee free transfer",
                },
                {
                  value: "public",
                  label: "Public internet",
                  description:
                    "Use for publicly reachable endpoints or services in different clouds. Egress and processing may be charged even when ingress is free.",
                  meta: "White activity dots on the route",
                },
              ]}
            />
            <div className="deployment-fields">
              <NumberField
                label="Forward traffic · GB / month"
                value={c.forwardGB}
                onChange={(v) => patch(edge.id, { forwardGB: v })}
              />
              <NumberField
                label="Return traffic · GB / month"
                value={c.returnGB}
                onChange={(v) => patch(edge.id, { returnGB: v })}
              />
            </div>
            <SelectField
              label="Via NAT / VPN / endpoint / load balancer"
              value={c.via}
              onChange={(value) => patch(edge.id, { via: value })}
              options={[
                {
                  value: "",
                  label: "Direct · no extra processing resource",
                  description:
                    "No gateway is added to this logical route. Transfer charges still follow its endpoints and network path.",
                },
                ...nodeChoices
                  .filter((n) => gatewayNodes.some((g) => g.id === n.value))
                  .map((n) => ({
                    ...n,
                    description: `${n.description}. Its base fee is counted once; per-GB processing applies to this route.`,
                  })),
              ]}
            />
            <p className="config-caption">
              Set traffic on the logical source → destination connection and
              select a gateway here. Its base fee is charged once; processing is
              charged once per traversed GB. Avoid entering the same traffic
              again on separate gateway hops.
            </p>
            {r && (
              <>
                <div className="deployment-fields">
                  <NumberField
                    key={`${edge.id}-out`}
                    label="Forward egress · USD / GB"
                    value={c.egressRate ?? r.egressRate}
                    onChange={(v) => patch(edge.id, { egressRate: v })}
                  />
                  <NumberField
                    key={`${edge.id}-in`}
                    label="Forward ingress · USD / GB"
                    value={c.ingressRate ?? r.ingressRate}
                    onChange={(v) => patch(edge.id, { ingressRate: v })}
                  />
                  <NumberField
                    key={`${edge.id}-return-out`}
                    label="Return egress · USD / GB"
                    value={c.returnEgressRate ?? r.returnEgressRate}
                    onChange={(v) => patch(edge.id, { returnEgressRate: v })}
                  />
                  <NumberField
                    key={`${edge.id}-return-in`}
                    label="Return ingress · USD / GB"
                    value={c.returnIngressRate ?? r.returnIngressRate}
                    onChange={(v) => patch(edge.id, { returnIngressRate: v })}
                  />
                </div>
                <div className="service-line-items">
                  <p>
                    <span>Egress · both directions</span>
                    <strong>{money(r.egress)}</strong>
                  </p>
                  <p>
                    <span>Ingress · both directions</span>
                    <strong>{money(r.ingress)}</strong>
                  </p>
                  <p>
                    <span>Gateway / endpoint processing</span>
                    <strong>{money(r.processing)}</strong>
                  </p>
                </div>
              </>
            )}
            <div className="modal-actions">
              <button
                className="button secondary"
                onClick={() => {
                  const route = { ...c };
                  delete route.egressRate;
                  delete route.ingressRate;
                  delete route.returnEgressRate;
                  delete route.returnIngressRate;
                  onChange({
                    ...project,
                    edges: project.edges.map((e) =>
                      e.id === edge.id ? { ...e, data: { route } } : e,
                    ),
                  });
                }}
              >
                Reset transfer rates
              </button>
              <button
                className="button danger"
                onClick={() =>
                  onChange({
                    ...project,
                    edges: project.edges.filter((e) => e.id !== edge.id),
                  })
                }
              >
                Disconnect
              </button>
            </div>
          </details>
        );
      })}
    </div>
  );
}
