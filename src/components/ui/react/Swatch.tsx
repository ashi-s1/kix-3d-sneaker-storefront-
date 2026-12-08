import React from "react";

export interface SwatchProps {
  color: string;
  label: string;
  selected?: boolean;
  bordered?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

/** Circular color swatch selector button. */
export function Swatch({
  color,
  label,
  selected = false,
  bordered = false,
  disabled = false,
  onClick,
  className = "",
}: SwatchProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      disabled={disabled}
      title={label}
      onClick={onClick}
      style={{ backgroundColor: color }}
      className={[
        "kix-swatch",
        bordered ? "kix-swatch--bordered" : "",
        selected ? "kix-swatch--selected" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
