import { DatabaseRole } from "../../config/values";
import type { StackNode } from "../../models/model";
import { databaseEngine, databaseRole } from "../../utils/database";
export default function DatabaseBadge({
  node,
}: {
  node: Pick<StackNode, "data">;
}) {
  if (!databaseEngine(node)) return null;
  return (
    <span
      className={`management-badge database-role role-${node.data.database?.role ?? DatabaseRole.writer}`}
    >
      {databaseRole(node)}
    </span>
  );
}
