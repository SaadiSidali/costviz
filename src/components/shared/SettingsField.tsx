import type { ComponentProps, ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Key } from "../../config/values";
import "../../styles/form-controls.css";
import { editableChoices } from "../../utils/field-options";
import type { SelectChoice } from "./RichSelect";
import RichSelect from "./RichSelect";

function Field({
  id,
  label,
  children,
  hint,
}: {
  id: string;
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="settings-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && (
        <small id={`${id}-hint`} className="settings-hint">
          {hint}
        </small>
      )}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  allowEmpty = false,
  maxLength = 100,
  placeholder,
  autoFocus = false,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  maxLength?: number;
  placeholder?: string;
  autoFocus?: boolean;
  hint?: string;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <Field id={id} label={label} hint={hint}>
      <input
        id={id}
        className="form-control settings-input"
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        autoFocus={autoFocus}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onFocus={(e) => {
          if (autoFocus) e.currentTarget.select();
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => {
          const next = e.target.value.trim();
          const committed =
            (next || allowEmpty) && next.length <= maxLength ? next : value;
          setText(committed);
          onChange(committed);
        }}
        onKeyDown={(e) => {
          if (e.key === Key.enter || e.key === Key.escape) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === Key.escape) {
              e.currentTarget.value = value;
              setText(value);
            }
            e.currentTarget.blur();
          }
        }}
      />
    </Field>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = 1e9,
  step = "any",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | "any";
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((current) =>
      current.trim() && Number(current) === value ? current : String(value),
    );
  }, [value]);
  return (
    <Field id={id} label={label}>
      <input
        id={id}
        className="form-control settings-input"
        type="number"
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (
            e.target.validity.valid &&
            Number.isFinite(e.target.valueAsNumber)
          )
            onChange(e.target.valueAsNumber);
        }}
        onBlur={() => setText(String(value))}
      />
    </Field>
  );
}

export function SelectField(props: ComponentProps<typeof RichSelect>) {
  const id = useId();
  return (
    <Field id={id} label={props.label}>
      <RichSelect {...props} id={id} />
    </Field>
  );
}

export function EditableSelectField({
  label,
  value,
  options,
  onChange,
  allowEmpty = false,
  customHint,
}: {
  label: string;
  value: string;
  options: SelectChoice[];
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  customHint: string;
}) {
  const [editing, setEditing] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { choices, customValue } = editableChoices(options, value, customHint);
  return (
    <div className="settings-editable-select" ref={root}>
      <SelectField
        label={label}
        value={editing ? customValue : value}
        options={choices}
        onChange={(next) => {
          if (next === customValue) setEditing(true);
          else {
            setEditing(false);
            onChange(next);
          }
        }}
      />
      {editing && (
        <TextField
          label={`Custom ${label.toLowerCase()}`}
          value={value}
          allowEmpty={allowEmpty}
          autoFocus
          onChange={(next) => {
            onChange(next);
            setEditing(false);
            requestAnimationFrame(() => {
              if (document.activeElement === document.body)
                root.current
                  ?.querySelector<HTMLButtonElement>("[role=combobox]")
                  ?.focus({ preventScroll: true });
            });
          }}
          hint="Enter or click away to save. Escape cancels."
        />
      )}
    </div>
  );
}

export function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="settings-toggle-field">
      <input
        type="checkbox"
        role="switch"
        className="settings-toggle"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
