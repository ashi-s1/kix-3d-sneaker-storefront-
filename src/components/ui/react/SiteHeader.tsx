import React, { useEffect, useState } from "react";
import { BrandMark } from "./BrandMark";
import { Icon } from "./Icon";
import { MemberMenu } from "../../members/MemberMenu";
import { useMember } from "../../../hooks/members/useMember";
import { useCart } from "../../../hooks/storefront/useCart";
import type { CurrentMember } from "../../../wix/members/types";

export interface NavItem {
  label: string;
  href: string;
  active?: boolean;
}

export interface SiteHeaderProps {
  navItems?: NavItem[];
  activePath?: string;
  initialMember?: CurrentMember | null;
}

const DEFAULT_NAV: NavItem[] = [
  { label: "MEN", href: "/explore?category=men" },
  { label: "WOMEN", href: "/explore?category=women" },
  { label: "KIDS", href: "/explore?category=kids" },
  { label: "CUSTOMIZE", href: "/explore?customizable=true" },
  { label: "MEMBERSHIP", href: "/account" },
];

/** Storefront header composed from design-system BrandMark, Icon, live cart count, and MemberMenu. */
export function SiteHeader({
  navItems = DEFAULT_NAV,
  activePath = "/",
  initialMember,
}: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { loggedIn, loading, logout } = useMember({ initialMember });
  const { itemCount, refresh: refreshCart } = useCart();

  useEffect(() => {
    void refreshCart().catch(() => {});
  }, [refreshCart]);

  return (
    <header className="kix-site-header sticky top-0 z-30">
      <div className="home-container">
        <div className="home-header-inner">
          <a href="/" className="no-underline" aria-label="Kix Home">
            <BrandMark />
          </a>

          <nav className="home-header-nav" aria-label="Main navigation">
            {navItems.map((item) => {
              const isActive = item.active || activePath === item.href;
              return (
                <a
                  key={item.label}
                  href={item.href}
                  className={`kix-nav-link ${isActive ? "kix-nav-link--active" : ""}`.trim()}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="home-header-actions">
            <a
              href="/cart"
              aria-label={itemCount > 0 ? `Shopping bag (${itemCount} items)` : "Shopping bag"}
              className="relative text-[#111111] inline-flex items-center"
            >
              <Icon name="bag" size={20} strokeWidth={1.6} />
              {itemCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#111111] text-white text-[10px] font-bold leading-4 text-center tabular-nums">
                  {itemCount}
                </span>
              )}
            </a>
            <MemberMenu initialMember={initialMember} />
            <button
              type="button"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="home-mobile-menu-btn items-center justify-center bg-transparent border-0 p-1 text-[#111111]"
            >
              <Icon name={menuOpen ? "close" : "menu"} size={22} strokeWidth={1.7} />
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-[#EDE8E1] bg-white md:hidden">
          <nav className="home-container py-4 flex flex-col gap-3" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="kix-nav-link py-1"
              >
                {item.label}
              </a>
            ))}
            {!loading && (
              <div className="pt-2 mt-1 border-t border-[#EDE8E1] flex flex-col gap-2">
                {loggedIn ? (
                  <>
                    <a
                      href="/account"
                      onClick={() => setMenuOpen(false)}
                      className="kix-nav-link py-1"
                    >
                      MY ACCOUNT
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void logout("/");
                      }}
                      className="kix-nav-link py-1 text-left bg-transparent border-0 p-0 text-[#E10600]"
                    >
                      SIGN OUT
                    </button>
                  </>
                ) : (
                  <>
                    <a
                      href="/sign-in"
                      onClick={() => setMenuOpen(false)}
                      className="kix-nav-link py-1"
                    >
                      SIGN IN
                    </a>
                    <a
                      href="/sign-up"
                      onClick={() => setMenuOpen(false)}
                      className="kix-nav-link py-1"
                    >
                      CREATE ACCOUNT
                    </a>
                  </>
                )}
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
