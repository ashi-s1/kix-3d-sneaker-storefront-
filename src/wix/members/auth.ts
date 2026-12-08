// Member authentication — managed-Astro /api/auth/* transport plus recovery & reCAPTCHA helpers.
import { AMBIENT_AUTH, membersAuth } from "./client";
import {
  NO_SESSION_ERROR,
  authOutcome,
  failure,
  fromAuthRoute,
  toLoginResult,
  type LoginResult,
  type LoginState,
  type RawAuth,
} from "./auth-core";

export type { LoginResult, LoginState };

export interface CaptchaTokens {
  recaptchaToken?: string;
  invisibleRecaptchaToken?: string;
}

export interface LoginOptions {
  /** Same-site path to land on after a SUCCESS. Default "/". */
  returnTo?: string;
  captchaTokens?: CaptchaTokens;
}

/** Wix's official Google reCAPTCHA Enterprise site keys (from @wix/sdk OAuthStrategy). */
export const WIX_CAPTCHA_KEYS = {
  visible: "6Ld0J8IcAAAAANyrnxzrRlX1xrrdXsOmsepUYosy",
  invisible: "6LdoPaUfAAAAAJphvHoUoOob7mx0KDlXyXlgrx5v",
} as const;

/** Built-in /api/auth/signup accepts email and password only; names save via POST /api/members/profile after login. */
export const PROFILE_ON_SIGNUP = !AMBIENT_AUTH;

export function loggedInHint(): boolean | null {
  return membersAuth ? membersAuth.loggedIn() : null;
}

export function safeReturnTo(returnTo: string | undefined, fallback = "/"): string {
  return returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : fallback;
}

async function postAuthRoute(path: string, body: Record<string, unknown>): Promise<LoginResult> {
  const res = await fetch(path, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as RawAuth | null;
  return fromAuthRoute(res.status, json);
}

async function finish(raw: RawAuth): Promise<LoginResult> {
  const outcome = authOutcome(raw);
  if (outcome.state === "SUCCESS") {
    if (!outcome.sessionToken || !membersAuth) return failure(NO_SESSION_ERROR);
    const tokens = await membersAuth.getMemberTokensForDirectLogin(outcome.sessionToken);
    membersAuth.setTokens(tokens);
    return { state: "SUCCESS" };
  }
  return toLoginResult(outcome);
}

export async function loginMember(
  email: string,
  password: string,
  options: LoginOptions = {},
): Promise<LoginResult> {
  if (!membersAuth) {
    return postAuthRoute("/api/auth/login", {
      email,
      password,
      returnToUrl: safeReturnTo(options.returnTo),
      ...(options.captchaTokens?.recaptchaToken
        ? { recaptchaToken: options.captchaTokens.recaptchaToken }
        : {}),
      ...(options.captchaTokens?.invisibleRecaptchaToken
        ? { invisibleRecaptchaToken: options.captchaTokens.invisibleRecaptchaToken }
        : {}),
    });
  }
  return finish(
    (await membersAuth.login({
      email,
      password,
      ...(options.captchaTokens ? { captchaTokens: options.captchaTokens } : {}),
    })) as RawAuth,
  );
}

export async function registerMember(
  email: string,
  password: string,
  profile?: { firstName?: string; lastName?: string },
  options: LoginOptions = {},
): Promise<LoginResult> {
  if (!membersAuth) {
    return postAuthRoute("/api/auth/signup", {
      email,
      password,
      returnToUrl: safeReturnTo(options.returnTo),
      ...(options.captchaTokens?.recaptchaToken
        ? { recaptchaToken: options.captchaTokens.recaptchaToken }
        : {}),
      ...(options.captchaTokens?.invisibleRecaptchaToken
        ? { invisibleRecaptchaToken: options.captchaTokens.invisibleRecaptchaToken }
        : {}),
    });
  }
  return finish(
    (await membersAuth.register({
      email,
      password,
      ...(profile ? { profile } : {}),
      ...(options.captchaTokens ? { captchaTokens: options.captchaTokens } : {}),
    })) as RawAuth,
  );
}

/** Continue an EMAIL_VERIFICATION_REQUIRED flow with the code from the email. */
export async function verifyMemberEmail(verificationCode: string): Promise<LoginResult> {
  if (!membersAuth) return postAuthRoute("/api/auth/verify-email", { verificationCode });
  return finish((await membersAuth.processVerification({ verificationCode })) as RawAuth);
}

/** Build the Google OAuth sign-in URL through @wix/astro's /api/auth/login route. */
export function googleAuthUrl(returnTo = "/account"): string {
  return `/api/auth/login?idp=google&returnToUrl=${encodeURIComponent(safeReturnTo(returnTo, "/account"))}`;
}

/** Send a Wix password recovery email via our server endpoint. */
export async function requestPasswordReset(
  email: string,
  returnPath = "/sign-in",
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/auth/forgot-password", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ email, returnPath: safeReturnTo(returnPath, "/sign-in") }),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
  if (!res.ok) {
    return { ok: false, error: json?.error ?? "Could not send password reset email." };
  }
  return { ok: Boolean(json?.ok ?? true) };
}

/** Log out through Wix (clears the HttpOnly session cookie) and land on `returnTo`. */
export async function logoutMember(returnTo = "/"): Promise<void> {
  const target = safeReturnTo(returnTo);
  if (!membersAuth) {
    const form = document.createElement("form");
    form.method = "post";
    form.action = `/api/auth/logout?returnToUrl=${encodeURIComponent(target)}`;
    document.body.appendChild(form);
    form.submit();
    return;
  }
  const { logoutUrl } = await membersAuth.logout(new URL(target, window.location.origin).href);
  window.location.assign(logoutUrl);
}
