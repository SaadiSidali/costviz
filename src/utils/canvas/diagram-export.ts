import type { Estimate, Project } from "../../models/model";
import { money, number } from "../format";
import { nodeLabel } from "../pricing/billing";
import { layoutRoutes, routePath } from "./route-layout";

function escapeText(value: string) {
  return value.replace(/[\u0000-\u001f]/g, " ").replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function diagramDrawio(project: Project) {
  const ids = new Map(project.nodes.map((n, i) => [n.id, "n" + i]));
  const cells = project.nodes.map(node => {
    const { x, y } = node.position;
    const label = escapeText(nodeLabel(node)).replaceAll('"', "&quot;");
    return `<mxCell id="${ids.get(node.id)}" value="${label}" vertex="1" parent="1" style="rounded=1;whiteSpace=wrap;html=0;fillColor=#e9f6f2;strokeColor=#176558;">
      <mxGeometry x="${x}" y="${y}" width="${node.measured?.width ?? 222}" height="${node.measured?.height ?? 154}" as="geometry"/>
    </mxCell>`;
  });
  project.edges.forEach((edge, i) => cells.push(
    `<mxCell id="e${i}" edge="1" parent="1" source="${ids.get(edge.source)}" target="${ids.get(edge.target)}" style="edgeStyle=orthogonalEdgeStyle;endArrow=block;">
      <mxGeometry relative="1" as="geometry"/>
    </mxCell>`));
  return `<mxfile><diagram name="Architecture"><mxGraphModel><root>
    <mxCell id="0"/><mxCell id="1" parent="0"/>
    ${cells.join("\n")}
  </root></mxGraphModel></diagram></mxfile>`;
}

export function diagramMermaid(project: Project) {
  const ids = new Map(project.nodes.map((node, i) => [node.id, "n" + i]));
  const lines = ["flowchart LR"];
  for (const node of project.nodes) {
    const label = nodeLabel(node).replace(/\s+/g, " ").replace(/[^\p{L}\p{N} ._()-]/gu,
      ch => "#" + ch.codePointAt(0) + ";");
    lines.push('  ' + ids.get(node.id) + '["' + label + '"]');
  }
  for (const edge of project.edges) lines.push("  " + ids.get(edge.source) + " --> " + ids.get(edge.target));
  return lines.join("\n");
}

export function markdownReport(project: Project, result: Estimate) {
  const clean = (value: string) => value.replace(/\s+/g, " ").replace(/[^\p{L}\p{N} .-]/gu,
    ch => "&#" + ch.codePointAt(0) + ";");
  const labels = new Map(project.nodes.map(n => [n.id, clean(nodeLabel(n))]));
  return [
    "# " + clean(project.name || "Untitled stack"), "",
    money(result.total) + " per month · USD planning estimate", "",
    number(project.workload.users) + " active users · " + number(result.apiRequests) +
      " requests · " + number(project.workload.storageGB) + " GB stored", "",
    "```mermaid", diagramMermaid(project), "```", "",
    "| Service | Monthly cost |", "| --- | ---: |",
    ...result.items.map(item => "| " + labels.get(item.id) + " | " + money(item.total) + " |"),
    "| **Total** | **" + money(result.total) + "** |", "",
  ].join("\n");
}

export function pngSize(width: number, height: number) {
  const scale = Math.min(2, 4096 / Math.max(width, height));
  return { width: Math.ceil(width * scale), height: Math.ceil(height * scale) };
}

export async function diagramPng(project: Project, result: Estimate) {
  const svg = diagramSvg(project, result);
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement as unknown as SVGSVGElement;
  const { width, height } = root.viewBox.baseVal;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, pngSize(width, height));
  root.setAttribute("width", String(canvas.width));
  root.setAttribute("height", String(canvas.height));
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(root.outerHTML);
  await image.decode();
  const context = canvas.getContext("2d");
  if (!context) throw Error("Canvas unavailable");
  context.drawImage(image, 0, 0);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("PNG unavailable")), "image/png"));
}

export function diagramSvg(project: Project, estimate: Estimate) {
  const { nodes, edges } = project;
  const routes = layoutRoutes(nodes, edges);
  const costs = new Map(estimate.items.map((item) => [item.id, item.total]));
  const boxes = nodes.map((node) => ({
    node, ...node.position, w: node.measured?.width ?? 222, h: node.measured?.height ?? 154,
  }));
  let left = Math.min(...boxes.map((b) => b.x)), top = Math.min(...boxes.map((b) => b.y));
  let right = Math.max(...boxes.map((b) => b.x + b.w)), bottom = Math.max(...boxes.map((b) => b.y + b.h));
  const paths = Array.from(routes.values(), (points) => {
    for (const { x, y } of points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    return `<path d="${routePath(points)}" stroke="#577197" stroke-width="2" fill="none" marker-end="url(#arrow)"/>`;
  });
  const cards = boxes.map(({ node, x, y, w, h }) => {
    const name = nodeLabel(node);
    const label = name.length > 22 ? Array.from(name).slice(0, 21).join("") + "…" : name;
    const price = node.id === "users" ? number(project.workload.users) + " active users" : money(costs.get(node.id) ?? 0) + " / mo";
    return `<g transform="translate(${x} ${y})">
      <title>${escapeText(name)}</title>
      <rect width="${w}" height="${h}" rx="14" fill="white" stroke="#b1c5dc"/>
      <text x="14" y="${h/2 - 8}" font-size="14" font-weight="bold">${escapeText(label)}</text>
      <text x="14" y="${h/2 + 22}" fill="#14675d">${price}</text>
    </g>`;
  });
  const width = Math.max(540, right - left + 64), height = bottom - top + 120;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left-32} ${top-88} ${width} ${height}" font-family="Arial, sans-serif" fill="#183352">
    <title>${escapeText(project.name)}</title>
    <defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill="#577197"/></marker></defs>
    <rect x="${left-32}" y="${top-88}" width="${width}" height="${height}" fill="#f5f8fc"/>
    <text x="${left}" y="${top-38}" font-size="18" font-weight="bold">CostViz · ${money(estimate.total)} / month</text>
    ${paths.join("")}${cards.join("")}
  </svg>`;
}
