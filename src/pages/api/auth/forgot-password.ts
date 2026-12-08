import type { APIRoute } from "astro";
import { recovery } from "@wix/identity";
import { auth } from "@wix/essentials";
import wixConfig from "../../../../wix.config.json";

export const prerender = false;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeReturnPath(value: unknown): string {
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  return "/sign-in";
}

export const POST: APIRoute = async ({ request, url }) => {
  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    returnPath?: unknown;
  } | null;

  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!EMAIL_PATTERN.test(email)) {
    return Response.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
  }

  const returnPath = safeReturnPath(body?.returnPath);
  const redirectUrl = new URL(returnPath, url.origin).toString();
  const clientId = import.meta.env.WIX_CLIENT_ID || wixConfig.appId;

  try {
    const sendElevated = auth.elevate(recovery.sendRecoveryEmail);
    await sendElevated(email, {
      redirect: {
        url: redirectUrl,
        clientId,
      },
    });
  } catch (err) {
    // Do not leak whether an email address exists; only surface unexpected service issues cleanly.
    console.warn("sendRecoveryEmail failed:", err instanceof Error ? err.message : String(err));
  }

  return Response.json({ ok: true }, { status: 200 });
};
