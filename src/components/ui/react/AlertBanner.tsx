import React from "react";
import { Icon } from "./Icon";

export interface AlertBannerProps {
  variant?: "error" | "info" | "success";
  message: string;
  className?: string;
}

/** Inline error, informational, or success banner primitive. */
export function AlertBanner({
  variant = "error",
  message,
  className = "",
}: AlertBannerProps) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`kix-alert kix-alert--${variant} ${className}`.trim()}
    >
      <Icon
        name={variant === "success" ? "check" : "alert-circle"}
        size={16}
        strokeWidth={1.8}
        className="shrink-0 mt-[1px]"
      />
      <span>{message}</span>
    </div>
  );
}
