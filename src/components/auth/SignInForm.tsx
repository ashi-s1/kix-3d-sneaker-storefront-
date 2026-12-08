import React, { useMemo, useRef, useState } from "react";
import { Input } from "../ui/react/Input";
import { Button } from "../ui/react/Button";
import { Checkbox } from "../ui/react/Checkbox";
import { AlertBanner } from "../ui/react/AlertBanner";
import { GoogleIcon } from "../ui/react/GoogleIcon";
import { validateEmail, validatePassword } from "./validation";
import { useMember } from "../../hooks/members/useMember";
import {
  WIX_CAPTCHA_KEYS,
  googleAuthUrl,
  requestPasswordReset,
  safeReturnTo,
} from "../../wix/members/auth";
import { capturePostHog } from "../../wix/members/member-store";
import { RecaptchaWidget, type RecaptchaWidgetHandle } from "./RecaptchaWidget";
import { VerificationCodePanel } from "./VerificationCodePanel";

type SignInErrors = {
  email?: string;
  password?: string;
  captcha?: string;
};

type AuthStep = "credentials" | "verify" | "pending" | "forgot";

/** Interactive Sign In form connected to Wix Members (/api/auth/login, Google OAuth, email verification, and password recovery). */
export function SignInForm() {
  const { member, loggedIn, loading: sessionLoading, error: storeError, login, verifyEmail, logout } =
    useMember();

  const [step, setStep] = useState<AuthStep>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<SignInErrors>({});
  const [submitting, setSubmitting] = useState<"credentials" | "verify" | "forgot" | "google" | null>(
    null,
  );
  const [banner, setBanner] = useState<{ variant: "error" | "info"; message: string } | null>(null);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaRef = useRef<RecaptchaWidgetHandle | null>(null);

  const returnTo = useMemo(() => {
    if (typeof window === "undefined") return "/account";
    const wanted = new URLSearchParams(window.location.search).get("returnTo") ?? undefined;
    return safeReturnTo(wanted, "/account");
  }, []);

  const isBusy = submitting !== null;
  const activeError = banner?.message ?? storeError;

  const validateAll = (): SignInErrors => ({
    email: validateEmail(email),
    password: validatePassword(password, 6),
    captcha: captchaRequired && !captchaToken ? "Please complete the reCAPTCHA check." : undefined,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const nextErrors = validateAll();
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password || nextErrors.captcha) return;

    setSubmitting("credentials");
    try {
      const result = await login(email.trim(), password, {
        returnTo,
        ...(captchaToken ? { captchaTokens: { recaptchaToken: captchaToken } } : {}),
      });
      if (result.state === "SUCCESS") return;
      if (result.state === "EMAIL_VERIFICATION_REQUIRED") {
        setStep("verify");
        return;
      }
      if (result.state === "OWNER_APPROVAL_REQUIRED") {
        setStep("pending");
        return;
      }
      if (result.captchaMode) {
        setCaptchaRequired(true);
        captchaRef.current?.reset();
      }
      if (result.errorCode === "resetPassword") {
        setBanner({
          variant: "error",
          message: "You need to reset your password before signing in. Use Forgot password below.",
        });
      }
    } catch {
      /* store error surfaces inline */
    } finally {
      setSubmitting(null);
    }
  };

  const handleVerify = async (code: string) => {
    setBanner(null);
    setSubmitting("verify");
    try {
      const result = await verifyEmail(code);
      if (result.state === "SUCCESS") return;
      if (result.state === "OWNER_APPROVAL_REQUIRED") {
        setStep("pending");
      }
    } catch {
      /* store error surfaces inline */
    } finally {
      setSubmitting(null);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const emailError = validateEmail(email);
    setErrors({ email: emailError });
    if (emailError) return;

    setSubmitting("forgot");
    try {
      const res = await requestPasswordReset(email.trim(), "/sign-in");
      if (res.ok) {
        capturePostHog("password_reset_requested");
        setBanner({
          variant: "info",
          message:
            "If an account exists for that email, a password reset link has been sent. Check your inbox.",
        });
      } else {
        setBanner({
          variant: "error",
          message: res.error ?? "Could not send password reset email.",
        });
      }
    } finally {
      setSubmitting(null);
    }
  };

  const handleGoogle = () => {
    setBanner(null);
    setSubmitting("google");
    capturePostHog("oauth_sign_in_started");
    window.location.assign(googleAuthUrl(returnTo));
  };

  if (sessionLoading) {
    return (
      <div className="flex flex-col gap-4 py-4" aria-busy="true" aria-label="Checking session">
        <div className="h-7 w-32 animate-pulse rounded bg-[#ECE6E0]" />
        <div className="h-10 w-full animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-10 w-full animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-11 w-full animate-pulse rounded bg-[#ECE6E0]" />
      </div>
    );
  }

  if (loggedIn) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="kix-display-headline auth-card-title">ALREADY SIGNED IN</h2>
        <p className="m-0 text-[13px] leading-5 text-[#6B7280]">
          You&apos;re signed in as{" "}
          <span className="font-medium text-[#111111]">
            {member?.displayName || member?.loginEmail || "a Kix member"}
          </span>
          .
        </p>
        <Button href="/account" variant="primary" centered display>
          GO TO MY ACCOUNT
        </Button>
        <Button
          type="button"
          variant="secondary"
          centered
          onClick={() => void logout("/sign-in")}
        >
          Sign out to switch accounts
        </Button>
      </div>
    );
  }

  if (step === "pending") {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="kix-display-headline auth-card-title">APPROVAL PENDING</h2>
        <AlertBanner
          variant="info"
          message="Your account is awaiting site owner approval. You'll be able to sign in once approved."
        />
        <Button type="button" variant="secondary" centered onClick={() => setStep("credentials")}>
          Back to sign in
        </Button>
      </div>
    );
  }

  if (step === "verify") {
    return (
      <VerificationCodePanel
        email={email}
        busy={submitting === "verify"}
        error={activeError}
        onVerify={handleVerify}
        onBack={() => {
          setBanner(null);
          setStep("credentials");
        }}
      />
    );
  }

  if (step === "forgot") {
    return (
      <form onSubmit={handleForgotSubmit} noValidate>
        <h2 className="kix-display-headline auth-card-title">RESET PASSWORD</h2>
        <p className="m-0 mb-4 text-[13px] leading-5 text-[#6B7280]">
          Enter your email address and we&apos;ll send you a link to set a new password.
        </p>

        {banner && (
          <AlertBanner variant={banner.variant} message={banner.message} className="mb-4" />
        )}

        <div className="flex flex-col gap-4">
          <Input
            variant="email"
            name="resetEmail"
            label="Email"
            placeholder="Enter your email"
            autoComplete="email"
            disabled={isBusy}
            value={email}
            error={errors.email}
            onChange={(val) => {
              setEmail(val);
              if (errors.email) setErrors((prev) => ({ ...prev, email: validateEmail(val) }));
            }}
            onBlur={() => setErrors((prev) => ({ ...prev, email: validateEmail(email) }))}
          />

          <Button
            type="submit"
            variant="primary"
            centered
            display
            loading={submitting === "forgot"}
            disabled={isBusy}
          >
            {submitting === "forgot" ? "SENDING..." : "SEND RESET LINK"}
          </Button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setBanner(null);
              setErrors({});
              setStep("credentials");
            }}
            className="bg-transparent border-0 p-0 text-center text-[12px] text-[#6B7280] kix-link-underline hover:text-[#111111]"
          >
            Back to sign in
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="kix-display-headline auth-card-title">SIGN IN</h2>

      {activeError && (
        <AlertBanner
          variant={banner?.variant ?? "error"}
          message={activeError}
          className="mb-4"
        />
      )}

      <div className="flex flex-col gap-4">
        <Input
          variant="email"
          name="email"
          label="Email"
          placeholder="Enter your email"
          autoComplete="email"
          disabled={isBusy}
          value={email}
          error={errors.email}
          onChange={(val) => {
            setEmail(val);
            if (errors.email) setErrors((prev) => ({ ...prev, email: validateEmail(val) }));
          }}
          onBlur={() => setErrors((prev) => ({ ...prev, email: validateEmail(email) }))}
        />

        <Input
          variant="password"
          name="password"
          label="Password"
          placeholder="Enter your password"
          autoComplete="current-password"
          disabled={isBusy}
          value={password}
          error={errors.password}
          onChange={(val) => {
            setPassword(val);
            if (errors.password) {
              setErrors((prev) => ({ ...prev, password: validatePassword(val, 6) }));
            }
          }}
          onBlur={() => setErrors((prev) => ({ ...prev, password: validatePassword(password, 6) }))}
        />

        <div className="flex items-center justify-between gap-3">
          <Checkbox checked={rememberMe} disabled={isBusy} onChange={setRememberMe}>
            <span className="text-[#111111]">Remember me</span>
          </Checkbox>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setBanner(null);
              setErrors({});
              setStep("forgot");
            }}
            className="bg-transparent border-0 p-0 text-[12px] text-[#6B7280] kix-link-underline hover:text-[#111111]"
          >
            Forgot password?
          </button>
        </div>

        {captchaRequired && (
          <RecaptchaWidget
            ref={captchaRef}
            siteKey={WIX_CAPTCHA_KEYS.visible}
            error={errors.captcha}
            onTokenChange={(token) => {
              setCaptchaToken(token);
              if (token && errors.captcha) {
                setErrors((prev) => ({ ...prev, captcha: undefined }));
              }
            }}
            onLoadError={(message) => setBanner({ variant: "error", message })}
          />
        )}

        <Button
          type="submit"
          variant="primary"
          centered
          display
          loading={submitting === "credentials"}
          disabled={isBusy}
          className="mt-1"
        >
          {submitting === "credentials" ? "SIGNING IN..." : "SIGN IN"}
        </Button>

        <div className="kix-divider-or">OR</div>

        <Button
          type="button"
          variant="secondary"
          centered
          loading={submitting === "google"}
          disabled={isBusy}
          leftElement={<GoogleIcon />}
          onClick={handleGoogle}
        >
          {submitting === "google" ? "Connecting..." : "Continue with Google"}
        </Button>
      </div>

      <p className="m-0 mt-5 text-center text-[12px] text-[#6B7280]">
        Don&apos;t have an account?{" "}
        <a href="/sign-up" className="font-medium text-[#111111] kix-link-underline">
          Create account
        </a>
      </p>
    </form>
  );
}
