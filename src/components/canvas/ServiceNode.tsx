import type { NodeProps } from "@xyflow/react";
import {
  Handle,
  Position,
  useConnection,
  useNodeConnections,
} from "@xyflow/react";
import { Settings2 } from "lucide-react";
import { createContext, useContext } from "react";
import { Service } from "../../config/catalog";
import type { StackNode } from "../../models/model";
import { services } from "../../models/model";
import { money } from "../../utils/format";
import DatabaseBadge from "../services/DatabaseBadge";
import ManagementBadge from "../services/ManagementBadge";
import { ServiceIcon } from "../services/ServiceIcon";

export const ConfigureContext = createContext<(id: string) => void>(() => {});

function ServiceNode({ id, data, selected }: NodeProps<StackNode>) {
  const configure = useContext(ConfigureContext);
  const incoming = useNodeConnections({ id, handleType: "target" });
  const outgoing = useNodeConnections({ id, handleType: "source" });
  const connecting = useConnection((connection) => connection.inProgress);
  const s = services[data.kind];
  const label = data.profile?.label || s.name;
  const replicaPrefix = data.replicaOf ? `${data.replicaOf} · ` : "";
  const displayLabel =
    replicaPrefix && label.startsWith(replicaPrefix)
      ? label.slice(replicaPrefix.length)
      : label;
  return (
    <div
      className={`stack-node ${selected ? "selected" : ""} ${data.kind === Service.users ? "audience-node" : ""} ${data.replicaOf ? "replica-stack-member" : ""}`}
    >
      {data.kind !== Service.users && (
        <Handle
          type="target"
          position={Position.Left}
          className={incoming.length || connecting ? "" : "unused-handle"}
        />
      )}
      <div className="node-heading">
        <ServiceIcon kind={data.kind} />
        <div>
          <span className="node-provider">
            {data.dragLocked && "Pinned · "}
            {data.group && "G" + data.group + " · "}
            {data.kind === Service.users
              ? "Audience"
              : data.profile?.provider || s.provider}
          </span>
          <strong title={label}>{displayLabel}</strong>
        </div>
        {data.kind !== Service.users && (
          <button
            className="node-settings nodrag"
            title={`Configure ${data.profile?.label || s.name}`}
            aria-label={`Configure ${data.profile?.label || s.name}`}
            onClick={(event) => {
              event.stopPropagation();
              configure(id);
            }}
          >
            <Settings2 size={15} />
          </button>
        )}
      </div>
      {data.replicaOf && (
        <div className="replica-parent">Replica of {data.replicaOf}</div>
      )}
      {!!data.replicaCount && (
        <div className="replica-parent">
          {data.replicaCount} linked{" "}
          {data.replicaCount === 1 ? "replica" : "replicas"} below
        </div>
      )}
      <div className="node-detail">{data.containers?.length ? data.containers.length + " containers · " : ""}{data.detail}</div>
      <ManagementBadge kind={data.kind} />
      <DatabaseBadge node={{ data }} />
      <div className="node-footer">
        <span>
          <i style={{ background: s.color }} />
          {s.category}
        </span>
        {data.kind === Service.users ? (
          <span className="node-static">Monthly active</span>
        ) : (
          <strong>
            {money(data.cost ?? 0)}
            <small> / mo</small>
          </strong>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className={outgoing.length || connecting ? "" : "unused-handle"}
      />
    </div>
  );
}
export const nodeTypes = { service: ServiceNode };
