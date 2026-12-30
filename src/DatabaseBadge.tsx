import { databaseEngine, databaseRole } from "./database";
import type { StackNode } from "./model";
export default function DatabaseBadge({
  node,
}: {
  node: Pick<StackNode, "data">;
}) {
  if (!databaseEngine(node)) return null;
  return (
    <span
      className={`management-badge database-role role-${node.data.database?.role ?? "writer"}`}
    >
      {databaseRole(node)}
    </span>
  );
}
