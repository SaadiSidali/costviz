import { expect, it } from "vitest";
import { Vector3, TubeGeometry } from "three";
import { sceneConnectionCurve } from "../utils/canvas/scene-geometry";

it("keeps collapsed, straight and reversed 3D connections finite for tubes, arrows and moving packets", () => {
  for (const [a, b] of [
    [new Vector3(0, 0.17, 0), new Vector3(0, 0.17, 0)],
    [new Vector3(1, 0.17, 1), new Vector3(8, 0.17, 1)],
    [new Vector3(8, 0.17, 2), new Vector3(1, 0.17, 5)],
  ]) {
    const curve = sceneConnectionCurve(a, b),
      tube = new TubeGeometry(curve, 36, 0.028, 6, false);
    for (const value of tube.attributes.position.array)
      expect(Number.isFinite(value)).toBe(true);
    for (const t of [0, 0.1, 0.5, 0.9, 1]) {
      expect(curve.getPointAt(t).toArray().every(Number.isFinite)).toBe(true);
      expect(curve.getTangentAt(t).length()).toBeCloseTo(1);
    }
    tube.dispose();
  }
});
