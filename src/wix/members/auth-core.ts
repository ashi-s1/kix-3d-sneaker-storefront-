// Authentication rules — transport-agnostic normalization for Wix login/signup/verify outcomes.

export type LoginState =
  | "SUCCESS"
  | "EMAIL_VERIFICATION_REQUIRED"
  | "OWNER_APPROVAL_REQUIRED"
  | "FAILURE";

export interface LoginResult {
  state: LoginState;
  stateToken?: string;
  errorCode?: string;
  error?: string;
  redirectUrl?: string;
  captchaMode?: "visible" | "invisible";
}

export type RawAuth = Record<string, any>;

export interface AuthOutcome extends LoginResult {
  sessionToken: string | null;
}

const REST_STATES: Record<string, LoginState> = {
  SUCCESS: "SUCCESS",
  REQUIRE_EMAIL_VERIFICATION: "EMAIL_VERIFICATION_REQUIRED",
  REQUIRE_OWNER_APPROVAL: "OWNER_APPROVAL_REQUIRED",
};

export function authOutcome(raw: RawAuth | null | undefined): AuthOutcome {
  const state: LoginState = raw?.loginState ?? REST_STATES[raw?.state ?? ""] ?? "FAILURE";
  const stateToken: string | undefined = raw?.stateToken ?? raw?.data?.stateToken;
  return {
    state,
    sessionToken: raw?.data?.sessionToken ?? raw?.sessionToken ?? null,
    ...(stateToken ? { stateToken } : {}),
    ...(raw?.errorCode ? { errorCode: raw.errorCode } : {}),
    ...(raw?.error ? { error: raw.error } : {}),
  };
}

export function toLoginResult({ sessionToken: _consumed, ...result }: AuthOutcome): LoginResult {
  return result;
}

export function failure(
  error: string,
  errorCode?: string,
  captchaMode?: "visible" | "invisible",
): LoginResult {
  return {
    state: "FAILURE",
    error,
    ...(errorCode ? { errorCode } : {}),
    ...(captchaMode ? { captchaMode } : {}),
  };
}

export const NO_SESSION_ERROR = "Wix did not return a member session.";

const AUTH_ROUTE_ERRORS: Record<string, string> = {
  ALREADY_LOGGED_IN: "You are already signed in.",
  AUTH_SERVICE_ERROR: "Wix could not process the sign-in right now. Try again.",
  VERIFICATION_FAILED: "That code did not match. Check the email and try again.",
  VERIFICATION_STATE_EXPIRED: "The verification code expired. Sign in again to get a new one.",
  INVALID_REQUEST: "The form sent something Wix did not accept.",
  FORBIDDEN: "This request was refused.",
};

const FAILURE_TEXT: Record<string, string> = {
  invalidCredentials: "Wrong email or password.",
  invalidEmail: "That email is not valid here.",
  invalidPassword: "Wrong password.",
  emailAlreadyExists: "An account with this email already exists. Sign in instead.",
  resetPassword: "You need to reset your password before signing in.",
  missingCaptchaToken: "Please complete the reCAPTCHA verification to continue.",
  invalidCaptchaToken: "The reCAPTCHA check failed or expired. Please try again.",
  unknown: "Please check your details and try again.",
};

/** Normalize managed-Astro /api/auth/* JSON answers into a LoginResult. */
export function fromAuthRoute(status: number, body: RawAuth | null): LoginResult {
  const loginState: string | undefined = body?.loginState;
  switch (loginState) {
    case "SUCCESS":
      return body?.redirectUrl
        ? { state: "SUCCESS", redirectUrl: body.redirectUrl }
        : failure(NO_SESSION_ERROR);
    case "EMAIL_VERIFICATION_REQUIRED":
    case "OWNER_APPROVAL_REQUIRED":
      return { state: loginState };
    case "SILENT_CAPTCHA_REQUIRED":
      return failure(
        "Verification check required. Please submit again.",
        "silentCaptchaRequired",
        "invisible",
      );
    case "USER_CAPTCHA_REQUIRED":
      return failure(
        "Please complete the reCAPTCHA verification to continue.",
        "userCaptchaRequired",
        "visible",
      );
    case "FAILURE": {
      const code = body?.errorCode ?? "unknown";
      const captchaMode =
        code === "missingCaptchaToken" || code === "invalidCaptchaToken" ? "visible" : undefined;
      return failure(body?.error ?? FAILURE_TEXT[code] ?? "Could not sign in.", code, captchaMode);
    }
    default: {
      if (status === 404 || status === 405) {
        return failure(
          "This site's @wix/astro has no /api/auth credential routes; update it to 2.75 or later.",
          "authRoutesMissing",
        );
      }
      const code: string | undefined = body?.error;
      return failure(AUTH_ROUTE_ERRORS[code ?? ""] ?? `Sign-in request failed (${status}).`, code);
    }
  }
}
