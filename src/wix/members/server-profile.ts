import type { AstroCookies } from "astro";
import { members } from "@wix/members";
import { auth } from "@wix/essentials";
import { imgSrc } from "../media";
import { MEMBER_FIELDSETS, memberId, toCurrentMember, type Raw } from "./members-core";
import type { CurrentMember } from "./types";
import { PENDING_PROFILE_COOKIE } from "../../pages/api/members/pending-profile";

interface PendingCookiePayload {
  firstName?: string;
  lastName?: string;
  email?: string;
}

function readPendingCookie(cookies: AstroCookies): PendingCookiePayload | null {
  try {
    const raw = cookies.get(PENDING_PROFILE_COOKIE)?.value;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCookiePayload;
    const firstName = String(parsed.firstName ?? "").trim();
    const lastName = String(parsed.lastName ?? "").trim();
    const email = String(parsed.email ?? "").trim().toLowerCase();
    if (!firstName && !lastName) return null;
    return { firstName, lastName, email };
  } catch {
    return null;
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Resolves the signed-in member during SSR and applies any pending signup first/last name
 * from the HttpOnly cookie before rendering /account.
 */
export async function resolveAndSyncServerMember(
  cookies: AstroCookies,
): Promise<CurrentMember | null> {
  let rawMember: Raw | undefined;
  try {
    const res = await members.getCurrentMember({ fieldsets: [...MEMBER_FIELDSETS] as any });
    rawMember = res.member as Raw | undefined;
  } catch {
    return null;
  }

  if (!rawMember || !memberId(rawMember)) return null;
  const current = toCurrentMember(rawMember, imgSrc);

  const pending = readPendingCookie(cookies);
  if (!pending) return current;

  const emailMatches =
    !pending.email ||
    !current.loginEmail ||
    current.loginEmail.toLowerCase() === pending.email;

  if (!emailMatches) {
    cookies.delete(PENDING_PROFILE_COOKIE, { path: "/" });
    return current;
  }

  const nextFirst = current.firstName || pending.firstName || "";
  const nextLast = current.lastName || pending.lastName || "";

  if ((nextFirst && nextFirst !== current.firstName) || (nextLast && nextLast !== current.lastName)) {
    const nickname = `${nextFirst} ${nextLast}`.trim();
    const updateElevated = auth.elevate(members.updateMember);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const updated = (await updateElevated(current.id, {
          contact: {
            firstName: nextFirst,
            lastName: nextLast,
          },
          profile: {
            nickname,
          },
        })) as Raw;
        cookies.delete(PENDING_PROFILE_COOKIE, { path: "/" });
        return toCurrentMember(updated, imgSrc);
      } catch {
        if (attempt === 0) await sleep(400);
      }
    }
    return current;
  }

  cookies.delete(PENDING_PROFILE_COOKIE, { path: "/" });
  return current;
}
