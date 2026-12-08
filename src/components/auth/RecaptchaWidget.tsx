import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

declare global {
  interface Window {
    grecaptcha?: {
      enterprise?: {
        ready: (cb: () => void) => void;
        render: (
          container: HTMLElement,
          params: {
            sitekey: string;
            size?: "normal" | "compact" | "invisible";
            callback?: (token: string) => void;
            "expired-callback"?: () => void;
            "error-callback"?: () => void;
          },
        ) => number;
        reset: (widgetId?: number) => void;
        execute: (widgetId?: number) => Promise<string>;
      };
    };
  }
}

let scriptPromise: Promise<void> | null = null;

function loadRecaptchaEnterprise(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.grecaptcha?.enterprise) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="recaptcha/enterprise.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("reCAPTCHA failed to load.")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://www.google.com/recaptcha/enterprise.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Google reCAPTCHA Enterprise."));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export interface RecaptchaWidgetHandle {
  reset: () => void;
  executeAsync: () => Promise<string>;
}

export interface RecaptchaWidgetProps {
  siteKey: string;
  size?: "normal" | "invisible";
  error?: string;
  onTokenChange?: (token: string) => void;
  onLoadError?: (message: string) => void;
}

/** Explicit Google reCAPTCHA Enterprise widget for Wix custom auth flows. */
export const RecaptchaWidget = forwardRef<RecaptchaWidgetHandle, RecaptchaWidgetProps>(
  function RecaptchaWidget({ siteKey, size = "normal", error, onTokenChange, onLoadError }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const widgetIdRef = useRef<number | null>(null);
    const onTokenChangeRef = useRef(onTokenChange);
    const onLoadErrorRef = useRef(onLoadError);
    onTokenChangeRef.current = onTokenChange;
    onLoadErrorRef.current = onLoadError;

    useEffect(() => {
      let active = true;
      loadRecaptchaEnterprise()
        .then(() => {
          if (!active) return;
          const enterprise = window.grecaptcha?.enterprise;
          if (!enterprise || !containerRef.current) return;
          enterprise.ready(() => {
            if (!active || !containerRef.current || widgetIdRef.current !== null) return;
            widgetIdRef.current = enterprise.render(containerRef.current, {
              sitekey: siteKey,
              size,
              callback: (token) => onTokenChangeRef.current?.(token),
              "expired-callback": () => onTokenChangeRef.current?.(""),
              "error-callback": () => {
                onTokenChangeRef.current?.("");
                onLoadErrorRef.current?.("reCAPTCHA verification encountered an error. Retry.");
              },
            });
          });
        })
        .catch((err) => {
          if (!active) return;
          onLoadErrorRef.current?.(
            err instanceof Error ? err.message : "Could not load reCAPTCHA verification.",
          );
        });

      return () => {
        active = false;
      };
    }, [siteKey, size]);

    useImperativeHandle(ref, () => ({
      reset() {
        const enterprise = window.grecaptcha?.enterprise;
        if (enterprise && widgetIdRef.current !== null) {
          enterprise.reset(widgetIdRef.current);
        }
        onTokenChangeRef.current?.("");
      },
      async executeAsync() {
        const enterprise = window.grecaptcha?.enterprise;
        if (!enterprise || widgetIdRef.current === null) {
          throw new Error("reCAPTCHA is not ready yet.");
        }
        return enterprise.execute(widgetIdRef.current);
      },
    }));

    if (size === "invisible") {
      return <div ref={containerRef} aria-hidden="true" />;
    }

    return (
      <div className="flex flex-col gap-1">
        <div ref={containerRef} className="overflow-x-auto" />
        {error && (
          <p role="alert" className="kix-field-error">
            {error}
          </p>
        )}
      </div>
    );
  },
);
