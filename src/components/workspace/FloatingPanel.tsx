import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  GripVertical,
  X,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  Panel,
  StorageKey,
  compactWidth,
  delayMs,
  reducedMotionQuery,
} from "../../config/values";
import type { Point } from "../../utils/canvas/panel-position";
import { constrainPanel } from "../../utils/canvas/panel-position";

export default function FloatingPanel({
  id,
  title,
  icon,
  children,
  initialPosition,
  width,
  open = true,
  defaultCollapsed = false,
  reveal = 0,
  badge,
  active,
  onActivate,
  onClose,
}: {
  id: string;
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  initialPosition: Point;
  width: number;
  open?: boolean;
  defaultCollapsed?: boolean;
  reveal?: number;
  badge?: ReactNode;
  active?: boolean;
  onActivate: () => void;
  onClose: () => void;
}) {
  const [key] = useState(() =>
    StorageKey.panel(id, window.innerWidth < compactWidth),
  );
  const [initial] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (
        saved &&
        Number.isFinite(saved.x) &&
        Number.isFinite(saved.y) &&
        typeof saved.collapsed === "boolean"
      )
        return saved as Point & { collapsed: boolean };
    } catch {
      /* Panel layout is optional; the stack is saved separately. */
    }
    return { ...initialPosition, collapsed: defaultCollapsed };
  });
  const [position, setPosition] = useState<Point>({
    x: initial.x,
    y: initial.y,
  });
  const [collapsed, setCollapsed] = useState(initial.collapsed);
  const [moveControls, setMoveControls] = useState(false);
  const dragged = useRef(false);
  const root = useRef<HTMLElement>(null);
  const drag = useRef<{
    pointer: number;
    start: Point;
    position: Point;
  } | null>(null);
  const positionRef = useRef(position);
  positionRef.current = position;
  function bounded(point: Point) {
    const rect = root.current?.getBoundingClientRect();
    return constrainPanel(
      point,
      {
        width: Math.min(width, rect?.width || width),
        height: rect?.height ?? 44,
      },
      { width: window.innerWidth, height: window.innerHeight },
    );
  }
  useEffect(() => {
    if (reveal > 0) setCollapsed(false);
    if (id === Panel.config && !window.matchMedia(reducedMotionQuery).matches) {
      const animation = root.current?.animate(
        [
          { opacity: 0, transform: "translateX(32px)" },
          { opacity: 1, transform: "translateX(0)" },
        ],
        { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
      return () => animation?.cancel();
    }
  }, [id, reveal]);
  useEffect(() => {
    if (!open || !root.current) return;
    const clamp = () =>
      setPosition((p) => {
        const next = bounded(p);
        return next.x === p.x && next.y === p.y ? p : next;
      });
    const observer = new ResizeObserver(clamp);
    observer.observe(root.current);
    window.addEventListener("resize", clamp);
    clamp();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", clamp);
    };
  }, [open, collapsed, width]);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ ...position, collapsed }));
      } catch {
        /* Layout is optional. */
      }
    }, delayMs.savePanel);
    return () => clearTimeout(timer);
  }, [key, position, collapsed]);
  return (
    <section
      ref={root}
      className={`floating-panel ${active ? "is-active" : ""}`}
      data-panel={id}
      hidden={!open}
      aria-label={`${title} panel`}
      style={
        {
          left: position.x,
          top: position.y,
          "--panel-width": `${width}px`,
        } as CSSProperties
      }
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
    >
      <h2 className="sr-only">{title}</h2>
      <header className="floating-panel-heading">
        <button
          type="button"
          className="panel-drag-handle"
          aria-label={`Move ${title} panel`}
          aria-describedby={`panel-move-${id}`}
          aria-expanded={moveControls}
          aria-controls={`panel-nudge-${id}`}
          title="Drag to move · Arrow keys to move when focused"
          onClick={() => {
            if (!dragged.current) setMoveControls((value) => !value);
            dragged.current = false;
          }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            dragged.current = false;
            drag.current = {
              pointer: event.pointerId,
              start: { x: event.clientX, y: event.clientY },
              position: positionRef.current,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!drag.current || drag.current.pointer !== event.pointerId)
              return;
            if (
              Math.hypot(
                event.clientX - drag.current.start.x,
                event.clientY - drag.current.start.y,
              ) > 3
            )
              dragged.current = true;
            setPosition(
              bounded({
                x:
                  drag.current.position.x +
                  event.clientX -
                  drag.current.start.x,
                y:
                  drag.current.position.y +
                  event.clientY -
                  drag.current.start.y,
              }),
            );
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId);
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onKeyDown={(event) => {
            const offsets: Record<string, Point> = {
              ArrowLeft: { x: -1, y: 0 },
              ArrowRight: { x: 1, y: 0 },
              ArrowUp: { x: 0, y: -1 },
              ArrowDown: { x: 0, y: 1 },
            };
            const delta = offsets[event.key];
            if (!delta) return;
            event.preventDefault();
            event.stopPropagation();
            const step = event.shiftKey ? 40 : 10;
            setPosition((p) =>
              bounded({ x: p.x + delta.x * step, y: p.y + delta.y * step }),
            );
          }}
        >
          <GripVertical size={13} className="panel-grip" />
          {icon}
          <span>{title}</span>
        </button>
        {badge && <span className="panel-badge">{badge}</span>}
        <button
          className="panel-action"
          aria-label={`${collapsed ? "Expand" : "Collapse"} ${title} panel`}
          aria-expanded={!collapsed}
          aria-controls={`panel-body-${id}`}
          onClick={() => setCollapsed((value) => !value)}
        >
          <ChevronDown
            size={15}
            className={collapsed ? "" : "panel-chevron-open"}
          />
        </button>
        <button
          className="panel-action panel-close"
          aria-label={`Close ${title} panel`}
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </header>
      <div
        className="panel-move-controls"
        id={`panel-nudge-${id}`}
        hidden={!moveControls}
        aria-label={`Move ${title}`}
      >
        {[
          { label: "left", x: -24, y: 0, Icon: ArrowLeft },
          { label: "up", x: 0, y: -24, Icon: ArrowUp },
          { label: "down", x: 0, y: 24, Icon: ArrowDown },
          { label: "right", x: 24, y: 0, Icon: ArrowRight },
        ].map(({ label, x, y, Icon }) => (
          <button
            key={label}
            aria-label={`Move ${title} panel ${label}`}
            onClick={() =>
              setPosition((point) =>
                bounded({ x: point.x + x, y: point.y + y }),
              )
            }
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
      <span className="sr-only" id={`panel-move-${id}`}>
        Drag this handle, click it for move buttons, or use the arrow keys to
        move the panel. Hold Shift for larger steps.
      </span>
      <div
        className="floating-panel-body"
        id={`panel-body-${id}`}
        hidden={collapsed}
      >
        {children}
      </div>
    </section>
  );
}
