import React from "react";
import { Icon } from "./Icon";

export interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange?: (next: number) => void;
  className?: string;
}

/** Quantity increment/decrement stepper control. */
export function QuantityStepper({
  value,
  min = 1,
  max = 99,
  onChange,
  className = "",
}: QuantityStepperProps) {
  return (
    <div className={`kix-stepper ${className}`.trim()} role="group" aria-label="Quantity">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={value <= min}
        onClick={() => onChange?.(Math.max(min, value - 1))}
        className="kix-stepper-btn"
      >
        <Icon name="minus" size={14} strokeWidth={1.8} />
      </button>
      <span className="kix-stepper-val" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={value >= max}
        onClick={() => onChange?.(Math.min(max, value + 1))}
        className="kix-stepper-btn"
      >
        <Icon name="plus" size={14} strokeWidth={1.8} />
      </button>
    </div>
  );
}
