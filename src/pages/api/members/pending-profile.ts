import type { APIRoute } from "astro";

export const prerender = false;

export const PENDING_PROFILE_COOKIE = "kix_pending_profile";

function cleanField(value: unknown, max = 80): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Stores pending signup first/last name in a same-origin HttpOnly cookie across Wix OAuth redirects. */
export const POST: APIRoute = async ({ cookies, request, url }) => {
  const body = (await request.json().catch(() => null)) as {
    firstName?: unknown;
    lastName?: unknown;
    email?: unknown;
  } | null;

  const firstName = cleanField(body?.firstName);
  const lastName = cleanField(body?.lastName);
  const email = cleanField(body?.email, 254).toLowerCase();

  if (!firstName || !lastName) {
    return Response.json({ ok: false }, { status: 400 });
  }

  cookies.set(
    PENDING_PROFILE_COOKIE,
    JSON.stringify({ firstName, lastName, email }),
    {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
      maxAge: 1800,
    },
  );

  return Response.json({ ok: true }, { status: 200 });
};

export const DELETE: APIRoute = async ({ cookies }) => {
  cookies.delete(PENDING_PROFILE_COOKIE, { path: "/" });
  return Response.json({ ok: true }, { status: 200 });
};
