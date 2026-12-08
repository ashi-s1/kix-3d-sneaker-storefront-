import React, { useMemo, useRef, useState } from "react";
import { Input } from "../ui/react/Input";
import { Button } from "../ui/react/Button";
import { Checkbox } from "../ui/react/Checkbox";
import { AlertBanner } from "../ui/react/AlertBanner";
import { GoogleIcon } from "../ui/react/GoogleIcon";
import {
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validateRequired,
} from "./validation";
import { useMember } from "../../hooks/members/useMember";
import { WIX_CAPTCHA_KEYS, googleAuthUrl, safeReturnTo } from "../../wix/members/auth";
import { capturePostHog, persistPendingProfile } from "../../wix/members/member-store";
import { RecaptchaWidget, type RecaptchaWidgetHandle } from "./RecaptchaWidget";
import { VerificationCodePanel } from "./VerificationCodePanel";

type SignUpErrors = {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
  captcha?: string;
};

type SignUpStep = "form" | "verify" | "pending";

/** Interactive Create Account form connected to Wix Members with reCAPTCHA Enterprise and post-signup name sync. */
export function SignUpForm() {
  const {
    member,
    loggedIn,
    loading: sessionLoading,
    error: storeError,
    register,
    verifyEmail,
    logout,
  } = useMember();

  const [step, setStep] = useState<SignUpStep>("form");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [submitting, setSubmitting] = useState<"credentials" | "verify" | "google" | null>(null);
  const [banner, setBanner] = useState<{ variant: "error" | "info"; message: string } | null>(null);
  const captchaRef = useRef<RecaptchaWidgetHandle | null>(null);

  const returnTo = useMemo(() => {
    if (typeof window === "undefined") return "/account";
    const wanted = new URLSearchParams(window.location.search).get("returnTo") ?? undefined;
    return safeReturnTo(wanted, "/account");
  }, []);

  const isBusy = submitting !== null;
  const activeError = banner?.message ?? storeError;

  const validateAll = (): SignUpErrors => ({
    firstName: validateRequired(firstName, "First name"),
    lastName: validateRequired(lastName, "Last name"),
    email: validateEmail(email),
    password: validatePassword(password, 8),
    confirmPassword: validateConfirmPassword(password, confirmPassword),
    terms: agreed ? undefined : "You must agree to the Terms of Service and Privacy Policy.",
    captcha: captchaToken ? undefined : "Please complete the reCAPTCHA check.",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const nextErrors = validateAll();
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const cleanEmail = email.trim();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();

    setSubmitting("credentials");
    // Persist names in both an HttpOnly same-origin cookie and localStorage before Wix's OAuth redirect.
    await persistPendingProfile({
      firstName: cleanFirst,
      lastName: cleanLast,
      email: cleanEmail.toLowerCase(),
    });
    try {
      const result = await register(
        cleanEmail,
        password,
        { firstName: cleanFirst, lastName: cleanLast },
        {
          returnTo,
          captchaTokens: { recaptchaToken: captchaToken },
        },
      );
      if (result.state === "SUCCESS") return;
      if (result.state === "EMAIL_VERIFICATION_REQUIRED") {
        setStep("verify");
        return;
      }
      if (result.state === "OWNER_APPROVAL_REQUIRED") {
        setStep("pending");
        return;
      }
      captchaRef.current?.reset();
    } catch {
      captchaRef.current?.reset();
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

  const handleGoogle = () => {
    setBanner(null);
    setSubmitting("google");
    capturePostHog("oauth_sign_in_started");
    window.location.assign(googleAuthUrl(returnTo));
  };

  if (sessionLoading) {
    return (
      <div className="flex flex-col gap-3.5 py-4" aria-busy="true" aria-label="Checking session">
        <div className="h-7 w-40 animate-pulse rounded bg-[#ECE6E0]" />
        <div className="h-10 w-full animate-pulse rounded bg-[#F3F4F6]" />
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
          You&apos;re already signed in as{" "}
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
          onClick={() => void logout("/sign-up")}
        >
          Sign out to create a new account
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
          message="Your account has been created and is awaiting site owner approval before you can sign in."
        />
        <Button href="/sign-in" variant="secondary" centered>
          Go to sign in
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
          setStep("form");
          captchaRef.current?.reset();
        }}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="kix-display-headline auth-card-title">CREATE ACCOUNT</h2>

      {activeError && (
        <AlertBanner
          variant={banner?.variant ?? "error"}
          message={activeError}
          className="mb-4"
        />
      )}

      <div className="flex flex-col gap-3.5">
        <div className="auth-name-grid">
          <Input
            variant="text"
            name="firstName"
            ariaLabel="First name"
            placeholder="First name"
            autoComplete="given-name"
            disabled={isBusy}
            value={firstName}
            error={errors.firstName}
            onChange={(val) => {
              setFirstName(val);
              if (errors.firstName) {
                setErrors((prev) => ({
                  ...prev,
                  firstName: validateRequired(val, "First name"),
                }));
              }
            }}
            onBlur={() =>
              setErrors((prev) => ({
                ...prev,
                firstName: validateRequired(firstName, "First name"),
              }))
            }
          />

          <Input
            variant="text"
            name="lastName"
            ariaLabel="Last name"
            placeholder="Last name"
            autoComplete="family-name"
            disabled={isBusy}
            value={lastName}
            error={errors.lastName}
            onChange={(val) => {
              setLastName(val);
              if (errors.lastName) {
                setErrors((prev) => ({
                  ...prev,
                  lastName: validateRequired(val, "Last name"),
                }));
              }
            }}
            onBlur={() =>
              setErrors((prev) => ({
                ...prev,
                lastName: validateRequired(lastName, "Last name"),
              }))
            }
          />
        </div>

        <Input
          variant="email"
          name="email"
          ariaLabel="Email address"
          placeholder="Email address"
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
          ariaLabel="Password"
          placeholder="Password"
          autoComplete="new-password"
          disabled={isBusy}
          value={password}
          error={errors.password}
          onChange={(val) => {
            setPassword(val);
            if (errors.password || (confirmPassword && errors.confirmPassword)) {
              setErrors((prev) => ({
                ...prev,
                password: errors.password ? validatePassword(val, 8) : prev.password,
                confirmPassword: confirmPassword
                  ? validateConfirmPassword(val, confirmPassword)
                  : prev.confirmPassword,
              }));
            }
          }}
          onBlur={() =>
            setErrors((prev) => ({ ...prev, password: validatePassword(password, 8) }))
          }
        />

        <Input
          variant="password"
          name="confirmPassword"
          ariaLabel="Confirm password"
          placeholder="Confirm password"
          autoComplete="new-password"
          disabled={isBusy}
          value={confirmPassword}
          error={errors.confirmPassword}
          onChange={(val) => {
            setConfirmPassword(val);
            if (errors.confirmPassword) {
              setErrors((prev) => ({
                ...prev,
                confirmPassword: validateConfirmPassword(password, val),
              }));
            }
          }}
          onBlur={() =>
            setErrors((prev) => ({
              ...prev,
              confirmPassword: validateConfirmPassword(password, confirmPassword),
            }))
          }
        />

        <Checkbox
          name="terms"
          checked={agreed}
          disabled={isBusy}
          error={errors.terms}
          onChange={(next) => {
            setAgreed(next);
            if (errors.terms && next) {
              setErrors((prev) => ({ ...prev, terms: undefined }));
            }
          }}
        >
          <span>
            I agree to the{" "}
            <button
              type="button"
              onClick={() =>
                setBanner({
                  variant: "info",
                  message: "Terms of Service apply to all Kix store accounts and orders.",
                })
              }
              className="bg-transparent border-0 p-0 text-inherit kix-link-underline hover:text-[#111111]"
            >
              Terms of Service
            </button>{" "}
            and{" "}
            <button
              type="button"
              onClick={() =>
                setBanner({
                  variant: "info",
                  message: "Your profile details are stored securely with Wix Members.",
                })
              }
              className="bg-transparent border-0 p-0 text-inherit kix-link-underline hover:text-[#111111]"
            >
              Privacy Policy
            </button>
            .
          </span>
        </Checkbox>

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

        <Button
          type="submit"
          variant="primary"
          centered
          display
          loading={submitting === "credentials"}
          disabled={isBusy}
          className="mt-1"
        >
          {submitting === "credentials" ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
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
        Already have an account?{" "}
        <a href="/sign-in" className="font-medium text-[#111111] kix-link-underline">
          Sign in
        </a>
      </p>
    </form>
  );
}
