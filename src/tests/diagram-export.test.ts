import { it, expect } from "vitest";
import snapshot from "../../public/pricing.json";
import { estimate, makeProject, parseRates } from "../models/model";
import { diagramSvg } from "../utils/canvas/diagram-export";

it("exports routed connections and escapes user-supplied text", () => {
  const project = makeProject("aws");
  project.name = "<script>alert(1)</script> &";
  const svg = diagramSvg(project, estimate(project, parseRates(snapshot)));
  expect(svg).not.toContain("<script>");
  expect(svg).toContain("&lt;script&gt;");
  expect(svg.match(/marker-end=/g)).toHaveLength(project.edges.length);
  expect(svg).not.toMatch(/NaN|undefined/);
});
