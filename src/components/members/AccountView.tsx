import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useMember } from "../../hooks/members/useMember";
import { useUndoDelete } from "../../hooks/storefront/useUndoDelete";
import { track } from "../../scripts/analytics";
import {
  deleteSavedDesign,
  listSavedDesigns,
  type SavedDesign,
} from "../../wix/storefront/saved-designs";
import { Input } from "../ui/react/Input";
import { Badge } from "../ui/react/Badge";
import { Button } from "../ui/react/Button";
import { IconButton } from "../ui/react/IconButton";
import { AlertBanner } from "../ui/react/AlertBanner";
import { ProportionalSwatch } from "../ui/react/ProportionalSwatch";
import { validateRequired } from "../auth/validation";
import { OrdersList } from "./OrdersList";

import type { CurrentMember } from "../../wix/members/types";

function formatSavedDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export interface AccountViewProps {
  initialMember?: CurrentMember | null;
}

/** Authenticated member account card: profile overview, editable first/last name, and sign out. */
export function AccountView({ initialMember }: AccountViewProps) {
  const { member, loggedIn, loading, error: storeError, updateProfile, logout } = useMember({
    initialMember,
  });

  const [firstName, setFirstName] = useState(member?.firstName ?? "");
  const [lastName, setLastName] = useState(member?.lastName ?? "");
  const [fieldErrors, setFieldErrors] = useState<{ firstName?: string; lastName?: string }>({});
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [status, setStatus] = useState<{ variant: "success" | "error"; message: string } | null>(
    null,
  );
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [designsLoading, setDesignsLoading] = useState(false);
  const [designsError, setDesignsError] = useState<string | null>(null);
  const [designsReloadTick, setDesignsReloadTick] = useState(0);

  useEffect(() => {
    setFirstName(member?.firstName ?? "");
    setLastName(member?.lastName ?? "");
  }, [member?.firstName, member?.lastName]);

  useEffect(() => {
    if (!loggedIn || !member?.id) {
      setDesigns([]);
      setDesignsError(null);
      setDesignsLoading(false);
      return;
    }
    let cancelled = false;
    setDesignsLoading(true);
    setDesignsError(null);
    listSavedDesigns(member.id)
      .then((items) => {
        if (!cancelled) setDesigns(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setDesignsError(err instanceof Error ? err.message : "Could not load saved designs.");
        }
      })
      .finally(() => {
        if (!cancelled) setDesignsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loggedIn, member?.id, designsReloadTick]);

  if (loading) {
    return (
      <div className="account-card h-44 animate-pulse bg-[#F3F4F6]" aria-busy="true" />
    );
  }

  if (!loggedIn) {
    return null;
  }

  const displayName = member?.displayName || "Kix Member";
  const initial = displayName.slice(0, 1).toUpperCase();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const nextErrors = {
      firstName: validateRequired(firstName, "First name"),
      lastName: validateRequired(lastName, "Last name"),
    };
    setFieldErrors(nextErrors);
    if (nextErrors.firstName || nextErrors.lastName) return;

    setSaving(true);
    try {
      await updateProfile({ firstName: firstName.trim(), lastName: lastName.trim() });
      setStatus({ variant: "success", message: "Your profile name has been updated." });
    } catch (err) {
      setStatus({
        variant: "error",
        message: err instanceof Error ? err.message : "Could not save your profile.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    setSigningOut(true);
    void logout("/");
  };

  const commitDeleteDesign = useCallback(async (design: SavedDesign) => {
    setDesignsError(null);
    await deleteSavedDesign(design.id);
    setDesigns((prev) => prev.filter((item) => item.id !== design.id));
    track("product_3d_design_deleted", {
      product_id: design.productId,
      product_slug: design.productSlug,
      design_id: design.id,
      surface: "account",
    });
  }, []);

  const { pendingItem, undoError, queueDelete, undoDelete } = useUndoDelete(commitDeleteDesign);

  const visibleDesigns = useMemo(
    () => (pendingItem ? designs.filter((d) => d.id !== pendingItem.id) : designs),
    [designs, pendingItem],
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="account-card">
        <div className="account-profile-head">
          <div className="flex items-center gap-4 min-w-0">
            {member?.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={displayName}
                className="h-16 w-16 rounded-full object-cover border border-[#EDE8E1] shrink-0"
              />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[22px] font-bold text-white">
                {initial}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="m-0 kix-display-headline text-[30px] leading-8 truncate">
                {displayName}
              </h2>
              {member?.loginEmail && (
                <p className="m-0 mt-1 text-[13px] text-[#6B7280] truncate">{member.loginEmail}</p>
              )}
              {member?.memberSince && (
                <p className="m-0 mt-1 text-[11px] uppercase tracking-[0.04em] text-[#9CA3AF]">
                  Member since {member.memberSince}
                </p>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            loading={signingOut}
            disabled={saving || signingOut}
            onClick={handleSignOut}
          >
            {signingOut ? "Signing out..." : "Sign Out"}
          </Button>
        </div>

        {!member && (
          <AlertBanner
            variant="info"
            message="You are signed in, but your profile details are temporarily unavailable."
            className="mt-5"
          />
        )}
      </section>

      <section className="account-card">
        <h3 className="m-0 text-[16px] font-bold text-[#111111]">Profile Details</h3>
        <p className="m-0 mt-1 mb-5 text-[13px] text-[#6B7280]">
          Keep your name up to date for orders and saved builds.
        </p>

        {(status || storeError) && (
          <AlertBanner
            variant={status?.variant ?? "error"}
            message={status?.message ?? storeError ?? ""}
            className="mb-4"
          />
        )}

        <form onSubmit={handleSave} noValidate className="flex flex-col gap-4">
          <div className="auth-name-grid">
            <Input
              variant="text"
              name="firstName"
              label="First name"
              placeholder="First name"
              autoComplete="given-name"
              disabled={saving || signingOut}
              value={firstName}
              error={fieldErrors.firstName}
              onChange={(val) => {
                setFirstName(val);
                if (fieldErrors.firstName) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    firstName: validateRequired(val, "First name"),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  firstName: validateRequired(firstName, "First name"),
                }))
              }
            />

            <Input
              variant="text"
              name="lastName"
              label="Last name"
              placeholder="Last name"
              autoComplete="family-name"
              disabled={saving || signingOut}
              value={lastName}
              error={fieldErrors.lastName}
              onChange={(val) => {
                setLastName(val);
                if (fieldErrors.lastName) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    lastName: validateRequired(val, "Last name"),
                  }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({
                  ...prev,
                  lastName: validateRequired(lastName, "Last name"),
                }))
              }
            />
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              variant="primary"
              display
              loading={saving}
              disabled={saving || signingOut}
            >
              {saving ? "SAVING..." : "SAVE CHANGES"}
            </Button>
          </div>
        </form>
      </section>

      <section className="account-card" aria-labelledby="saved-designs-heading">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div>
            <h3 id="saved-designs-heading" className="m-0 text-[16px] font-bold text-[#111111]">
              Saved 3D Designs
            </h3>
            <p className="m-0 mt-1 text-[13px] text-[#6B7280]">
              Reopen your custom sneaker colorways in 3D anytime.
            </p>
          </div>
          {visibleDesigns.length > 0 && (
            <Badge variant="surface">{visibleDesigns.length} saved</Badge>
          )}
        </div>

        {(designsError || undoError) && (
          <div className="mb-4 flex flex-col gap-2">
            <AlertBanner variant="error" message={undoError ?? designsError ?? ""} />
            {designsError && (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => setDesignsReloadTick((t) => t + 1)}
                  className="w-auto h-8 px-3 text-[12px]"
                >
                  Retry
                </Button>
              </div>
            )}
          </div>
        )}

        {pendingItem && (
          <div
            role="status"
            aria-live="polite"
            className="kix-alert kix-alert--info items-center justify-between mb-4"
          >
            <span>Removed &ldquo;{pendingItem.name}&rdquo;.</span>
            <button
              type="button"
              onClick={undoDelete}
              className="font-bold text-[#111111] underline bg-transparent border-0 p-0 text-[12px]"
            >
              Undo
            </button>
          </div>
        )}

        {designsLoading ? (
          <div className="account-designs-grid" aria-busy="true">
            <div className="h-28 rounded-[12px] bg-[#EDE3DB] animate-pulse" />
            <div className="h-28 rounded-[12px] bg-[#EDE3DB] animate-pulse" />
          </div>
        ) : visibleDesigns.length === 0 && !designsError ? (
          <div className="rounded-[12px] border border-[#EDE8E1] bg-[#FAF8F5] px-5 py-6 text-center">
            <p className="m-0 text-[13px] text-[#6B7280]">
              No saved 3D designs yet. Open any sneaker in 3D, customize its parts, and save your colorway here.
            </p>
            <div className="mt-4 flex justify-center">
              <Button variant="primary" href="/explore" className="w-auto px-5 h-9 text-[12px]">
                Explore Sneakers
              </Button>
            </div>
          </div>
        ) : (
          <div className="account-designs-grid">
            {visibleDesigns.map((design) => {
              const savedDate = formatSavedDate(design.createdDate);
              const openHref = `/products/${encodeURIComponent(design.productSlug)}?design=${encodeURIComponent(design.designCode || design.id)}`;
              return (
                <article key={design.id} className="account-design-card">
                  <div className="flex items-start gap-3 min-w-0">
                    <ProportionalSwatch
                      slices={design.swatches}
                      label={`${design.name} colors`}
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="m-0 text-[14px] font-bold text-[#111111] truncate">
                        {design.name}
                      </h4>
                      <p className="m-0 mt-0.5 text-[12px] font-medium text-[#6B7280] truncate">
                        {design.productName || design.productSlug}
                        {design.baseColorName ? ` · ${design.baseColorName}` : ""}
                      </p>
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        {design.designCode && (
                          <Badge variant="surface" size="sm">
                            {design.designCode}
                          </Badge>
                        )}
                        {savedDate && (
                          <span className="text-[11px] text-[#9CA3AF]">Saved {savedDate}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="primary"
                      href={openHref}
                      rightIcon="chevron-right"
                      className="flex-1 h-9 text-[12px]"
                    >
                      Open in 3D
                    </Button>
                    <IconButton
                      icon="trash"
                      variant="outline"
                      label={`Delete ${design.name}`}
                      onClick={() => queueDelete(design)}
                      className="w-9 h-9"
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {member?.id && <OrdersList memberId={member.id} />}
    </div>
  );
}
