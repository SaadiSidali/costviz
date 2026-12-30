import { managementDescriptions, managementLabels, services } from "./catalog";
import type { Kind } from "./catalog";

export default function ManagementBadge({ kind }: { kind: Kind }) {
  if (kind === "users") return null;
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
