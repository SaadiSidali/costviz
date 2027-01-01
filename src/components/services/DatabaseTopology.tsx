import type { Edge } from "@xyflow/react";
import { useState } from "react";
import { planOf, profileOf, services } from "../../config/catalog";
import {
  DatabaseRole,
  ManagementMode,
  type ReplicaRole,
} from "../../config/values";
import type { StackNode } from "../../models/model";
import {
  databaseEngine,
  databaseRole,
  readReplicaLimit,
  requiredDatabaseDisk,
} from "../../utils/database";
import { canonicalZone } from "../../utils/locations";
import { NumberField } from "../shared/SettingsField";
export default function DatabaseTopology({
  node,
  nodes,
  edges,
  onAdd,
}: {
  node: StackNode;
  nodes: StackNode[];
  edges: Edge[];
  onAdd: (role: ReplicaRole, count: number) => void;
}) {
  const [count, setCount] = useState(1);
  if (!databaseEngine(node)) return null;
  const d = node.data.database,
    p = profileOf(node),
    plan = planOf(node.data.kind, p);
  const primary = nodes.find((n) => n.id === d?.primaryId);
  const replicas = nodes.filter((n) => n.data.database?.primaryId === node.id);
  const writer = !d || d.role === DatabaseRole.writer;
  const paths = writer
    ? replicas.map((n) =>
        edges.find((e) => e.source === node.id && e.target === n.id),
      )
    : [edges.find((e) => e.source === d.primaryId && e.target === node.id)];
  return (
    <div className="database-topology">
      <strong>Database topology · {databaseRole(node)}</strong>
      <p>
        {writer
          ? node.data.config.nodeCount > 1
            ? "This node is an aggregate instance budget. Use one instance per node to model a writer and individually placed replicas."
            : "One writer accepts writes. Read replicas serve read-only traffic and can lag behind the primary. A failover standby is reserved for recovery; it is not read capacity."
          : `Replicates from ${primary ? profileOf(primary).label : "missing primary"}. Compute and disk are billed for this instance. Replication traffic is configured on its connection.`}
      </p>
      {plan.haIncluded && (
        <p className="database-note">
          This HA plan includes its provider-managed standby and replicated
          storage. Do not add another standby fee. Separate read replicas use
          the matching single-instance plan.
        </p>
      )}
      {plan.haIncluded &&
        p.standbyZone &&
        canonicalZone({ ...p, zone: p.standbyZone }) === canonicalZone(p) && (
          <p className="database-note">
            Primary and standby use the same zone label. That does not provide
            zone-failure protection; verify whether the provider supports this
            placement.
          </p>
        )}
      {paths.some((p) => !p) && (
        <p className="database-note">
          A replication connection is missing. Reconnect the primary to its
          replica in Connections; network cost is incomplete until the route is
          restored.
        </p>
      )}
      {paths.some(
        (p) => p && !(p.data?.route as { forwardGB?: number })?.forwardGB,
      ) && (
        <p className="database-note">
          Replication volume is not entered. Set monthly WAL/binlog GB on each
          connection. Transfer is currently budgeted at zero usage, not inferred
          from object downloads or SQL query counts.
        </p>
      )}
      {!writer && (
        <p className="database-note">
          Replica disk is budgeted at least at the primary allocation:{" "}
          {requiredDatabaseDisk(node, nodes)} GB. Logical/partial replication
          and shared cluster storage need a custom estimate.
        </p>
      )}
      <div className="database-members">
        {(writer
          ? [node, ...replicas]
          : primary
            ? [primary, node]
            : [node]
        ).map((n) => (
          <div key={n.id}>
            <span>{databaseRole(n)}</span>
            <strong>{profileOf(n).label}</strong>
            <small>
              {profileOf(n).region} · {canonicalZone(profileOf(n))}
            </small>
          </div>
        ))}
        {writer && plan.haIncluded && (
          <div>
            <span>Included failover standby · no reads</span>
            <strong>{p.label} · standby</strong>
            <small>
              {p.region} · {p.standbyZone || "Provider-selected zone"}
            </small>
          </div>
        )}
      </div>
      {writer && (
        <>
          {node.data.config.nodeCount !== 1 ? (
            <p className="database-note">
              Topology uses one canvas node per instance. Set Instances /
              replicas to 1 before adding named replicas; existing aggregate
              budgets are preserved until you do.
            </p>
          ) : (
            <>
              <NumberField
                label="Read replicas to add"
                value={count}
                min={1}
                max={readReplicaLimit(node)}
                step={1}
                onChange={setCount}
              />
              <button
                className="button secondary"
                onClick={() => onAdd(DatabaseRole.replica, count)}
              >
                Add read replicas
              </button>
              {services[node.data.kind].management ===
                ManagementMode.selfHosted &&
                !replicas.some(
                  (n) =>
                    n.data.database?.primaryId === node.id &&
                    n.data.database.role === DatabaseRole.standby,
                ) && (
                  <button
                    className="button secondary"
                    onClick={() => onAdd(DatabaseRole.standby, 1)}
                  >
                    Add failover standby
                  </button>
                )}
            </>
          )}
          {services[node.data.kind].management === ManagementMode.managed &&
            !plan.haIncluded && (
              <p className="database-note">
                For managed failover, select a published HA / Multi-AZ plan. A
                standalone read replica is not an automatic-failover standby.
              </p>
            )}
        </>
      )}
      <small>
        Replication GB, initial copy, backup retention, I/O and operational work
        must be budgeted. This models costs and roles; it does not provision a
        cluster or predict capacity, lag or failover time.
      </small>
    </div>
  );
}
