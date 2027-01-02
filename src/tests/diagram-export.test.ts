import { regionalSnapshotDate } from "../config/catalog";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrintReport, standaloneReport } from "../components/billing/PrintReport";
import { money } from "../utils/format";
import { it, expect } from "vitest";
import snapshot from "../../public/pricing.json";
import { estimate, makeProject, parseRates } from "../models/model";
import { diagramDrawio, diagramMermaid, diagramSvg, markdownReport, pngSize } from "../utils/canvas/diagram-export";

it("prints the adjusted quote separately and escapes recipient text", () => {
  const project = makeProject("edge");
  const rates = parseRates(snapshot);
  const quotation = { recipient: "<client>", date: "2027-01-01", rows: [["Monthly total", "DZD 250"]] };
  const html = renderToStaticMarkup(createElement(PrintReport, { project, rates, result: estimate(project, rates), quotation }));
  expect(html).toContain("Prepared for &lt;client&gt;");
  expect(html).toContain("DZD 250");
  expect(html).toContain("Monthly charges by service");
});

it("prints the current diagram and monthly totals with escaped stack names", () => {
  const project = makeProject("aws");
  project.name = "<unsafe>";
  const rates = parseRates(snapshot);
  const result = estimate(project, rates);
  const html = renderToStaticMarkup(createElement(PrintReport, { project, rates, result }));
  const offline = standaloneReport(html.slice(html.indexOf("<main>")));
  expect(offline).toContain("&lt;unsafe&gt;");
  expect(offline).toContain("default-src 'none'");
  expect(offline).toContain("data:image/svg+xml");
  expect(offline).not.toMatch(/<button|<script|<unsafe>/);
  expect(html).toContain("data:image/svg+xml");
  expect(html).toContain(money(result.total));
  expect(html).toContain("Base snapshot " + rates.checkedAt);
  expect(html).toContain("Regional refresh " + regionalSnapshotDate);
});

it("uses stable Mermaid identifiers and retains every directed edge", () => {
  const project = makeProject("aws");
  const diagram = diagramMermaid(project);
  expect(diagram).toContain("flowchart LR");
  expect(diagram).toContain("n0 --> n1");
  expect(diagram.match(/-->/g)).toHaveLength(project.edges.length);
});

it("keeps injected Markdown outside the diagram and includes monthly totals", () => {
  const project = makeProject("aws");
  project.name = "<img>\n```";
  const result = estimate(project, parseRates(snapshot));
  const report = markdownReport(project, result);
  expect(report).not.toContain("<img>");
  expect(report.match(/```/g)).toHaveLength(2);
  expect(report).toContain(money(result.total));
});

it("bounds PNG allocation while preserving diagram proportions", () => {
  expect(pngSize(800, 400)).toEqual({ width: 1600, height: 800 });
  expect(pngSize(10000, 20000)).toEqual({ width: 2048, height: 4096 });
});

it("exports editable Draw.io cells with original coordinates and wiring", () => {
  const project = makeProject("edge");
  project.nodes[0].position = { x: -34, y: 77 };
  const xml = diagramDrawio(project);
  expect(xml).toContain('x="-34" y="77"');
  expect(xml).toContain('source="n0" target="n1"');
  expect(xml.match(/vertex="1"/g)).toHaveLength(project.nodes.length);
  expect(xml.match(/edge="1"/g)).toHaveLength(project.edges.length);
});

it("exports routed connections and escapes user-supplied text", () => {
  const project = makeProject("aws");
  project.name = "<script>alert(1)</script> &";
  const svg = diagramSvg(project, estimate(project, parseRates(snapshot)));
  expect(svg).not.toContain("<script>");
  expect(svg).toContain("&lt;script&gt;");
  expect(svg.match(/marker-end=/g)).toHaveLength(project.edges.length);
  expect(svg).not.toMatch(/NaN|undefined/);
});
