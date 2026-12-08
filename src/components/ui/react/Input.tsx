import React, { useId, useState } from "react";
import { Icon } from "./Icon";

export type InputVariant = "text" | "email" | "search" | "password" | "select";

export interface InputProps {
  variant?: InputVariant;
  id?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  options?: string[];
  ariaLabel?: string;
  autoComplete?: string;
  disabled?: boolean;
  error?: string;
  className?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
}

/** Text, email, search, password (with visibility toggle), and select input primitive with optional label and error state. */
export function Input({
  variant = "text",
  id,
  name,
  label,
  placeholder,
  value,
  defaultValue,
  options = [],
  ariaLabel,
  autoComplete,
  disabled = false,
  error,
  className = "",
  onChange,
  onBlur,
}: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const errorClass = error ? "kix-input--error" : "";

  const renderControl = () => {
    if (variant === "select") {
      return (
        <div className="kix-input-wrap">
          <select
            id={inputId}
            name={name}
            disabled={disabled}
            aria-label={ariaLabel || label || placeholder || "Select option"}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={errorId}
            value={value}
            defaultValue={value === undefined ? defaultValue ?? "" : undefined}
            onChange={(e) => onChange?.(e.target.value)}
            onBlur={onBlur}
            className={`kix-input kix-input--select ${errorClass}`.trim()}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <span className="kix-input-icon-right kix-input-icon-right--static">
            <Icon name="chevron-down" size={16} strokeWidth={1.8} />
          </span>
        </div>
      );
    }

    if (variant === "search") {
      return (
        <div className="kix-input-wrap">
          <span className="kix-input-icon-left">
            <Icon name="search" size={16} strokeWidth={1.7} />
          </span>
          <input
            id={inputId}
            name={name}
            type="search"
            disabled={disabled}
            autoComplete={autoComplete}
            aria-label={ariaLabel || label || placeholder || "Search"}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={errorId}
            placeholder={placeholder}
            value={value}
            defaultValue={defaultValue}
            onChange={(e) => onChange?.(e.target.value)}
            onBlur={onBlur}
            className={`kix-input kix-input--search ${errorClass}`.trim()}
          />
        </div>
      );
    }

    if (variant === "password") {
      return (
        <div className="kix-input-wrap">
          <input
            id={inputId}
            name={name}
            type={showPassword ? "text" : "password"}
            disabled={disabled}
            autoComplete={autoComplete}
            aria-label={ariaLabel || label || placeholder || "Password"}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={errorId}
            placeholder={placeholder}
            value={value}
            defaultValue={defaultValue}
            onChange={(e) => onChange?.(e.target.value)}
            onBlur={onBlur}
            className={`kix-input kix-input--password ${errorClass}`.trim()}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((prev) => !prev)}
            className="kix-input-icon-right"
          >
            <Icon name={showPassword ? "eye-off" : "eye"} size={16} strokeWidth={1.7} />
          </button>
        </div>
      );
    }

    return (
      <div className="kix-input-wrap">
        <input
          id={inputId}
          name={name}
          type={variant === "email" ? "email" : "text"}
          disabled={disabled}
          autoComplete={autoComplete}
          aria-label={ariaLabel || label || placeholder || "Input"}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
          placeholder={placeholder}
          value={value}
          defaultValue={defaultValue}
          onChange={(e) => onChange?.(e.target.value)}
          onBlur={onBlur}
          className={`kix-input ${errorClass}`.trim()}
        />
      </div>
    );
  };

  if (!label && !error) {
    return <div className={className || undefined}>{renderControl()}</div>;
  }

  return (
    <div className={`kix-field ${className}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="kix-field-label">
          {label}
        </label>
      )}
      {renderControl()}
      {error && (
        <p id={errorId} className="kix-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
