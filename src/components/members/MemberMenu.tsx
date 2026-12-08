import React, { useEffect, useRef, useState } from "react";
import { useMember } from "../../hooks/members/useMember";
import { Icon } from "../ui/react/Icon";
import type { CurrentMember } from "../../wix/members/types";

export interface MemberMenuProps {
  initialMember?: CurrentMember | null;
}

/** Session-aware header account control: skeleton -> Sign In link -> Member dropdown. */
export function MemberMenu({ initialMember }: MemberMenuProps) {
  const { member, loggedIn, loading, logout } = useMember({ initialMember });
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (loading) {
    return (
      <span
        className="inline-block h-7 w-16 animate-pulse rounded-full bg-[#EDE3DB]"
        aria-hidden="true"
      />
    );
  }

  if (!loggedIn) {
    return (
      <a
        href="/sign-in"
        aria-label="Sign in"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#111111] no-underline hover:opacity-75"
      >
        <Icon name="user" size={20} strokeWidth={1.6} />
        <span className="hidden sm:inline">Sign In</span>
      </a>
    );
  }

  const label = member?.displayName || "Account";
  const initial = label.slice(0, 1).toUpperCase();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((prev) => !prev)}
        className="kix-member-trigger"
      >
        <span className="kix-member-avatar">
          {member?.photoUrl ? (
            <img src={member.photoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <span className="hidden sm:inline max-w-[116px] truncate">{label}</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={14} strokeWidth={1.8} />
      </button>

      {open && (
        <div role="menu" aria-label="Member account options" className="kix-member-dropdown">
          <div className="px-2.5 py-2 border-b border-[#EDE8E1] mb-1">
            <p className="m-0 text-[12px] font-semibold text-[#111111] truncate">{label}</p>
            {member?.loginEmail && (
              <p className="m-0 mt-0.5 text-[11px] text-[#6B7280] truncate">{member.loginEmail}</p>
            )}
          </div>
          <a
            href="/account"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="kix-member-menu-item"
          >
            My Account
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void logout("/");
            }}
            className="kix-member-menu-item text-[#E10600]"
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
