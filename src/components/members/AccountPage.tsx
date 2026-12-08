import React from "react";
import { RequireAuth } from "./RequireAuth";
import { AccountView } from "./AccountView";
import type { CurrentMember } from "../../wix/members/types";

export interface AccountPageProps {
  initialMember?: CurrentMember | null;
}

/** Single React island composing the member gate and account profile surface. */
export function AccountPage({ initialMember }: AccountPageProps) {
  return (
    <RequireAuth initialMember={initialMember}>
      <AccountView initialMember={initialMember} />
    </RequireAuth>
  );
}
