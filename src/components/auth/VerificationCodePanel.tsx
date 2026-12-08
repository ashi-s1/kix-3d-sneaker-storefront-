import React, { useState } from "react";
import { Input } from "../ui/react/Input";
import { Button } from "../ui/react/Button";
import { AlertBanner } from "../ui/react/AlertBanner";

export interface VerificationCodePanelProps {
  email: string;
  title?: string;
  busy?: boolean;
  error?: string | null;
  onVerify: (code: string) => Promise<void>;
  onBack: () => void;
}

/** Inline email verification code step shown when Wix returns EMAIL_VERIFICATION_REQUIRED. */
export function VerificationCodePanel({
  email,
  title = "VERIFY YOUR EMAIL",
  busy = false,
  error,
  onVerify,
  onBack,
}: VerificationCodePanelProps) {
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setFieldError("Verification code is required.");
      return;
    }
    setFieldError(undefined);
    await onVerify(trimmed);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="kix-display-headline auth-card-title">{title}</h2>
      <p className="m-0 mb-4 text-[13px] leading-5 text-[#6B7280]">
        We sent a verification code to <span className="font-medium text-[#111111]">{email}</span>.
        Enter it below to finish signing in.
      </p>

      {error && <AlertBanner variant="error" message={error} className="mb-4" />}

      <div className="flex flex-col gap-4">
        <Input
          variant="text"
          name="verificationCode"
          label="Verification code"
          placeholder="Enter verification code"
          autoComplete="one-time-code"
          disabled={busy}
          value={code}
          error={fieldError}
          onChange={(val) => {
            setCode(val);
            if (fieldError && val.trim()) setFieldError(undefined);
          }}
        />

        <Button type="submit" variant="primary" centered display loading={busy} disabled={busy}>
          {busy ? "VERIFYING..." : "VERIFY EMAIL"}
        </Button>

        <button
          type="button"
          disabled={busy}
          onClick={onBack}
          className="bg-transparent border-0 p-0 text-center text-[12px] text-[#6B7280] kix-link-underline hover:text-[#111111]"
        >
          Back and try a different email
        </button>
      </div>
    </form>
  );
}
