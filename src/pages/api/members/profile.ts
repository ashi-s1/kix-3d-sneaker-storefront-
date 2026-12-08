import type { APIRoute } from "astro";
import { members } from "@wix/members";
import { auth } from "@wix/essentials";
import { imgSrc } from "../../../wix/media";
import {
  MEMBER_FIELDSETS,
  memberId,
  toCurrentMember,
  type Raw,
} from "../../../wix/members/members-core";
import { PENDING_PROFILE_COOKIE } from "./pending-profile";

export const prerender = false;

function cleanName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 80) : "";
}

export const POST: APIRoute = async ({ cookies, request }) => {
  let currentId = "";
  try {
    const current = await members.getCurrentMember({ fieldsets: [...MEMBER_FIELDSETS] as any });
    currentId = memberId(current.member as Raw | undefined);
  } catch {
    currentId = "";
  }

  if (!currentId) {
    return Response.json({ error: "Please sign in to update your profile." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    firstName?: unknown;
    lastName?: unknown;
  } | null;

  const firstName = cleanName(body?.firstName);
  const lastName = cleanName(body?.lastName);

  if (!firstName || !lastName) {
    return Response.json(
      { error: "First name and last name are both required." },
      { status: 400 },
    );
  }

  const nickname = `${firstName} ${lastName}`.trim();

  try {
    const updateElevated = auth.elevate(members.updateMember);
    const updated = (await updateElevated(currentId, {
      contact: {
        firstName,
        lastName,
      },
      profile: {
        nickname,
      },
    })) as Raw;

    cookies.delete(PENDING_PROFILE_COOKIE, { path: "/" });
    return Response.json({ member: toCurrentMember(updated, imgSrc) }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update member profile.";
    return Response.json({ error: message }, { status: 500 });
  }
};
