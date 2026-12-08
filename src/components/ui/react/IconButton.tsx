import React from "react";
import { Icon, type IconName } from "./Icon";

export type IconButtonVariant = "outline" | "solid" | "tile" | "circle";
export type IconButtonSize = "default" | "square";

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  iconSize?: number;
}

/** Square rounded icon action button. */
export function IconButton({
  icon,
  label,
  variant = "outline",
  size = "default",
  iconSize,
  className = "",
  type = "button",
  ...rest
}: IconButtonProps) {
  const variantClass =
    variant === "solid"
      ? "kix-icon-btn--solid"
      : variant === "tile"
        ? "kix-icon-btn--tile"
        : variant === "circle"
          ? "kix-icon-btn--circle"
          : "";
  const sizeClass = size === "square" ? "kix-icon-btn--square" : "";
  const resolvedSize = iconSize ?? (variant === "tile" || variant === "circle" ? 15 : 18);

  return (
    <button
      type={type}
      aria-label={label}
      className={`kix-icon-btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      <Icon name={icon} size={resolvedSize} strokeWidth={1.7} />
    </button>
  );
}
