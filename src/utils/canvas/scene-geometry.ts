import { CatmullRomCurve3, Vector3 } from "three";

export function sceneConnectionCurve(
  start: Vector3,
  end: Vector3,
  via?: Vector3[],
) {
  const mid = (start.x + end.x) / 2;
  const points = [
    start,
    ...(via ?? [
      new Vector3(mid, start.y, start.z),
      new Vector3(mid, end.y, end.z),
    ]),
    end,
  ].filter((p, i, a) => i === 0 || p.distanceToSquared(a[i - 1]) > 1e-10);
  if (points.length === 1)
    points.push(start.clone().add(new Vector3(0.02, 0, 0)));
  return new CatmullRomCurve3(points, false, "centripetal");
}
