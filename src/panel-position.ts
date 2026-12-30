export type Point = { x: number; y: number };
export function constrainPanel(
  position: Point,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): Point {
  const top = Math.min(84, Math.max(12, viewport.height - 56));
  return {
    x: Math.max(
      12,
      Math.min(position.x, Math.max(12, viewport.width - size.width - 12)),
    ),
    y: Math.max(
      top,
      Math.min(position.y, Math.max(top, viewport.height - size.height - 92)),
    ),
  };
}
