import { describe, expect, it } from "vitest";
import { constrainPanel } from "../utils/canvas/panel-position";

describe("floating panel boundaries", () => {
  const viewport = { width: 1440, height: 900 };
  const size = { width: 300, height: 400 };
  it("preserves positions inside the workspace", () => {
    expect(constrainPanel({ x: 400, y: 200 }, size, viewport)).toEqual({
      x: 400,
      y: 200,
    });
  });
  it("keeps headers clear of the top bar and content above the bottom tools", () => {
    expect(constrainPanel({ x: -500, y: -200 }, size, viewport)).toEqual({
      x: 12,
      y: 84,
    });
    expect(constrainPanel({ x: 2000, y: 2000 }, size, viewport)).toEqual({
      x: 1128,
      y: 408,
    });
  });
  it("recovers a desktop position on a narrow or short viewport", () => {
    expect(
      constrainPanel(
        { x: 1100, y: 500 },
        { width: 351, height: 450 },
        { width: 375, height: 812 },
      ),
    ).toEqual({ x: 12, y: 270 });
    const tiny = constrainPanel({ x: 500, y: 500 }, size, {
      width: 250,
      height: 120,
    });
    expect(tiny).toEqual({ x: 12, y: 64 });
  });
});
