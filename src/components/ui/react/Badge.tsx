import React from "react";

export type BadgeVariant =
  | "solid-sale"
  | "solid-primary"
  | "soft-sale"
  | "info"
  | "muted"
  | "success"
  | "surface";

export interface BadgeProps {
  variant?: BadgeVariant;
  size?: "md" | "sm";
  className?: string;
  children: React.ReactNode;
}

/** Product, sale, and status badge primitive. */
export function Badge({
  variant = "muted",
  size = "md",
  className = "",
  children,
}: BadgeProps) {
  return (
    <span
      className={[
        "kix-badge",
        size === "sm" ? "kix-badge--sm" : "",
        `kix-badge--${variant}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}
