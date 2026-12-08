import React, { type ReactNode } from "react";
import { useMember } from "../../hooks/members/useMember";
import { Button } from "../ui/react/Button";
import type { CurrentMember } from "../../wix/members/types";

export interface RequireAuthProps {
  children: ReactNode;
  fallback?: ReactNode;
  initialMember?: CurrentMember | null;
}

/** Client-side member gate: waits for session check before showing visitor sign-in prompt or children. */
export function RequireAuth({ children, fallback, initialMember }: RequireAuthProps) {
  const { loggedIn, loading } = useMember({ initialMember });

  if (loading) {
    return (
      <div className="account-card flex flex-col gap-4" aria-busy="true" aria-label="Loading account">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-[#EDE3DB] animate-pulse" />
          <div className="flex flex-col gap-2">
            <div className="h-5 w-40 rounded bg-[#EDE3DB] animate-pulse" />
            <div className="h-4 w-52 rounded bg-[#F3F4F6] animate-pulse" />
          </div>
        </div>
        <div className="h-24 w-full rounded-lg bg-[#F3F4F6] animate-pulse" />
      </div>
    );
  }

  if (!loggedIn) {
    if (fallback) return <>{fallback}</>;
    const currentPath =
      typeof window !== "undefined" ? window.location.pathname + window.location.search : "/account";
    const encoded = encodeURIComponent(currentPath);

    return (
      <div className="account-card mx-auto max-w-[460px] text-center">
        <h2 className="m-0 kix-display-headline text-[34px]">MEMBER ACCESS</h2>
        <p className="m-0 mt-2 text-[14px] leading-6 text-[#6B7280]">
          Sign in to view your Kix profile and manage your account details.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Button href={`/sign-in?returnTo=${encoded}`} variant="primary" centered display>
            SIGN IN
          </Button>
          <Button href={`/sign-up?returnTo=${encoded}`} variant="secondary" centered>
            Create Account
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
