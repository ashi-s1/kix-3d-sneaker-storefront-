import React from "react";

export interface CategoryPillProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}

/** Rounded-full category filter pill button. */
export function CategoryPill({
  label,
  active = false,
  onClick,
  className = "",
}: CategoryPillProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={[
        "kix-cat-pill",
        active ? "kix-cat-pill--active" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {label}
    </button>
  );
}
