import React, { useEffect, useMemo, useState } from "react";
import { useUndoDelete } from "../../hooks/storefront/useUndoDelete";
import {
  buildPresetPartColors,
  CUSTOMIZER_PALETTE,
  groupModelParts,
  isLightHex,
  normalizeHex,
  type CustomizerPart,
} from "../../wix/storefront/customizer";
import type { ProductModelData } from "../../wix/storefront/product-models";
import type { SavedDesign } from "../../wix/storefront/saved-designs";
import { AlertBanner } from "../ui/react/AlertBanner";
import { Badge } from "../ui/react/Badge";
import { Button } from "../ui/react/Button";
import { Icon } from "../ui/react/Icon";
import { IconButton } from "../ui/react/IconButton";
import { Input } from "../ui/react/Input";
import { ProportionalSwatch } from "../ui/react/ProportionalSwatch";
import { Swatch } from "../ui/react/Swatch";

export type SaveDesignOutcome =
  | { status: "saved"; design: SavedDesign }
  | { status: "already_saved"; design: SavedDesign };

export interface CustomizerPanelProps {
  model: ProductModelData;
  productSlug: string;
  baseChoiceId: string | null;
  baseColorName: string;
  partColors: Record<string, string>;
  isModified: boolean;
  activeDesignCode: string | null;
  activeSavedDesignId: string | null;
  savedDesigns: SavedDesign[];
  savedLoading: boolean;
  savedError: string | null;
  loggedIn: boolean;
  memberLoading: boolean;
  onChangePartColor: (part: CustomizerPart, hex: string) => void;
  onReset: () => void;
  onSaveDesign: (name: string) => Promise<SaveDesignOutcome>;
  onOpenSavedDesign: (design: SavedDesign) => void;
  onDeleteSavedDesign: (design: SavedDesign) => Promise<void>;
  onStashDraftBeforeSignIn: () => void;
  onRetryLoadSaved: () => void;
  onClose: () => void;
}

/**
 * Design-system 3D Sneaker Customizer panel: part selector, 16-color keyed palette +
 * Original reset per part, deterministic code badge, and member-owned save/reopen/Undo delete.
 */
export function CustomizerPanel({
  model,
  productSlug,
  baseChoiceId,
  baseColorName,
  partColors,
  isModified,
  activeDesignCode,
  activeSavedDesignId,
  savedDesigns,
  savedLoading,
  savedError,
  loggedIn,
  memberLoading,
  onChangePartColor,
  onReset,
  onSaveDesign,
  onOpenSavedDesign,
  onDeleteSavedDesign,
  onStashDraftBeforeSignIn,
  onRetryLoadSaved,
  onClose,
}: CustomizerPanelProps) {
  const parts = useMemo(() => groupModelParts(model), [model]);
  const baselineColors = useMemo(
    () => buildPresetPartColors(model, baseChoiceId),
    [model, baseChoiceId],
  );
  const [selectedPartKey, setSelectedPartKey] = useState<string>(() => parts[0]?.key ?? "");
  const [designName, setDesignName] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    variant: "success" | "info" | "error";
    message: string;
  } | null>(null);

  const { pendingItem, undoError, queueDelete, undoDelete } = useUndoDelete(onDeleteSavedDesign);

  useEffect(() => {
    if (!parts.some((p) => p.key === selectedPartKey)) {
      setSelectedPartKey(parts[0]?.key ?? "");
    }
  }, [parts, selectedPartKey]);

  const activePart = parts.find((p) => p.key === selectedPartKey) ?? parts[0] ?? null;
  const activePartHex = activePart
    ? normalizeHex(partColors[activePart.nodes[0]] ?? "#F4F4F2")
    : "#F4F4F2";
  const activePartOriginalHex = activePart
    ? normalizeHex(baselineColors[activePart.nodes[0]] ?? "#F4F4F2")
    : "#F4F4F2";
  const activeColorName =
    activePartHex === activePartOriginalHex
      ? "Original"
      : CUSTOMIZER_PALETTE.find((p) => normalizeHex(p.hex) === activePartHex)?.name ?? activePartHex;

  const visibleSavedDesigns = useMemo(
    () => (pendingItem ? savedDesigns.filter((d) => d.id !== pendingItem.id) : savedDesigns),
    [savedDesigns, pendingItem],
  );

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);
    const trimmed = designName.trim();
    if (!trimmed) {
      setNameError("Give your design a short name.");
      return;
    }
    if (trimmed.length > 48) {
      setNameError("Keep the design name under 48 characters.");
      return;
    }
    setNameError(undefined);
    setSaving(true);
    try {
      const outcome = await onSaveDesign(trimmed);
      setDesignName("");
      if (outcome.status === "already_saved") {
        setSaveFeedback({
          variant: "info",
          message: `Already saved as "${outcome.design.name}" (${outcome.design.designCode}).`,
        });
      } else {
        setSaveFeedback({
          variant: "success",
          message: `Saved "${outcome.design.name}" (${outcome.design.designCode}) to your account.`,
        });
      }
    } catch (err) {
      setSaveFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : "Could not save your design right now.",
      });
    } finally {
      setSaving(false);
    }
  };

  const currentUrl =
    typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : `/products/${productSlug}`;
  const signInHref = `/sign-in?returnTo=${encodeURIComponent(currentUrl)}`;

  return (
    <section
      className="kix-customizer-card"
      aria-label="Customize 3D sneaker parts"
      data-testid="customizer-panel"
    >
      <div className="pdp-customizer-head">
        <div className="flex-1 min-w-[160px]">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="m-0 kix-display-headline text-[18px] leading-5">Customize</h2>
            {activeDesignCode && (
              <Badge variant="surface" size="sm">
                {activeDesignCode}
              </Badge>
            )}
          </div>
          <p className="m-0 mt-0.5 text-[11px] text-[#6B7280]">
            Starting from {baseColorName || "selected colorway"}. Pick a part, then its color.
          </p>
        </div>

        <IconButton
          icon="close"
          variant="circle"
          label="Close customizer"
          onClick={onClose}
          className="w-7 h-7 shrink-0"
        />
      </div>

      {/* Part selector chips */}
      {parts.length > 0 && (
        <div className="pdp-customizer-parts" role="tablist" aria-label="Shoe model parts">
          {parts.map((part) => {
            const partHex = normalizeHex(partColors[part.nodes[0]] ?? "#F4F4F2");
            const isSelected = activePart?.key === part.key;
            return (
              <button
                key={part.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedPartKey(part.key)}
                className={`kix-part-chip ${isSelected ? "kix-part-chip--active" : ""}`}
              >
                <span
                  className="kix-color-dot"
                  style={{ backgroundColor: partHex }}
                  aria-hidden="true"
                />
                <span>{part.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Original + 16-color keyed palette for active part */}
      {activePart && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span>
              <span className="font-semibold text-[#111111]">{activePart.label}: </span>
              <span className="text-[#6B7280]">{activeColorName}</span>
            </span>
            <button
              type="button"
              disabled={!isModified && !activeDesignCode}
              onClick={() => {
                setSaveFeedback(null);
                onReset();
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] hover:text-[#111111] disabled:opacity-40 disabled:cursor-not-allowed bg-transparent border-0 p-0"
            >
              <Icon name="refresh" size={12} strokeWidth={1.8} />
              <span>Reset</span>
            </button>
          </div>

          <div
            className="pdp-customizer-palette"
            role="group"
            aria-label={`Color palette for ${activePart.label}`}
          >
            <Swatch
              color={activePartOriginalHex}
              label={`${activePart.label}: Original`}
              bordered={isLightHex(activePartOriginalHex)}
              selected={activePartHex === activePartOriginalHex}
              onClick={() => onChangePartColor(activePart, activePartOriginalHex)}
            />
            {CUSTOMIZER_PALETTE.map((swatch) => {
              const normalized = normalizeHex(swatch.hex);
              const selected =
                normalized === activePartHex && activePartHex !== activePartOriginalHex;
              return (
                <Swatch
                  key={swatch.key}
                  color={normalized}
                  label={`${activePart.label}: ${swatch.name}`}
                  bordered={isLightHex(normalized)}
                  selected={selected}
                  onClick={() => onChangePartColor(activePart, normalized)}
                />
              );
            })}
          </div>
        </div>
      )}

      <div className="pdp-divider" aria-hidden="true" />

      {/* Save / Reopen section */}
      <div className="flex flex-col gap-2.5">
        {memberLoading ? (
          <div className="h-10 rounded-[10px] bg-[#EDE3DB] animate-pulse" aria-busy="true" />
        ) : !loggedIn ? (
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              leftIcon="user"
              href={signInHref}
              onClick={onStashDraftBeforeSignIn}
              className="h-9 text-[12px] justify-center"
            >
              Sign in to save
            </Button>
            <p className="m-0 text-[11px] text-[#6B7280] text-center">
              Saved designs live in your Kix account.
            </p>
          </div>
        ) : (
          <>
            <form onSubmit={handleSaveSubmit} noValidate className="pdp-customizer-save-row">
              <Input
                variant="text"
                name="designName"
                placeholder="Name this design (e.g. Crimson Court)"
                ariaLabel="Design name"
                disabled={saving}
                value={designName}
                error={nameError}
                className="flex-1"
                onChange={(val) => {
                  setDesignName(val);
                  if (nameError) setNameError(undefined);
                }}
              />
              <Button
                type="submit"
                variant="primary"
                leftIcon="bookmark"
                loading={saving}
                disabled={saving}
                className="w-auto shrink-0 px-4 h-[42px] text-[12px]"
              >
                {saving ? "Saving..." : "Save"}
              </Button>
            </form>

            {saveFeedback && (
              <AlertBanner variant={saveFeedback.variant} message={saveFeedback.message} />
            )}

            {undoError && <AlertBanner variant="error" message={undoError} />}

            {pendingItem && (
              <div
                role="status"
                aria-live="polite"
                className="kix-alert kix-alert--info items-center justify-between"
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

            {/* Saved designs for this sneaker */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#6B7280]">
                Saved Designs
              </span>

              {savedLoading ? (
                <div className="h-12 rounded-[10px] bg-[#EDE3DB] animate-pulse" aria-busy="true" />
              ) : savedError ? (
                <div className="flex flex-col gap-2">
                  <AlertBanner variant="error" message={savedError} />
                  <div>
                    <Button
                      variant="secondary"
                      onClick={onRetryLoadSaved}
                      className="w-auto h-8 px-3 text-[12px]"
                    >
                      Retry
                    </Button>
                  </div>
                </div>
              ) : visibleSavedDesigns.length === 0 ? (
                <p className="m-0 text-[11px] text-[#6B7280]">
                  No saved designs for this shoe yet.
                </p>
              ) : (
                <div className="pdp-saved-list">
                  {visibleSavedDesigns.map((design) => {
                    const isActive = activeSavedDesignId === design.id;
                    return (
                      <div
                        key={design.id}
                        className={`pdp-saved-item ${isActive ? "border-[#111111]" : ""}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ProportionalSwatch
                            slices={design.swatches}
                            label={`${design.name} colors`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[12px] font-semibold text-[#111111] truncate">
                                {design.name}
                              </span>
                              {design.designCode && (
                                <Badge variant="surface" size="sm">
                                  {design.designCode}
                                </Badge>
                              )}
                            </div>
                            {design.baseColorName && (
                              <span className="text-[11px] text-[#6B7280] block truncate">
                                {design.baseColorName}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant={isActive ? "chip-default" : "secondary"}
                            onClick={() => onOpenSavedDesign(design)}
                            className="w-auto h-8 px-2.5 text-[11px]"
                          >
                            {isActive ? "Loaded" : "Open"}
                          </Button>
                          <IconButton
                            icon="trash"
                            variant="outline"
                            label={`Delete ${design.name}`}
                            onClick={() => queueDelete(design)}
                            className="w-8 h-8"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
