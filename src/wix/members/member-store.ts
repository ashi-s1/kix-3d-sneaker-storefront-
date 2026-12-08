// Member session state — module singleton shared across all Astro islands on a page.
import { fetchCurrentMember, updateMemberProfile } from "./members";
import {
  loggedInHint,
  loginMember,
  logoutMember,
  registerMember,
  verifyMemberEmail,
  type LoginOptions,
  type LoginResult,
} from "./auth";
import type { CurrentMember } from "./types";

const PENDING_PROFILE_KEY = "kix_pending_profile";
const PENDING_TTL_MS = 30 * 60 * 1000;

export interface PendingProfile {
  firstName: string;
  lastName: string;
  email: string;
  expiresAt?: number;
}

export interface MemberState {
  member: CurrentMember | null;
  loggedIn: boolean;
  loading: boolean;
  error: string | null;
}

const EMPTY: MemberState = {
  member: null,
  loggedIn: false,
  loading: true,
  error: null,
};

let state: MemberState = EMPTY;
const listeners = new Set<() => void>();
let started = false;
let refreshPromise: Promise<void> | null = null;

type PostHogClient = {
  capture: (event: string) => void;
  identify: (distinctId: string, properties?: Record<string, string>) => void;
  reset: () => void;
  logger?: {
    info: (message: string, attributes?: Record<string, string>) => void;
  };
};

function posthogClient(): PostHogClient | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { posthog?: PostHogClient }).posthog;
}

function identifyMember(member: CurrentMember): void {
  const name = [member.firstName, member.lastName].filter(Boolean).join(" ");
  posthogClient()?.identify(member.id, {
    ...(member.loginEmail ? { email: member.loginEmail } : {}),
    ...(name ? { name } : {}),
  });
}

function resetPostHog(): void {
  posthogClient()?.reset();
}

export function capturePostHog(event: string): void {
  posthogClient()?.capture(event);
}

function logMemberLifecycle(message: string): void {
  posthogClient()?.logger?.info(message, { source: "member_store" });
}

function setState(patch: Partial<MemberState>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function savePendingProfile(profile: PendingProfile): void {
  if (typeof window === "undefined") return;
  const payload: PendingProfile = {
    firstName: profile.firstName.trim(),
    lastName: profile.lastName.trim(),
    email: profile.email.trim().toLowerCase(),
    expiresAt: Date.now() + PENDING_TTL_MS,
  };
  try {
    window.localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore storage errors */
  }
}

export async function persistPendingProfile(profile: PendingProfile): Promise<void> {
  savePendingProfile(profile);
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/members/pending-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
      }),
      credentials: "same-origin",
    });
  } catch {
    /* localStorage fallback remains */
  }
}

function readPendingProfile(): PendingProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(PENDING_PROFILE_KEY) ??
      window.sessionStorage.getItem(PENDING_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingProfile>;
    if (parsed.expiresAt && parsed.expiresAt < Date.now()) {
      clearPendingProfile();
      return null;
    }
    if (!parsed.firstName && !parsed.lastName) return null;
    return {
      firstName: String(parsed.firstName ?? "").trim(),
      lastName: String(parsed.lastName ?? "").trim(),
      email: String(parsed.email ?? "").trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function clearPendingProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_PROFILE_KEY);
    window.sessionStorage.removeItem(PENDING_PROFILE_KEY);
  } catch {
    /* ignore */
  }
}

async function syncPendingProfile(member: CurrentMember | null): Promise<CurrentMember | null> {
  if (!member) return null;
  const pending = readPendingProfile();
  if (!pending) return member;

  const emailMatches =
    !pending.email ||
    !member.loginEmail ||
    member.loginEmail.toLowerCase() === pending.email;

  if (!emailMatches) {
    clearPendingProfile();
    return member;
  }

  const nextFirst = member.firstName || pending.firstName;
  const nextLast = member.lastName || pending.lastName;

  if ((nextFirst && nextFirst !== member.firstName) || (nextLast && nextLast !== member.lastName)) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const updated = await updateMemberProfile({ firstName: nextFirst, lastName: nextLast });
        clearPendingProfile();
        return updated;
      } catch {
        if (attempt === 0) await new Promise((r) => setTimeout(r, 500));
      }
    }
    return member;
  }

  clearPendingProfile();
  return member;
}

export function getMemberState(): MemberState {
  return state;
}

export function hydrateMember(member: CurrentMember | null): void {
  if (started) return;
  started = true;
  if (member && member.firstName && member.lastName) {
    clearPendingProfile();
  }
  state = { member, loggedIn: member !== null, loading: false, error: null };
  if (member) identifyMember(member);
}

export function subscribeMember(fn: (state: MemberState) => void): () => void {
  const listener = (): void => {
    try {
      fn(getMemberState());
    } catch (e) {
      console.error("member-store listener failed", e);
    }
  };
  listeners.add(listener);
  if (!started && typeof window !== "undefined") {
    started = true;
    void refreshMember();
  }
  return () => listeners.delete(listener);
}

export async function refreshMember(): Promise<void> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    setState({ loading: true, error: null });
    const hint = loggedInHint();
    if (hint === false) {
      if (state.member) resetPostHog();
      setState({ member: null, loggedIn: false, loading: false });
      return;
    }
    const rawMember = await fetchCurrentMember();
    const member = await syncPendingProfile(rawMember);
    if (state.member && (!member || state.member.id !== member.id)) resetPostHog();
    setState({ member, loggedIn: hint ?? member !== null, loading: false });
    if (member) identifyMember(member);
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

async function runLogin(action: () => Promise<LoginResult>): Promise<LoginResult> {
  setState({ error: null });
  try {
    const result = await action();
    if (result.state === "SUCCESS" && result.redirectUrl) {
      window.location.assign(result.redirectUrl);
      return result;
    }
    if (result.state === "SUCCESS") await refreshMember();
    if (result.state === "FAILURE") {
      setState({
        error: result.error ?? result.errorCode ?? "Could not sign in.",
      });
    }
    return result;
  } catch (e) {
    setState({ error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

export async function login(
  email: string,
  password: string,
  options?: LoginOptions,
): Promise<LoginResult> {
  const result = await runLogin(() => loginMember(email, password, options));
  if (result.state === "SUCCESS") {
    capturePostHog("member_signed_in");
    logMemberLifecycle("member sign-in completed");
  }
  return result;
}

export async function register(
  email: string,
  password: string,
  profile?: { firstName?: string; lastName?: string },
  options?: LoginOptions,
): Promise<LoginResult> {
  const result = await runLogin(() => registerMember(email, password, profile, options));
  if (result.state === "SUCCESS") {
    capturePostHog("member_registered");
    logMemberLifecycle("member registration completed");
  }
  return result;
}

export async function verifyEmail(code: string): Promise<LoginResult> {
  const result = await runLogin(() => verifyMemberEmail(code));
  if (result.state === "SUCCESS") capturePostHog("member_email_verified");
  return result;
}

export async function updateProfile(profile: {
  firstName: string;
  lastName: string;
}): Promise<CurrentMember> {
  setState({ error: null });
  try {
    const updated = await updateMemberProfile(profile);
    clearPendingProfile();
    setState({ member: updated, loggedIn: true });
    identifyMember(updated);
    capturePostHog("member_profile_updated");
    logMemberLifecycle("member profile update completed");
    return updated;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not update your profile.";
    setState({ error: message });
    throw e;
  }
}

export async function logout(returnTo?: string): Promise<void> {
  clearPendingProfile();
  capturePostHog("member_signed_out");
  logMemberLifecycle("member sign-out initiated");
  resetPostHog();
  setState({ member: null, loggedIn: false });
  try {
    await logoutMember(returnTo);
  } catch (e) {
    setState({ error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}
