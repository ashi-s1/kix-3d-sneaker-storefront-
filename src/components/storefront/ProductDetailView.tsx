import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMember } from "../../hooks/members/useMember";
import { useCart } from "../../hooks/storefront/useCart";
import { ONE_TIME_PLAN, useProductDetail } from "../../hooks/storefront/useProductDetail";
import {
  captureError,
  track,
  type Viewer3DFallbackReason,
  type Viewer3DTrigger,
} from "../../scripts/analytics";
import { imgAttrs } from "../../wix/media";
import {
  buildPresetPartColors,
  buildProportionalSlices,
  decodeDesignCode,
  encodeDesignCode,
  isCustomDesignModified,
  isDesignCodeString,
  isLightHex,
  normalizeHex,
  type CustomizerPart,
} from "../../wix/storefront/customizer";
import {
  createSavedDesign,
  deleteSavedDesign,
  getSavedDesignById,
  listSavedDesigns,
  type SavedDesign,
} from "../../wix/storefront/saved-designs";
import type { ProductDetail, ProductSummary } from "../../wix/storefront/types";
import type { ProductModelData } from "../../wix/storefront/product-models";
import { CustomizerPanel, type SaveDesignOutcome } from "./CustomizerPanel";
import type { Viewer3DErrorStage } from "./Sneaker3DCanvas";
import { ViewerErrorBoundary } from "./ViewerErrorBoundary";
import { AlertBanner } from "../ui/react/AlertBanner";
import { Badge } from "../ui/react/Badge";
import { Button } from "../ui/react/Button";
import { Icon, type IconName } from "../ui/react/Icon";
import { IconButton } from "../ui/react/IconButton";
import { ProductCard, type TileTone } from "../ui/react/ProductCard";
import { ProportionalSwatch } from "../ui/react/ProportionalSwatch";
import { QuantityStepper } from "../ui/react/QuantityStepper";
import { SizePill } from "../ui/react/SizePill";
import { Swatch } from "../ui/react/Swatch";

export interface CategoryTag {
  id: string;
  name: string;
  slug: string;
}

export interface ProductDetailViewProps {
  initial?: ProductDetail | null;
  slug?: string;
  categoryTags?: CategoryTag[];
  recommendations?: ProductSummary[];
  productModel?: ProductModelData | null;
  productModelError?: string | null;
}

const REC_TONES: TileTone[] = ["mint", "peach", "stone", "lavender"];
const FEATURE_ICONS: IconName[] = ["layers", "shield", "refresh", "check"];

const MODEL_LOAD_TIMEOUT_MS = 20_000;
const PENDING_DESIGN_STORAGE_KEY = "kix_pending_custom_design";
const PENDING_DESIGN_TTL_MS = 30 * 60 * 1000;

interface PendingCustomDesignDraft {
  productId: string;
  baseChoiceId: string | null;
  partColors: Record<string, string>;
  expiresAt: number;
}

const LazySneaker3DCanvas = !import.meta.env.SSR
  ? React.lazy(() => import("./Sneaker3DCanvas"))
  : null;

function isWebGLAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") ||
          canvas.getContext("webgl") ||
          canvas.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractParagraphs(html: string): string[] {
  const matches = html.match(/<(?:p|li)[^>]*>([\s\S]*?)<\/(?:p|li)>/gi);
  if (!matches) {
    const plain = stripTags(html);
    return plain ? [plain] : [];
  }
  return matches.map(stripTags).filter(Boolean);
}

function parseMoneyNumber(formatted: string | null | undefined): number | null {
  if (!formatted) return null;
  const num = Number(formatted.replace(/[^0-9.]/g, ""));
  return Number.isFinite(num) && num > 0 ? num : null;
}

function computeDiscountBadge(price: string, compareAt: string | null): string | null {
  const now = parseMoneyNumber(price);
  const was = parseMoneyNumber(compareAt);
  if (!now || !was || was <= now) return null;
  const pct = Math.round(((was - now) / was) * 100);
  return pct > 0 ? `${pct}% OFF` : null;
}

function displayRecPrice(p: ProductSummary): { price: string; originalPrice?: string } {
  if (p.fromPrice) return { price: `From ${p.price}` };
  if (p.maxPrice && p.maxPrice !== p.price) return { price: `${p.price} – ${p.maxPrice}` };
  return { price: p.price, originalPrice: p.compareAtPrice ?? undefined };
}

/**
 * Interactive Product Detail view built on useProductDetail() and useCart().
 * Supports color-synced gallery, lazy React Three Fiber 3D view with photo fallback,
 * size picking, Design code modifier, inline add-to-cart confirmation, live specs,
 * recommendations, and PostHog analytics & error tracking.
 */
export function ProductDetailView({
  initial,
  slug,
  categoryTags = [],
  recommendations = [],
  productModel = null,
  productModelError = null,
}: ProductDetailViewProps) {
  const d = useProductDetail({ initial, slug });
  const cart = useCart();
  const memberState = useMember();

  const [manualGalleryIdx, setManualGalleryIdx] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"photos" | "3d">("photos");
  const [modelLoaded, setModelLoaded] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customPartColors, setCustomPartColors] = useState<Record<string, string> | null>(null);
  const [customBaseChoiceId, setCustomBaseChoiceId] = useState<string | null>(null);
  const [partAreas, setPartAreas] = useState<Record<string, number> | null>(null);
  const [previewingCustom, setPreviewingCustom] = useState(false);
  const [activeSavedDesign, setActiveSavedDesign] = useState<{
    id: string;
    name: string;
    designCode: string;
  } | null>(null);
  const [savedDesigns, setSavedDesigns] = useState<SavedDesign[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedRefreshTick, setSavedRefreshTick] = useState(0);
  const [designNotice, setDesignNotice] = useState<{
    variant: "info" | "success" | "error";
    message: string;
    signInHref?: string;
  } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [notifyEmail, setNotifyEmail] = useState("");
  const [addedReceipt, setAddedReceipt] = useState<{
    quantity: number;
    colorName: string;
    sizeName: string;
    price: string;
  } | null>(null);

  const viewedRef = useRef<string | null>(null);
  const hasOpened3DRef = useRef(false);
  const interacted3DRef = useRef(false);
  const handledUrlDesignRef = useRef<string | null>(null);
  const restoredPendingDraftRef = useRef(false);
  const lastAutoCodeRef = useRef<string | null>(null);
  const urlReadyToSyncRef = useRef(false);

  // Reset manual gallery override whenever a picked color swaps d.imageUrl.
  useEffect(() => {
    setManualGalleryIdx(null);
  }, [d.imageUrl]);

  // Clear stale added-receipt notice on option/quantity changes? Keep until next add or dismiss.
  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen]);

  const product = d.product;

  const gallery = useMemo(() => {
    if (!product) return [];
    if (product.gallery.length > 0) return product.gallery;
    return product.imageUrl ? [product.imageUrl] : [];
  }, [product]);

  const activeSrc =
    manualGalleryIdx !== null
      ? (gallery[manualGalleryIdx] ?? gallery[0] ?? "")
      : (d.imageUrl ?? gallery[0] ?? "");

  const activeGalleryIdx = useMemo(() => {
    const idx = gallery.indexOf(activeSrc);
    return idx >= 0 ? idx : 0;
  }, [gallery, activeSrc]);

  // Track product_viewed once per loaded product id.
  useEffect(() => {
    if (!product || viewedRef.current === product.id) return;
    viewedRef.current = product.id;
    const colorGroup = product.options.find((o) => o.isColor);
    const sizeGroup = product.options.find((o) => !o.isColor);
    track("product_viewed", {
      product_id: product.id,
      product_slug: product.slug,
      product_name: product.name,
      price: product.price,
      category_slug: categoryTags[0]?.slug ?? product.breadcrumbs[0]?.slug ?? "sneakers",
      colorway_count: colorGroup?.choices.length ?? 0,
      size_count: sizeGroup?.choices.length ?? 0,
    });
  }, [product, categoryTags]);

  const colorGroup = d.optionGroups.find((g) => g.isColor);
  const choiceOrder = useMemo(
    () => colorGroup?.choices.map((c) => c.choiceId) ?? [],
    [colorGroup],
  );
  const selectedColorChoice = colorGroup?.choices.find((c) => c.selected) ?? null;
  const textModifiers = product?.modifiers.filter((m) => m.type === "text") ?? [];
  const active3DColorName =
    selectedColorChoice?.name ?? productModel?.madeFromColor ?? colorGroup?.choices[0]?.name ?? "";
  const active3DChoiceId =
    selectedColorChoice?.choiceId ??
    productModel?.presets.find((p) => p.color === active3DColorName)?.choiceId ??
    "";

  const handle3DFallback = useCallback(
    (err: Error, stage: Viewer3DErrorStage, notice?: string) => {
      captureError(err, {
        feature: "3d_viewer",
        stage,
        product_id: product?.id ?? "",
        product_slug: product?.slug ?? "",
      });
      track("product_3d_fallback", {
        product_id: product?.id ?? "",
        product_slug: product?.slug ?? "",
        reason: stage as Viewer3DFallbackReason,
      });
      setViewMode("photos");
      setModelLoaded(false);
      setFallbackNotice(
        notice ?? "3D preview couldn't load — showing product photos. You can try again anytime.",
      );
    },
    [product?.id, product?.slug],
  );

  // 20-second safety timeout while waiting for the 3D chunk or GLB model to load.
  useEffect(() => {
    if (viewMode !== "3d" || modelLoaded) return;
    const timer = window.setTimeout(() => {
      handle3DFallback(
        new Error("3D viewer load timed out after 20s"),
        "timeout",
        "3D preview took too long to load — showing product photos.",
      );
    }, MODEL_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [viewMode, modelLoaded, handle3DFallback]);

  const handle3DLoaded = useCallback(
    ({
      meshCount,
      loadMs,
      partAreas: nextAreas,
    }: {
      meshCount: number;
      loadMs: number;
      partAreas: Record<string, number>;
    }) => {
      setModelLoaded(true);
      if (Object.keys(nextAreas).length > 0) {
        setPartAreas(nextAreas);
      }
      if (!product) return;
      track("product_3d_loaded", {
        product_id: product.id,
        product_slug: product.slug,
        load_ms: loadMs,
        mesh_count: meshCount,
        color_name: active3DColorName,
      });
    },
    [product, active3DColorName],
  );

  const handle3DInteract = useCallback(() => {
    if (interacted3DRef.current || !product) return;
    interacted3DRef.current = true;
    track("product_3d_interacted", {
      product_id: product.id,
      product_slug: product.slug,
      color_name: active3DColorName,
      interaction: "orbit",
    });
  }, [product, active3DColorName]);

  const handle3DError = useCallback(
    (err: Error, stage: Viewer3DErrorStage) => {
      handle3DFallback(err, stage);
    },
    [handle3DFallback],
  );

  // Load member's saved designs for this sneaker whenever signed in.
  useEffect(() => {
    if (!product || !productModel || !memberState.loggedIn || !memberState.member?.id) {
      setSavedDesigns([]);
      setSavedError(null);
      setSavedLoading(false);
      return;
    }
    let cancelled = false;
    setSavedLoading(true);
    setSavedError(null);
    listSavedDesigns(memberState.member.id, product.id)
      .then((items) => {
        if (!cancelled) setSavedDesigns(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setSavedError(err instanceof Error ? err.message : "Could not load saved designs.");
        }
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id, productModel, memberState.loggedIn, memberState.member?.id, savedRefreshTick]);

  const applySavedDesign = useCallback(
    (design: SavedDesign, source: "product_page" | "url_param") => {
      if (!product || !productModel) return;
      if (colorGroup && design.baseChoiceId) {
        const exists = colorGroup.choices.some((c) => c.choiceId === design.baseChoiceId);
        if (exists && selectedColorChoice?.choiceId !== design.baseChoiceId) {
          d.selectOption(colorGroup.id, design.baseChoiceId);
        }
      }
      setCustomPartColors(design.partColors);
      setCustomBaseChoiceId(design.baseChoiceId || active3DChoiceId || null);
      setPreviewingCustom(true);
      setActiveSavedDesign({
        id: design.id,
        name: design.name,
        designCode: design.designCode,
      });
      if (textModifiers[0] && design.designCode) {
        d.setModifier(textModifiers[0].key, design.designCode);
      }
      if (isWebGLAvailable()) {
        hasOpened3DRef.current = true;
        setFallbackNotice(null);
        setViewMode("3d");
        setCustomizerOpen(true);
      } else {
        setWebglUnavailable(true);
        setFallbackNotice("3D preview isn't supported in this browser — showing product photos.");
      }
      track("product_3d_design_loaded", {
        product_id: product.id,
        product_slug: product.slug,
        design_id: design.id,
        source,
      });
    },
    [product, productModel, colorGroup, selectedColorChoice?.choiceId, active3DChoiceId, textModifiers, d],
  );

  // Restore ?design=<code> or ?design=<id> or stashed pre-sign-in draft.
  useEffect(() => {
    if (typeof window === "undefined" || !product || !productModel) return;

    const params = new URLSearchParams(window.location.search);
    const urlDesign = params.get("design")?.trim() || "";

    if (urlDesign && handledUrlDesignRef.current !== urlDesign) {
      const decoded = decodeDesignCode(productModel, urlDesign, choiceOrder);
      if (decoded) {
        handledUrlDesignRef.current = urlDesign;
        urlReadyToSyncRef.current = true;
        if (colorGroup) {
          d.selectOption(colorGroup.id, decoded.baseChoiceId);
        }
        setCustomPartColors(decoded.partColors);
        setCustomBaseChoiceId(decoded.baseChoiceId);
        setPreviewingCustom(true);
        setActiveSavedDesign(null);
        if (isWebGLAvailable()) {
          hasOpened3DRef.current = true;
          setFallbackNotice(null);
          setViewMode("3d");
          setCustomizerOpen(true);
        } else {
          setWebglUnavailable(true);
          setFallbackNotice("3D preview isn't supported in this browser — showing product photos.");
        }
        track("product_3d_design_loaded", {
          product_id: product.id,
          product_slug: product.slug,
          design_id: decoded.code,
          source: "url_param",
        });
        return;
      }

      if (isDesignCodeString(urlDesign)) {
        handledUrlDesignRef.current = urlDesign;
        urlReadyToSyncRef.current = true;
        setDesignNotice({
          variant: "error",
          message: "This design couldn't be opened.",
        });
        return;
      }

      if (memberState.loading) return;

      if (!memberState.loggedIn) {
        handledUrlDesignRef.current = urlDesign;
        urlReadyToSyncRef.current = true;
        const returnUrl = `/products/${encodeURIComponent(product.slug)}?design=${encodeURIComponent(urlDesign)}`;
        setDesignNotice({
          variant: "info",
          message: "Sign in to open your saved 3D design.",
          signInHref: `/sign-in?returnTo=${encodeURIComponent(returnUrl)}`,
        });
        return;
      }

      let cancelled = false;
      handledUrlDesignRef.current = urlDesign;
      getSavedDesignById(urlDesign)
        .then((found) => {
          if (cancelled) return;
          urlReadyToSyncRef.current = true;
          if (!found || found.productId !== product.id) {
            setDesignNotice({
              variant: "error",
              message: "This design couldn't be opened.",
            });
            return;
          }
          applySavedDesign(found, "url_param");
          setDesignNotice({
            variant: "success",
            message: `Opened saved design "${found.name}" (${found.designCode}).`,
          });
        })
        .catch(() => {
          if (!cancelled) {
            urlReadyToSyncRef.current = true;
            setDesignNotice({
              variant: "error",
              message: "This design couldn't be opened.",
            });
          }
        });
      return () => {
        cancelled = true;
      };
    }

    urlReadyToSyncRef.current = true;

    if (!memberState.loading && !restoredPendingDraftRef.current) {
      restoredPendingDraftRef.current = true;
      try {
        const raw = window.sessionStorage.getItem(PENDING_DESIGN_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<PendingCustomDesignDraft>;
        if (
          parsed.productId !== product.id ||
          (parsed.expiresAt && parsed.expiresAt < Date.now()) ||
          !parsed.partColors
        ) {
          return;
        }
        window.sessionStorage.removeItem(PENDING_DESIGN_STORAGE_KEY);
        if (colorGroup && parsed.baseChoiceId) {
          const exists = colorGroup.choices.some((c) => c.choiceId === parsed.baseChoiceId);
          if (exists) d.selectOption(colorGroup.id, parsed.baseChoiceId);
        }
        setCustomPartColors(parsed.partColors);
        setCustomBaseChoiceId(parsed.baseChoiceId ?? null);
        setPreviewingCustom(true);
        if (isWebGLAvailable()) {
          hasOpened3DRef.current = true;
          setViewMode("3d");
          setCustomizerOpen(true);
        }
      } catch {
        /* ignore corrupt draft storage */
      }
    }
  }, [
    product,
    productModel,
    choiceOrder,
    memberState.loading,
    memberState.loggedIn,
    colorGroup,
    d,
    applySavedDesign,
  ]);

  const effectivePartColors = useMemo(() => {
    if (!productModel) return {};
    if (previewingCustom && customPartColors) return customPartColors;
    return buildPresetPartColors(productModel, active3DChoiceId || null);
  }, [productModel, previewingCustom, customPartColors, active3DChoiceId]);

  const activeCustomCode = useMemo(() => {
    if (!productModel || !customPartColors) return null;
    return encodeDesignCode(productModel, customBaseChoiceId, customPartColors, choiceOrder);
  }, [productModel, customPartColors, customBaseChoiceId, choiceOrder]);

  const customSlices = useMemo(() => {
    if (!productModel || !customPartColors) return [];
    return buildProportionalSlices(
      productModel,
      customPartColors,
      customBaseChoiceId,
      partAreas,
    );
  }, [productModel, customPartColors, customBaseChoiceId, partAreas]);

  // Keep Design code modifier and ?design= URL param synced with active custom design.
  useEffect(() => {
    const modKey = textModifiers[0]?.key;
    const code = previewingCustom ? activeCustomCode ?? activeSavedDesign?.designCode ?? null : null;

    if (modKey) {
      const currentVal = d.modifierValues[modKey] ?? "";
      if (code && currentVal !== code) {
        lastAutoCodeRef.current = code;
        d.setModifier(modKey, code);
      } else if (!code && lastAutoCodeRef.current && currentVal === lastAutoCodeRef.current) {
        lastAutoCodeRef.current = null;
        d.setModifier(modKey, "");
      }
    }

    if (typeof window !== "undefined" && urlReadyToSyncRef.current) {
      const url = new URL(window.location.href);
      const existingParam = url.searchParams.get("design");
      if (code && existingParam !== code) {
        url.searchParams.set("design", code);
        window.history.replaceState(null, "", url.toString());
      } else if (!code && existingParam && isDesignCodeString(existingParam)) {
        url.searchParams.delete("design");
        window.history.replaceState(null, "", url.toString());
      }
    }
  }, [previewingCustom, activeCustomCode, activeSavedDesign?.designCode, textModifiers, d]);

  const handleChangePartColor = useCallback(
    (part: CustomizerPart, hex: string) => {
      if (!product || !productModel) return;
      const normalized = normalizeHex(hex);
      const baseChoice =
        previewingCustom && customBaseChoiceId ? customBaseChoiceId : active3DChoiceId || null;
      const baseline =
        previewingCustom && customPartColors
          ? customPartColors
          : buildPresetPartColors(productModel, baseChoice);
      const next: Record<string, string> = { ...baseline };
      for (const node of part.nodes) {
        next[node] = normalized;
      }

      setDesignNotice(null);
      const modified = isCustomDesignModified(productModel, next, baseChoice);
      if (modified) {
        setCustomPartColors(next);
        setCustomBaseChoiceId(baseChoice);
        setPreviewingCustom(true);
        setActiveSavedDesign(null);
      } else {
        setCustomPartColors(null);
        setCustomBaseChoiceId(null);
        setPreviewingCustom(false);
        setActiveSavedDesign(null);
      }

      track("product_3d_part_colored", {
        product_id: product.id,
        product_slug: product.slug,
        part_zone: part.zone,
        part_label: part.label,
        color_hex: normalized,
      });
    },
    [
      product,
      productModel,
      previewingCustom,
      customBaseChoiceId,
      customPartColors,
      active3DChoiceId,
    ],
  );

  if (d.notFound) {
    return (
      <div className="pdp-shell">
        <div className="rounded-[16px] border border-[#EDE8E1] bg-[#FFFFFF] px-6 py-14 text-center max-w-[540px] mx-auto">
          <h1 className="kix-display-headline text-[32px]">Sneaker not found</h1>
          <p className="mt-3 text-[14px] text-[#6B7280]">
            This product is no longer available or the link has moved.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="primary" href="/explore" className="w-auto px-6">
              Browse All Sneakers
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="pdp-shell" aria-label="Loading sneaker">
        <div className="pdp-hero-grid">
          <div className="aspect-square w-full rounded-[16px] bg-[#EDE3DB]" />
          <div className="flex flex-col gap-4">
            <div className="h-4 w-28 rounded bg-[#EDE3DB]" />
            <div className="h-10 w-3/4 rounded bg-[#EDE3DB]" />
            <div className="h-7 w-24 rounded bg-[#EDE3DB]" />
            <div className="h-24 w-full rounded bg-[#EDE3DB]" />
          </div>
        </div>
      </div>
    );
  }

  const nonColorGroups = d.optionGroups.filter((g) => !g.isColor);
  const choiceModifiers = product.modifiers.filter((m) => m.type === "choices");

  const featuresSection = product.infoSections.find((s) => /feature/i.test(s.title));
  const materialsSection = product.infoSections.find((s) => /material/i.test(s.title));
  const careSection = product.infoSections.find((s) => /care/i.test(s.title));
  const featureBullets = featuresSection ? extractParagraphs(featuresSection.html) : [];
  const materialsText = materialsSection ? stripTags(materialsSection.html) : "";
  const careText = careSection ? stripTags(careSection.html) : "";

  const discountBadge = computeDiscountBadge(d.price, d.compareAtPrice);
  const allColorNames = colorGroup?.choices.map((c) => c.name).join(", ") ?? "";

  // Map gallery image URLs to color names cleanly when a colorway photo owns the URL
  const labelForThumb = (url: string, idx: number) => {
    const matchingColor = colorGroup?.choices.find((c) => c.imageUrl === url);
    return matchingColor ? matchingColor.name : `View ${idx + 1}`;
  };

  const stepGallery = (delta: number) => {
    if (gallery.length <= 1) return;
    const next = (activeGalleryIdx + delta + gallery.length) % gallery.length;
    setManualGalleryIdx(next);
  };

  const handleAddToCart = async () => {
    if (!d.canAdd || d.adding) return;
    setAddedReceipt(null);
    setCheckoutError(null);
    const qtyBeforeAdd = d.quantity;
    const colorName = selectedColorChoice?.name ?? "";
    const sizeChoice = nonColorGroups[0]?.choices.find((c) => c.selected);
    const sizeName = sizeChoice?.name ?? "";
    const variantId = d.variant?.variantId ?? "";
    const hasDesignCode = textModifiers.some((m) => Boolean((d.modifierValues[m.key] ?? "").trim()));
    const autoCode = previewingCustom ? activeCustomCode ?? undefined : undefined;
    const price = d.price;

    try {
      await d.add();
      setAddedReceipt({
        quantity: qtyBeforeAdd,
        colorName,
        sizeName,
        price,
      });
      track("product_added_to_cart", {
        product_id: product.id,
        product_slug: product.slug,
        product_name: product.name,
        variant_id: variantId,
        color_name: colorName,
        size_name: sizeName,
        price,
        quantity: qtyBeforeAdd,
        has_design_code: hasDesignCode,
        ...(autoCode ? { design_code: autoCode } : {}),
        viewed_3d: hasOpened3DRef.current,
      });
    } catch {
      /* d.error already populated by product-detail-store */
    }
  };

  const handleCheckout = async () => {
    if (checkoutBusy) return;
    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      await cart.checkout();
    } catch (e) {
      setCheckoutError(e instanceof Error ? e.message : "Could not start checkout right now.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleNotifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await d.notify(notifyEmail);
    } catch {
      /* notifyError set on store */
    }
  };

  const handleRecClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest<HTMLElement>('[data-analytics-product="true"]');
    if (!anchor) return;
    track("product_clicked", {
      product_id: anchor.dataset.productId ?? "",
      product_slug: anchor.dataset.productSlug ?? "",
      product_name: anchor.dataset.productName ?? "",
      price: anchor.dataset.productPrice ?? "",
      section: "recommendations",
      position: Number(anchor.dataset.productPos ?? 0),
      trigger:
        (anchor.dataset.productTrigger as "card_image" | "card_title" | "quick_bag") ??
        "card_image",
    });
  };

  const mainMediaProps = activeSrc ? imgAttrs(activeSrc, "(max-width: 768px) 92vw, 50vw") : null;
  const primaryCategory =
    categoryTags[0] ??
    (product.breadcrumbs.length > 0 ? product.breadcrumbs[product.breadcrumbs.length - 1] : null);

  const hasModelEntry = Boolean(productModel?.modelUrl) || Boolean(productModelError);
  const hasCustomDesign = Boolean(productModel && customPartColors && customSlices.length > 0);
  const customBaseColorName =
    colorGroup?.choices.find((c) => c.choiceId === customBaseChoiceId)?.name ?? active3DColorName;

  const handleOpen3D = (trigger: Viewer3DTrigger) => {
    if (viewMode === "3d") {
      if (trigger === "stage_button") {
        setViewMode("photos");
        setCustomizerOpen(false);
        track("product_3d_closed", {
          product_id: product.id,
          product_slug: product.slug,
          trigger,
        });
      }
      return;
    }

    if (!isWebGLAvailable()) {
      setWebglUnavailable(true);
      setFallbackNotice("3D preview isn't supported in this browser — showing product photos.");
      track("product_3d_fallback", {
        product_id: product.id,
        product_slug: product.slug,
        reason: "webgl_unavailable",
      });
      return;
    }

    if (productModelError || !productModel) {
      handle3DFallback(
        new Error(productModelError ?? "Missing ProductModels record"),
        "load",
        "3D model couldn't load right now — showing product photos.",
      );
      return;
    }

    hasOpened3DRef.current = true;
    interacted3DRef.current = false;
    setFallbackNotice(null);
    setModelLoaded(false);
    setRetryNonce((n) => n + 1);
    setViewMode("3d");
    track("product_3d_opened", {
      product_id: product.id,
      product_slug: product.slug,
      product_name: product.name,
      trigger,
      color_name: active3DColorName,
      choice_id: active3DChoiceId,
    });
  };

  const handleToggleCustomizer = () => {
    if (viewMode !== "3d" || !productModel) return;
    setCustomizerOpen((prev) => {
      const next = !prev;
      if (next) {
        track("product_3d_customizer_opened", {
          product_id: product.id,
          product_slug: product.slug,
          base_color_name: active3DColorName,
        });
      }
      return next;
    });
  };

  const handleResetCustomizer = () => {
    setCustomPartColors(null);
    setCustomBaseChoiceId(null);
    setPreviewingCustom(false);
    setActiveSavedDesign(null);
    track("product_3d_design_reset", {
      product_id: product.id,
      product_slug: product.slug,
      base_color_name: active3DColorName,
    });
  };

  const handleSelectCustomSwatch = () => {
    if (!productModel || !customPartColors) return;
    setPreviewingCustom(true);
    if (activeSavedDesign?.designCode && textModifiers[0]) {
      d.setModifier(textModifiers[0].key, activeSavedDesign.designCode);
    }
    if (viewMode !== "3d") {
      if (!isWebGLAvailable()) {
        setWebglUnavailable(true);
        setFallbackNotice("3D preview isn't supported in this browser — showing product photos.");
        return;
      }
      hasOpened3DRef.current = true;
      setFallbackNotice(null);
      setModelLoaded(false);
      setRetryNonce((n) => n + 1);
      setViewMode("3d");
    }
    setCustomizerOpen(true);
  };

  const handleSaveDesign = async (name: string): Promise<SaveDesignOutcome> => {
    if (!productModel) throw new Error("3D model unavailable.");
    const partsToSave = effectivePartColors;
    const baseChoice =
      previewingCustom && customBaseChoiceId ? customBaseChoiceId : active3DChoiceId;
    const baseColor =
      colorGroup?.choices.find((c) => c.choiceId === baseChoice)?.name ?? active3DColorName;
    const designCode =
      encodeDesignCode(productModel, baseChoice || null, partsToSave, choiceOrder) ??
      `KX${Math.max(1, choiceOrder.indexOf(baseChoice) + 1)}-CUSTOM`;

    const existing = savedDesigns.find(
      (item) =>
        (designCode && item.designCode === designCode) ||
        JSON.stringify(item.partColors) === JSON.stringify(partsToSave),
    );
    if (existing) {
      setActiveSavedDesign({
        id: existing.id,
        name: existing.name,
        designCode: existing.designCode,
      });
      return { status: "already_saved", design: existing };
    }

    const swatches = buildProportionalSlices(
      productModel,
      partsToSave,
      baseChoice || null,
      partAreas,
    );

    const saved = await createSavedDesign({
      designCode,
      name,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      baseChoiceId: baseChoice,
      baseColorName: baseColor,
      partColors: partsToSave,
      swatches,
    });

    setCustomPartColors(saved.partColors);
    setCustomBaseChoiceId(saved.baseChoiceId || baseChoice || null);
    setPreviewingCustom(true);
    setActiveSavedDesign({
      id: saved.id,
      name: saved.name,
      designCode: saved.designCode,
    });
    setSavedDesigns((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
    if (textModifiers[0]) {
      d.setModifier(textModifiers[0].key, saved.designCode);
    }
    track("product_3d_design_saved", {
      product_id: product.id,
      product_slug: product.slug,
      design_id: saved.id,
      part_count: productModel.parts.length,
      unique_colors: swatches.length,
    });
    return { status: "saved", design: saved };
  };

  const handleDeleteSaved = async (design: SavedDesign) => {
    await deleteSavedDesign(design.id);
    setSavedDesigns((prev) => prev.filter((item) => item.id !== design.id));
    if (activeSavedDesign?.id === design.id) {
      setActiveSavedDesign(null);
    }
    track("product_3d_design_deleted", {
      product_id: product.id,
      product_slug: product.slug,
      design_id: design.id,
      surface: "product_page",
    });
  };

  const handleStashDraftBeforeSignIn = () => {
    if (typeof window === "undefined") return;
    try {
      const draft: PendingCustomDesignDraft = {
        productId: product.id,
        baseChoiceId:
          previewingCustom && customBaseChoiceId ? customBaseChoiceId : active3DChoiceId || null,
        partColors: effectivePartColors,
        expiresAt: Date.now() + PENDING_DESIGN_TTL_MS,
      };
      window.sessionStorage.setItem(PENDING_DESIGN_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      /* ignore storage errors */
    }
  };

  const handleSelectPhotoThumb = (idx: number) => {
    if (viewMode === "3d") {
      setViewMode("photos");
      setCustomizerOpen(false);
      track("product_3d_closed", {
        product_id: product.id,
        product_slug: product.slug,
        trigger: "thumbnail",
      });
    }
    setManualGalleryIdx(idx);
  };

  return (
    <div className="pdp-shell">
      {/* Top Split: Gallery + Purchase Controls */}
      <section className="pdp-hero-grid" aria-label="Product overview">
        {/* Left: Thumbnail Strip + Stage */}
        <div className="pdp-gallery">
          <div className="pdp-thumbs" role="group" aria-label="Product gallery views">
            {gallery.map((url, idx) => {
              const label = labelForThumb(url, idx);
              const isActive = viewMode === "photos" && idx === activeGalleryIdx;
              const thumbAttrs = imgAttrs(url, "96px");
              return (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  aria-label={`View photo ${idx + 1}: ${label}`}
                  aria-pressed={isActive}
                  onClick={() => handleSelectPhotoThumb(idx)}
                  className={`kix-thumb-item pdp-thumb-btn ${isActive ? "kix-thumb-item--active" : ""}`}
                >
                  <span className="kix-thumb-box">
                    {"src" in thumbAttrs && <img {...thumbAttrs} loading="eager" alt="" />}
                  </span>
                  <span className="kix-thumb-label truncate max-w-full">{label}</span>
                </button>
              );
            })}

            <button
              type="button"
              disabled={!hasModelEntry || webglUnavailable}
              aria-disabled={!hasModelEntry || webglUnavailable}
              aria-pressed={viewMode === "3d"}
              aria-label="View sneaker in 3D"
              title={
                webglUnavailable
                  ? "WebGL is unavailable in this browser — showing photos"
                  : hasModelEntry
                    ? "Open interactive 3D view"
                    : "3D model unavailable for this sneaker"
              }
              onClick={() => handleOpen3D("thumbnail")}
              className={`kix-thumb-item pdp-thumb-btn ${
                !hasModelEntry || webglUnavailable
                  ? "kix-thumb-item--disabled"
                  : viewMode === "3d"
                    ? "kix-thumb-item--3d kix-thumb-item--active"
                    : "kix-thumb-item--3d"
              }`}
            >
              <span className="kix-thumb-box">
                <Icon name="box" size={20} strokeWidth={1.6} />
              </span>
              <span className="kix-thumb-label">3D View</span>
            </button>
          </div>

          <div className="pdp-stage-wrap flex flex-col gap-3">
            <div className="pdp-stage">
              {viewMode === "3d" && productModel && LazySneaker3DCanvas ? (
                <>
                  {!modelLoaded && mainMediaProps && "src" in mainMediaProps && (
                    <img
                      {...mainMediaProps}
                      loading="eager"
                      alt={
                        selectedColorChoice
                          ? `${product.name} in ${selectedColorChoice.name}`
                          : product.name
                      }
                    />
                  )}
                  <ViewerErrorBoundary resetKey={retryNonce} onError={handle3DError}>
                    <React.Suspense fallback={null}>
                      <LazySneaker3DCanvas
                        key={retryNonce}
                        model={productModel}
                        selectedChoiceId={selectedColorChoice?.choiceId ?? null}
                        partColors={previewingCustom && customPartColors ? customPartColors : null}
                        onLoaded={handle3DLoaded}
                        onInteract={handle3DInteract}
                        onError={handle3DError}
                      />
                    </React.Suspense>
                  </ViewerErrorBoundary>
                  {!modelLoaded && (
                    <div className="pdp-stage-3d-status" role="status" aria-live="polite">
                      <span className="pdp-stage-3d-pill">Loading 3D model…</span>
                    </div>
                  )}
                  {modelLoaded && (
                    <span className="pdp-stage-3d-hint">Drag to rotate · Scroll to zoom</span>
                  )}
                </>
              ) : mainMediaProps && "src" in mainMediaProps ? (
                <img
                  {...mainMediaProps}
                  loading="eager"
                  alt={
                    selectedColorChoice
                      ? `${product.name} in ${selectedColorChoice.name}`
                      : product.name
                  }
                />
              ) : (
                <div className="text-sm text-[#6B7280]">{product.name}</div>
              )}

              {viewMode === "photos" && activeSrc && (
                <button
                  type="button"
                  aria-label="Expand product photo"
                  onClick={() => setLightboxOpen(true)}
                  className="pdp-stage-expand"
                >
                  <Icon name="maximize" size={16} strokeWidth={1.8} />
                </button>
              )}

              {viewMode === "photos" && gallery.length > 1 && (
                <>
                  <div className="pdp-stage-nav pdp-stage-nav--prev">
                    <IconButton
                      icon="chevron-left"
                      variant="circle"
                      label="Previous photo"
                      onClick={() => stepGallery(-1)}
                    />
                  </div>
                  <div className="pdp-stage-nav pdp-stage-nav--next">
                    <IconButton
                      icon="chevron-right"
                      variant="circle"
                      label="Next photo"
                      onClick={() => stepGallery(1)}
                    />
                  </div>
                </>
              )}

              <div className="pdp-stage-3d">
                <button
                  type="button"
                  disabled={!hasModelEntry || webglUnavailable}
                  aria-disabled={!hasModelEntry || webglUnavailable}
                  aria-pressed={viewMode === "3d"}
                  title={
                    webglUnavailable
                      ? "WebGL is unavailable in this browser — showing photos"
                      : hasModelEntry
                        ? viewMode === "3d"
                          ? "Back to product photos"
                          : "View in 3D"
                        : "3D model unavailable for this sneaker"
                  }
                  onClick={() => handleOpen3D("stage_button")}
                  className={`kix-3d-trigger ${viewMode === "3d" ? "kix-3d-trigger--active" : ""}`}
                >
                  <Icon name={viewMode === "3d" ? "close" : "box"} size={16} strokeWidth={1.8} />
                  <span>{viewMode === "3d" ? "Photos" : "3D"}</span>
                </button>
                {viewMode === "3d" && productModel && (
                  <button
                    type="button"
                    aria-expanded={customizerOpen}
                    onClick={handleToggleCustomizer}
                    className={`kix-3d-trigger ${customizerOpen ? "kix-3d-trigger--active" : ""}`}
                  >
                    <Icon name="sliders" size={16} strokeWidth={1.8} />
                    <span>Customize</span>
                  </button>
                )}
              </div>
            </div>

            {fallbackNotice && (
              <AlertBanner variant="info" message={fallbackNotice} />
            )}

            {designNotice && (
              <div className="flex flex-col gap-2">
                <AlertBanner variant={designNotice.variant} message={designNotice.message} />
                {designNotice.signInHref && (
                  <div>
                    <Button
                      variant="secondary"
                      leftIcon="user"
                      href={designNotice.signInHref}
                      className="w-auto h-9 px-4 text-[12px]"
                    >
                      Sign in to open design
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Title, Price, Options, Add to Cart */}
        <div className="pdp-buy">
          <nav className="pdp-breadcrumbs" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            {primaryCategory ? (
              <>
                <a href={`/explore?category=${encodeURIComponent(primaryCategory.slug)}`}>
                  {primaryCategory.name}
                </a>
                <span aria-hidden="true">/</span>
              </>
            ) : (
              <>
                <a href="/explore">Sneakers</a>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span className="text-[#111111]">{product.name}</span>
          </nav>

          <div className="flex flex-col gap-2">
            {product.ribbons.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {product.ribbons.map((ribbon) => (
                  <Badge key={ribbon} variant="info" size="sm">
                    {ribbon}
                  </Badge>
                ))}
              </div>
            )}
            <h1 className="pdp-title">{product.name}</h1>
          </div>

          <div className="pdp-price-row">
            <span className="pdp-price">{d.price}</span>
            {d.compareAtPrice && <span className="pdp-compare-price">{d.compareAtPrice}</span>}
            {discountBadge && (
              <Badge variant="soft-sale" size="sm">
                {discountBadge}
              </Badge>
            )}
            {d.pricePerUnit && (
              <span className="text-[12px] text-[#6B7280]">{d.pricePerUnit}</span>
            )}
          </div>

          {product.discountNames.length > 0 && (
            <p className="text-[12px] font-medium text-[#2F6B3A] m-0">
              {product.discountNames.join(" · ")}
            </p>
          )}

          {product.descriptionHtml && (
            <div
              className="pdp-description"
              dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
            />
          )}

          {/* Color Swatches */}
          {colorGroup && colorGroup.choices.length > 0 && (
            <div className="pdp-option-group">
              <div className="pdp-option-label">
                <span className="font-semibold">Color: </span>
                <span className="text-[#6B7280]">
                  {previewingCustom && hasCustomDesign
                    ? activeSavedDesign
                      ? `${activeSavedDesign.name} (${activeCustomCode ?? activeSavedDesign.designCode})`
                      : activeCustomCode
                        ? `Your design (${activeCustomCode})`
                        : `Custom (${customBaseColorName})`
                    : selectedColorChoice
                      ? selectedColorChoice.name
                      : "Select a color"}
                </span>
              </div>
              <div className="pdp-swatch-row" role="group" aria-label={colorGroup.name}>
                {colorGroup.choices.map((choice) => {
                  const unavailable = !choice.inStock || !choice.exists;
                  return (
                    <Swatch
                      key={choice.choiceId}
                      color={choice.colorCode ?? "#111111"}
                      label={unavailable ? `${choice.name} (unavailable)` : choice.name}
                      bordered={isLightHex(choice.colorCode)}
                      selected={choice.selected && !previewingCustom}
                      disabled={unavailable}
                      onClick={() => {
                        setPreviewingCustom(false);
                        d.selectOption(colorGroup.id, choice.choiceId);
                        if (viewMode === "3d" && selectedColorChoice?.choiceId !== choice.choiceId) {
                          track("product_3d_color_changed", {
                            product_id: product.id,
                            product_slug: product.slug,
                            color_name: choice.name,
                            choice_id: choice.choiceId,
                          });
                        }
                      }}
                      className="pdp-swatch-btn"
                    />
                  );
                })}
                {hasCustomDesign && (
                  <ProportionalSwatch
                    slices={customSlices}
                    label={
                      activeSavedDesign
                        ? `Custom design: ${activeSavedDesign.name}`
                        : `Custom colors (${customSlices
                            .map((s) => `${Math.round(s.ratio * 100)}% ${s.color}`)
                            .join(", ")})`
                    }
                    selected={previewingCustom}
                    onClick={handleSelectCustomSwatch}
                    className="pdp-swatch-btn"
                  />
                )}
              </div>

              {viewMode === "3d" && productModel && customizerOpen && (
                <CustomizerPanel
                  model={productModel}
                  productSlug={product.slug}
                  baseChoiceId={previewingCustom ? customBaseChoiceId : active3DChoiceId || null}
                  baseColorName={previewingCustom ? customBaseColorName : active3DColorName}
                  partColors={effectivePartColors}
                  isModified={Boolean(customPartColors)}
                  activeDesignCode={
                    previewingCustom
                      ? activeCustomCode ?? activeSavedDesign?.designCode ?? null
                      : null
                  }
                  activeSavedDesignId={activeSavedDesign?.id ?? null}
                  savedDesigns={savedDesigns}
                  savedLoading={savedLoading}
                  savedError={savedError}
                  loggedIn={memberState.loggedIn}
                  memberLoading={memberState.loading}
                  onChangePartColor={handleChangePartColor}
                  onReset={handleResetCustomizer}
                  onSaveDesign={handleSaveDesign}
                  onOpenSavedDesign={(design) => applySavedDesign(design, "product_page")}
                  onDeleteSavedDesign={handleDeleteSaved}
                  onStashDraftBeforeSignIn={handleStashDraftBeforeSignIn}
                  onRetryLoadSaved={() => setSavedRefreshTick((t) => t + 1)}
                  onClose={() => setCustomizerOpen(false)}
                />
              )}
            </div>
          )}

          {/* Size Pills & any other option groups */}
          {nonColorGroups.map((group) => {
            const selectedChoice = group.choices.find((c) => c.selected);
            return (
              <div key={group.id} className="pdp-option-group">
                <div className="pdp-option-label flex items-center justify-between">
                  <span>
                    <span className="font-semibold">{group.name}: </span>
                    <span className="text-[#6B7280]">
                      {selectedChoice ? selectedChoice.name : `Select ${group.name.toLowerCase()}`}
                    </span>
                  </span>
                </div>
                <div className="pdp-size-grid" role="group" aria-label={group.name}>
                  {group.choices.map((choice) => {
                    const unavailable = !choice.inStock || !choice.exists;
                    return (
                      <SizePill
                        key={choice.choiceId}
                        sizeLabel={choice.name}
                        selected={choice.selected}
                        disabled={unavailable}
                        onClick={() => d.selectOption(group.id, choice.choiceId)}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Choice modifiers (if any product carries them) */}
          {choiceModifiers.map((m) => (
            <div key={m.key} className="pdp-option-group">
              <div className="pdp-option-label font-semibold">
                {m.name}
                {m.mandatory ? " *" : ""}
              </div>
              <div className="flex flex-wrap gap-2">
                {m.choices.map((c) => {
                  const active = d.modifierValues[m.key] === c.key;
                  return (
                    <SizePill
                      key={c.key}
                      sizeLabel={c.name}
                      selected={active}
                      onClick={() => d.setModifier(m.key, active && !m.mandatory ? "" : c.key)}
                      className="w-auto px-3"
                    />
                  );
                })}
              </div>
            </div>
          ))}

          {/* Optional Text Modifier (Design code) */}
          {textModifiers.map((m) => {
            const value = d.modifierValues[m.key] ?? "";
            const inputId = `mod-${m.key}`;
            return (
              <div key={m.key} className="pdp-option-group">
                <div className="flex items-center justify-between">
                  <label htmlFor={inputId} className="pdp-option-label font-semibold">
                    {m.title}
                    {m.mandatory ? " *" : " (Optional)"}
                  </label>
                  {m.maxChars != null && (
                    <span className="text-[11px] text-[#6B7280] tabular-nums">
                      {value.length}/{m.maxChars}
                    </span>
                  )}
                </div>
                <input
                  id={inputId}
                  type="text"
                  value={value}
                  maxLength={m.maxChars ?? undefined}
                  placeholder="Enter design code"
                  onChange={(e) => d.setModifier(m.key, e.target.value)}
                  className="kix-input"
                />
              </div>
            );
          })}

          {/* Subscription Plan Picker (only if product carries subscriptions) */}
          {d.plans.length > 0 && (
            <fieldset className="pdp-option-group border-0 p-0 m-0">
              <legend className="pdp-option-label font-semibold mb-2">Purchase Option</legend>
              <div className="flex flex-col gap-2">
                {d.plans.map((plan) => (
                  <label
                    key={plan.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-[13px] bg-white ${
                      plan.selected ? "border-[#111111] border-[1.5px]" : "border-[#E5E7EB]"
                    }`}
                  >
                    <span className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="purchase-plan"
                        checked={plan.selected}
                        onChange={() => d.selectPlan(plan.id)}
                        className="mt-0.5 accent-[#111111]"
                      />
                      <span>
                        <span className="font-semibold block">{plan.name}</span>
                        <span className="text-[12px] text-[#6B7280]">{plan.terms}</span>
                      </span>
                    </span>
                    {plan.price && <span className="font-semibold tabular-nums">{plan.price}</span>}
                  </label>
                ))}
                {product.allowOneTimePurchase && (
                  <label
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-[13px] bg-white ${
                      d.subscriptionPlanId === ONE_TIME_PLAN
                        ? "border-[#111111] border-[1.5px]"
                        : "border-[#E5E7EB]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="purchase-plan"
                        checked={d.subscriptionPlanId === ONE_TIME_PLAN}
                        onChange={() => d.selectPlan(ONE_TIME_PLAN)}
                        className="accent-[#111111]"
                      />
                      <span className="font-semibold">One-time purchase</span>
                    </span>
                    {d.variant && (
                      <span className="font-semibold tabular-nums">{d.variant.price}</span>
                    )}
                  </label>
                )}
              </div>
            </fieldset>
          )}

          {/* Quantity + Add to Cart */}
          <div className="pdp-cta-row">
            <QuantityStepper
              value={d.quantity}
              min={1}
              max={d.maxQuantity}
              onChange={d.setQuantity}
            />
            <Button
              variant="primary"
              display
              leftIcon="bag"
              loading={d.adding}
              disabled={!d.canAdd || d.adding}
              onClick={handleAddToCart}
              className="flex-1 justify-center"
            >
              {d.isPreorder ? "Pre-order" : "Add to Cart"}
            </Button>
          </div>

          {!d.canAdd && d.blockedReason && (
            <p className="text-[12px] text-[#6B7280] m-0" role="status">
              {d.blockedReason}
            </p>
          )}

          {d.preorderMessage && (
            <p className="text-[12px] text-[#6B7280] m-0">{d.preorderMessage}</p>
          )}

          {d.remaining !== null && d.remaining > 0 && d.remaining <= 5 && (
            <p className="text-[12px] font-medium text-[#E10600] m-0">
              Only {d.remaining} left in stock
            </p>
          )}

          {d.error && <AlertBanner variant="error" message={d.error} />}
          {checkoutError && <AlertBanner variant="error" message={checkoutError} />}

          {/* Inline Add-to-Cart Confirmation */}
          {addedReceipt && (
            <div className="pdp-added-box" role="status" aria-live="polite">
              <div className="flex items-center gap-2 text-[13px] font-semibold">
                <Icon name="check" size={16} strokeWidth={2} />
                <span>
                  Added {addedReceipt.quantity} × {product.name}
                  {addedReceipt.colorName ? ` (${addedReceipt.colorName}` : ""}
                  {addedReceipt.sizeName
                    ? `${addedReceipt.colorName ? ", " : " ("}Size ${addedReceipt.sizeName})`
                    : addedReceipt.colorName
                      ? ")"
                      : ""}
                </span>
              </div>
              <div className="pdp-added-actions">
                <Button
                  variant="primary"
                  loading={checkoutBusy}
                  onClick={handleCheckout}
                  className="w-auto h-9 px-4 text-[12px]"
                >
                  Checkout
                </Button>
                <Button
                  variant="secondary"
                  href="/cart"
                  className="w-auto h-9 px-4 text-[12px]"
                >
                  View Bag{cart.itemCount > 0 ? ` (${cart.itemCount})` : ""}
                </Button>
              </div>
            </div>
          )}

          {/* Back-in-stock Notification Form (shown only when sold out and enabled) */}
          {d.canNotify && (
            <form
              onSubmit={handleNotifySubmit}
              className="flex flex-col gap-2 rounded-[10px] border border-[#E5E7EB] bg-white p-3.5"
            >
              <label htmlFor="back-in-stock-email" className="text-[12px] font-semibold">
                Email me when back in stock
              </label>
              <div className="flex gap-2">
                <input
                  id="back-in-stock-email"
                  type="email"
                  required
                  value={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="kix-input flex-1"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  loading={d.notifying}
                  className="w-auto px-4"
                >
                  Notify Me
                </Button>
              </div>
              {d.notifyResult === "created" && (
                <p className="text-[12px] text-[#2F6B3A] m-0">
                  We&apos;ll email you when this colorway and size return.
                </p>
              )}
              {d.notifyResult === "already-subscribed" && (
                <p className="text-[12px] text-[#6B7280] m-0">
                  You&apos;re already on the list for this item.
                </p>
              )}
              {d.notifyError && <AlertBanner variant="error" message={d.notifyError} />}
            </form>
          )}
        </div>
      </section>

      <div className="pdp-divider" aria-hidden="true" />

      {/* About This Product */}
      {(product.descriptionHtml || featureBullets.length > 0) && (
        <>
          <section className="pdp-about-grid" aria-labelledby="pdp-about-heading">
            <div className="flex flex-col gap-3">
              <h2 id="pdp-about-heading" className="pdp-section-heading">
                About This Product
              </h2>
              {product.descriptionHtml && (
                <div
                  className="pdp-description"
                  dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
                />
              )}
            </div>

            {featureBullets.length > 0 && (
              <ul className="pdp-features-list list-none p-0 m-0">
                {featureBullets.map((item, idx) => (
                  <li key={item} className="pdp-feature-row">
                    <span className="shrink-0 text-[#111111]">
                      <Icon
                        name={FEATURE_ICONS[idx % FEATURE_ICONS.length]}
                        size={18}
                        strokeWidth={1.7}
                      />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="pdp-divider" aria-hidden="true" />
        </>
      )}

      {/* Product Details + Studio & Checkout Facts */}
      <section className="pdp-details-grid" aria-labelledby="pdp-details-heading">
        <div>
          <h2 id="pdp-details-heading" className="pdp-section-heading">
            Product Details
          </h2>
          <dl className="pdp-spec-table mb-0">
            {(selectedColorChoice?.name || allColorNames) && (
              <div className="pdp-spec-row">
                <dt className="pdp-spec-key">Colorway</dt>
                <dd className="pdp-spec-val m-0">
                  {selectedColorChoice?.name ?? allColorNames}
                </dd>
              </div>
            )}
            {materialsText && (
              <div className="pdp-spec-row">
                <dt className="pdp-spec-key">Materials</dt>
                <dd className="pdp-spec-val m-0">{materialsText}</dd>
              </div>
            )}
            {careText && (
              <div className="pdp-spec-row">
                <dt className="pdp-spec-key">Product Care</dt>
                <dd className="pdp-spec-val m-0">{careText}</dd>
              </div>
            )}
            {d.variant?.sku && (
              <div className="pdp-spec-row">
                <dt className="pdp-spec-key">SKU</dt>
                <dd className="pdp-spec-val m-0">{d.variant.sku}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="pdp-side-notes">
          <div className="pdp-side-item">
            <Icon name="box" size={20} strokeWidth={1.6} className="shrink-0 mt-0.5 text-[#111111]" />
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-bold m-0 text-[#111111]">Custom Design Code</h3>
              <p className="text-[13px] leading-[1.5] text-[#6B7280] m-0">
                Customize every part in interactive 3D above and save your design to your account
                to auto-fill your 20-character design code.
              </p>
            </div>
          </div>

          <div className="pdp-side-item">
            <Icon name="truck" size={20} strokeWidth={1.6} className="shrink-0 mt-0.5 text-[#111111]" />
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-bold m-0 text-[#111111]">Checkout & Delivery</h3>
              <p className="text-[13px] leading-[1.5] text-[#6B7280] m-0">
                Shipping options, taxes, and payment methods resolve securely at Wix Checkout.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <>
          <div className="pdp-divider" aria-hidden="true" />
          <section aria-labelledby="pdp-recs-heading">
            <div className="home-section-head">
              <h2 id="pdp-recs-heading" className="home-section-title">
                You Might Also Like
              </h2>
              <a
                href="/explore"
                className="text-[12px] font-medium text-[#111111] kix-link-underline"
              >
                View All
              </a>
            </div>

            <div className="pdp-recs-grid" onClickCapture={handleRecClickCapture}>
              {recommendations.map((rec, idx) => {
                const pricing = displayRecPrice(rec);
                const href = `/products/${encodeURIComponent(rec.slug)}`;
                return (
                  <ProductCard
                    key={rec.id}
                    title={rec.name}
                    price={pricing.price}
                    originalPrice={pricing.originalPrice}
                    imageSrc={rec.imageUrl}
                    imageAlt={rec.name}
                    imageSizes="(min-width: 1024px) 25vw, 50vw"
                    href={href}
                    quickAddHref={href}
                    tileTone={REC_TONES[idx % REC_TONES.length]}
                    fullBleed={true}
                    badgeText={rec.ribbons[0] ?? undefined}
                    analytics={{
                      id: rec.id,
                      slug: rec.slug,
                      section: "recommendations",
                      position: idx + 1,
                    }}
                  />
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Fullscreen Photo Lightbox */}
      {lightboxOpen && activeSrc && (
        <div
          className="pdp-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} full photo`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
        >
          <div className="pdp-lightbox-frame">
            <button
              type="button"
              aria-label="Close photo"
              onClick={() => setLightboxOpen(false)}
              className="pdp-stage-expand"
            >
              <Icon name="close" size={18} strokeWidth={1.8} />
            </button>
            <img
              src={activeSrc}
              alt={
                selectedColorChoice
                  ? `${product.name} in ${selectedColorChoice.name}`
                  : product.name
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
