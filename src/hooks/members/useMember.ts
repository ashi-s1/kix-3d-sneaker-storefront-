// React binding for the shared member session store.
import { useRef, useSyncExternalStore } from "react";
import {
  getMemberState,
  hydrateMember,
  login,
  register,
  logout,
  refreshMember,
  subscribeMember,
  updateProfile,
  verifyEmail,
  type MemberState,
} from "../../wix/members/member-store";
import type { LoginOptions, LoginResult } from "../../wix/members/auth";
import type { CurrentMember } from "../../wix/members/types";

export interface UseMemberOptions {
  initialMember?: CurrentMember | null;
}

export interface UseMember extends MemberState {
  login: (email: string, password: string, options?: LoginOptions) => Promise<LoginResult>;
  register: (
    email: string,
    password: string,
    profile?: { firstName?: string; lastName?: string },
    options?: LoginOptions,
  ) => Promise<LoginResult>;
  verifyEmail: (code: string) => Promise<LoginResult>;
  updateProfile: (profile: { firstName: string; lastName: string }) => Promise<CurrentMember>;
  logout: (returnTo?: string) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useMember({ initialMember }: UseMemberOptions = {}): UseMember {
  if (typeof window !== "undefined" && initialMember !== undefined) {
    hydrateMember(initialMember);
  }
  const server = useRef<MemberState | null>(null);
  server.current ??=
    initialMember !== undefined
      ? {
          member: initialMember,
          loggedIn: initialMember !== null,
          loading: false,
          error: null,
        }
      : getMemberState();
  const state = useSyncExternalStore(
    subscribeMember,
    getMemberState,
    () => server.current as MemberState,
  );
  return {
    ...state,
    login,
    register,
    verifyEmail,
    updateProfile,
    logout,
    refresh: refreshMember,
  };
}
