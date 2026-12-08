// Current-member read and profile update transport.
import { membersApi } from "./client";
import { imgSrc } from "../media";
import { MEMBER_FIELDSETS, memberId, toCurrentMember, type Raw } from "./members-core";
import type { CurrentMember } from "./types";

/**
 * Fetch the current member, or null for an anonymous visitor (or when Members Area isn't installed).
 * Never throws so client gates degrade cleanly.
 */
export async function fetchCurrentMember(): Promise<CurrentMember | null> {
  try {
    const res = await membersApi.getCurrentMember({ fieldsets: [...MEMBER_FIELDSETS] as any });
    const raw = res.member as Raw | undefined;
    return raw && memberId(raw) ? toCurrentMember(raw, imgSrc) : null;
  } catch {
    return null;
  }
}

/** Update the authenticated member's first and last name via our session-verified API route. */
export async function updateMemberProfile(profile: {
  firstName: string;
  lastName: string;
}): Promise<CurrentMember> {
  const res = await fetch("/api/members/profile", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(profile),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as
    | { member?: CurrentMember; error?: string }
    | null;
  if (!res.ok || !json?.member) {
    throw new Error(json?.error ?? "Could not update your profile.");
  }
  return json.member;
}
