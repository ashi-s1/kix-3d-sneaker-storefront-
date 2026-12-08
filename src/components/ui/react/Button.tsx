import React from "react";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "chip-default"
  | "chip-hover"
  | "chip-pressed"
  | "chip-disabled";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  leftIcon?: IconName;
  rightIcon?: IconName;
  leftElement?: React.ReactNode;
  centered?: boolean;
  display?: boolean;
  loading?: boolean;
  href?: string;
}

/** Primary, secondary, and state-chip button primitive. */
export function Button({
  variant = "primary",
  leftIcon,
  rightIcon,
  leftElement,
  centered = false,
  display = false,
  loading = false,
  href,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const isChip = variant.startsWith("chip-");
  const isDisabled = Boolean(disabled || loading || variant === "chip-disabled");
  const classes = [
    "kix-btn",
    isChip ? "kix-btn--chip" : "",
    centered ? "kix-btn--centered" : "",
    display ? "kix-btn--display" : "",
    `kix-btn--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      {loading ? (
        <Icon name="loader" size={16} strokeWidth={1.8} className="animate-spin" />
      ) : leftElement ? (
        leftElement
      ) : leftIcon ? (
        <Icon name={leftIcon} size={16} strokeWidth={1.7} />
      ) : (
        rightIcon && !centered && <span className="w-4" aria-hidden="true" />
      )}
      <span>{children}</span>
      {!loading && rightIcon && <Icon name={rightIcon} size={15} strokeWidth={1.8} />}
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        className={classes}
        onClick={rest.onClick as unknown as React.MouseEventHandler<HTMLAnchorElement>}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={classes}
      {...rest}
    >
      {content}
    </button>
  );
}
