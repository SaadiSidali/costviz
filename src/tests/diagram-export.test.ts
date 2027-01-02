import { regionalSnapshotDate } from "../config/catalog";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrintReport, standaloneReport } from "../components/billing/PrintReport";
import { money } from "../utils/format";
import { it, expect } from "vitest";
import snapshot from "../../public/pricing.json";
import { estimate, makeProject, parseRates } from "../models/model";
import { diagramMermaid, diagramSvg } from "../utils/canvas/diagram-export";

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

it("exports routed connections and escapes user-supplied text", () => {
  const project = makeProject("aws");
  project.name = "<script>alert(1)</script> &";
  const svg = diagramSvg(project, estimate(project, parseRates(snapshot)));
  expect(svg).not.toContain("<script>");
  expect(svg).toContain("&lt;script&gt;");
  expect(svg.match(/marker-end=/g)).toHaveLength(project.edges.length);
  expect(svg).not.toMatch(/NaN|undefined/);
});
