import React from "react";

export interface SizePillProps {
  sizeLabel: string;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

/** Shoe size selection pill button. */
export function SizePill({
  sizeLabel,
  selected = false,
  disabled = false,
  onClick,
  className = "",
}: SizePillProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={[
        "kix-size-pill",
        selected ? "kix-size-pill--selected" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {sizeLabel}
    </button>
  );
}
