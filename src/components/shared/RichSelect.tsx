import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Key, mousePointer } from "../../config/values";
import "../../styles/form-controls.css";
import "../../styles/rich-select.css";

export type SelectChoice = {
  value: string;
  label: string;
  description?: string;
  meta?: string;
  icon?: ReactNode;
  group?: string;
};

export default function RichSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  name,
  id: fieldId,
}: {
  label: string;
  value?: string;
  options: SelectChoice[];
  onChange?: (value: string) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
}) {
  const generatedId = useId();
  const id = fieldId ?? generatedId;
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [internal, setInternal] = useState(options[0]?.value ?? "");
  const selected =
    options.find((o) => o.value === (value ?? internal)) ?? options[0];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState({
    left: 0,
    top: 0,
    width: 320,
    maxHeight: 400,
  });
  const typed = useRef({ text: "", time: 0 });
  const unavailable = disabled || !options.length;

  function show(index = options.indexOf(selected)) {
    if (unavailable) return;
    trigger.current?.focus({ preventScroll: true });
    setActive(Math.max(0, index));
    setOpen(true);
  }
  function choose(index: number) {
    const choice = options[index];
    if (!choice) return;
    if (choice.value !== selected?.value) {
      setInternal(choice.value);
      onChange?.(choice.value);
    }
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const r = trigger.current!.getBoundingClientRect();
      const width = Math.min(Math.max(r.width, 360), innerWidth - 24);
      const below = innerHeight - r.bottom - 20;
      const above = r.top - 20;
      const down = below >= Math.min(340, above);
      const maxHeight = Math.max(80, Math.min(440, down ? below : above));
      const height = Math.min(
        popup.current?.scrollHeight ?? maxHeight,
        maxHeight,
      );
      setPosition({
        width,
        left: Math.max(12, Math.min(r.left, innerWidth - width - 12)),
        top: down ? r.bottom + 8 : Math.max(12, r.top - height - 8),
        maxHeight,
      });
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(trigger.current!);
    const outside = (e: PointerEvent) => {
      if (
        !trigger.current?.contains(e.target as Node) &&
        !popup.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const scroll = (e: Event) => {
      if (!popup.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", scroll, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) typed.current = { text: "", time: 0 };
    else
      popup.current
        ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, active]);
  return (
    <div className="rich-select">
      {name && (
        <input
          type="hidden"
          name={name}
          value={selected?.value ?? ""}
          disabled={disabled}
        />
      )}
      <button
        id={id}
        ref={trigger}
        type="button"
        role="combobox"
        className="form-control rich-select-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={unavailable}
        onClick={() => (open ? setOpen(false) : show())}
        onBlur={(e) => {
          if (!popup.current?.contains(e.relatedTarget as Node)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === Key.escape && !open) return;
          if (
            [
              "ArrowDown",
              "ArrowUp",
              "Home",
              "End",
              "Enter",
              " ",
              "Escape",
            ].includes(e.key)
          ) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === Key.escape) setOpen(false);
            else if (e.key === Key.enter || e.key === Key.space)
              open ? choose(active) : show();
            else if (e.key === Key.home) show(0);
            else if (e.key === Key.end) show(options.length - 1);
            else if (!open) show();
            else
              setActive((i) =>
                Math.max(
                  0,
                  Math.min(
                    options.length - 1,
                    i + (e.key === Key.down ? 1 : -1),
                  ),
                ),
              );
          } else if (e.key === Key.tab) setOpen(false);
          else if (
            e.key.length === 1 &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey
          ) {
            e.preventDefault();
            e.stopPropagation();
            const now = Date.now();
            const text =
              (now - typed.current.time < 700 ? typed.current.text : "") +
              e.key.toLowerCase();
            typed.current = { text, time: now };
            const match = options.findIndex((o) =>
              o.label.toLowerCase().startsWith(text),
            );
            if (match >= 0) show(match);
          }
        }}
      >
        {selected?.icon && (
          <span className="rich-select-icon" aria-hidden="true">
            {selected.icon}
          </span>
        )}
        <span className="rich-select-value">
          {selected?.label ?? "No services available"}
        </span>
        <ChevronDown
          size={16}
          className="rich-select-chevron"
          aria-hidden="true"
        />
      </button>
      {open &&
        createPortal(
          <div
            ref={popup}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="rich-select-popup"
            style={position}
            onPointerDown={(e) => e.preventDefault()}
          >
            <div className="rich-select-caption" role="presentation">
              {label}
              <span>Choose an option</span>
            </div>
            {options.map((o, i) => (
              <div key={o.value} role="presentation">
                {o.group && o.group !== options[i - 1]?.group && (
                  <div className="rich-select-group" role="presentation">
                    {o.group}
                  </div>
                )}
                <div
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={selected?.value === o.value}
                  aria-labelledby={`${id}-${i}-label`}
                  aria-describedby={
                    o.description || o.meta ? `${id}-${i}-detail` : undefined
                  }
                  data-index={i}
                  className={`rich-select-option ${active === i ? "is-highlighted" : ""}`}
                  onPointerMove={(e) => {
                    if (e.pointerType === mousePointer) setActive(i);
                  }}
                  onClick={() => choose(i)}
                >
                  {o.icon && (
                    <span className="rich-select-icon" aria-hidden="true">
                      {o.icon}
                    </span>
                  )}
                  <span className="rich-select-copy">
                    <strong id={`${id}-${i}-label`}>{o.label}</strong>
                    <span
                      id={`${id}-${i}-detail`}
                      className="rich-select-detail"
                    >
                      {o.meta && (
                        <span className="rich-select-meta">{o.meta}</span>
                      )}
                      {o.description && <span>{o.description}</span>}
                    </span>
                  </span>
                  {selected?.value === o.value && (
                    <Check
                      size={16}
                      className="rich-select-check"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>,
          trigger.current?.closest("dialog") ?? document.body,
        )}
    </div>
  );
}
