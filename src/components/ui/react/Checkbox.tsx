import React, { useId } from "react";
import { Icon } from "./Icon";

export interface CheckboxProps {
  id?: string;
  name?: string;
  checked: boolean;
  disabled?: boolean;
  error?: string;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

/** Accessible custom checkbox primitive matching design-system dark check styling. */
export function Checkbox({
  id,
  name,
  checked,
  disabled = false,
  error,
  onChange,
  children,
  className = "",
}: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;
  const errorId = error ? `${checkboxId}-error` : undefined;

  return (
    <div className={`kix-field ${className}`.trim()}>
      <label htmlFor={checkboxId} className="kix-checkbox-label">
        <input
          id={checkboxId}
          name={name}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
          onChange={(e) => onChange(e.target.checked)}
          className="kix-checkbox-input"
        />
        <span
          className={`kix-checkbox-box ${error ? "kix-checkbox-box--error" : ""}`.trim()}
          aria-hidden="true"
        >
          {checked && <Icon name="check" size={11} strokeWidth={2.8} />}
        </span>
        <span>{children}</span>
      </label>
      {error && (
        <p id={errorId} className="kix-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
