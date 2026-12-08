import React from "react";
import {
  buildConicGradient,
  isMostlyLightSlices,
  type DesignColorSlice,
} from "../../../wix/storefront/customizer";

export interface ProportionalSwatchProps {
  slices: DesignColorSlice[];
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Circular proportional multi-color swatch matching `.kix-swatch`, rendering a
 * conic-gradient where each chosen color fills its share of the model's parts.
 */
export function ProportionalSwatch({
  slices,
  label,
  selected = false,
  disabled = false,
  onClick,
  className = "",
}: ProportionalSwatchProps) {
  const background = buildConicGradient(slices);
  const bordered = isMostlyLightSlices(slices);
  const classes = [
    "kix-swatch",
    "kix-swatch--custom",
    bordered ? "kix-swatch--bordered" : "",
    selected ? "kix-swatch--selected" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (!onClick) {
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        style={{ background }}
        className={classes}
      />
    );
  }

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      disabled={disabled}
      title={label}
      onClick={onClick}
      style={{ background }}
      className={classes}
    />
  );
}
