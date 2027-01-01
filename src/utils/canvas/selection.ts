import type { StackNode } from "../../models/model";

export function editGroup(nodes: StackNode[], action: "group" | "ungroup" | "select") {
  const selected = nodes.filter((n) => n.selected);
  if (!selected.length || (action === "group" && selected.length < 2)) return nodes;
  const groups = new Set(selected.map((n) => n.data.group).filter(Boolean));
  if (action === "select")
    return nodes.map((n) => groups.has(n.data.group) ? { ...n, selected: true } : n);
  const used = new Set(nodes.map((n) => n.data.group));
  let group = 1;
  while (used.has(group)) group++;
  return nodes.map((n) => {
    if (action === "group" ? !n.selected : !groups.has(n.data.group)) return n;
    const data = { ...n.data };
    if (action === "group") data.group = group;
    else delete data.group;
    return { ...n, data };
  });
}
