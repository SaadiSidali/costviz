import type { Kind } from "../../config/catalog";
import {
  managementDescriptions,
  managementLabels,
  Service,
  services,
} from "../../config/catalog";

export default function ManagementBadge({ kind }: { kind: Kind }) {
  if (kind === Service.users) return null;
  const mode = services[kind].management;
  return (
    <span
      className={`management-badge management-${mode}`}
      title={managementDescriptions[mode]}
    >
      {managementLabels[mode]}
    </span>
  );
}
