import React from "react";

export interface BrandMarkProps {
  className?: string;
}

/** Marked placeholder wordmark for the Kix storefront brand. */
export function BrandMark({ className = "" }: BrandMarkProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold tracking-tight text-[18px] leading-none text-[#111111] select-none ${className}`}
      aria-label="Kix"
      data-placeholder="brand-wordmark"
    >
      <span className="inline-block w-2 h-2 rounded-full bg-[#E10600]" aria-hidden="true" />
      <span>KIX</span>
    </span>
  );
}
