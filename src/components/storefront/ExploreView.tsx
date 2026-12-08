import React, { useEffect, useMemo, useRef, useState } from "react";
import { useShop } from "../../hooks/storefront/useShop";
import type { Category, FacetChoice, ProductSummary } from "../../wix/storefront/types";
import { track } from "../../scripts/analytics";
import { AlertBanner } from "../ui/react/AlertBanner";
import { Button } from "../ui/react/Button";
import { CategoryPill } from "../ui/react/CategoryPill";
import { Icon } from "../ui/react/Icon";
import { ProductCard, type TileTone } from "../ui/react/ProductCard";
import { Swatch } from "../ui/react/Swatch";

export interface ExploreViewProps {
  initialProducts: ProductSummary[];
  initialCategories: Category[];
  initialCategoryId: string | null;
  initialTotal?: number | null;
  initialError?: boolean;
}

const TILE_TONES: TileTone[] = ["stone", "mint", "peach", "blush", "lavender"];
const COLLECTION_SLUGS = ["men", "women", "kids", "new-arrivals", "popular"];

function isLightHex(hex?: string | null): boolean {
  if (!hex) return false;
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (full.length !== 6) return false;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.78;
}

function formatUsd(amount: number): string {
  return `$${Math.round(amount)}`;
}

function toNumber(v: number | string | undefined): number | undefined {
  if (v == null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function displayPrice(p: ProductSummary): { price: string; originalPrice?: string } {
  if (p.fromPrice) return { price: `From ${p.price}` };
  if (p.maxPrice && p.maxPrice !== p.price) return { price: `${p.price} – ${p.maxPrice}` };
  return { price: p.price, originalPrice: p.compareAtPrice ?? undefined };
}

/**
 * Interactive Explore catalog island powered by wix-headless-kit's useShop().
 * Keeps category, price, color swatch, and search filters synced with URL params and PostHog.
 */
export function ExploreView({
  initialProducts,
  initialCategories,
  initialCategoryId,
  initialTotal = null,
  initialError = false,
}: ExploreViewProps) {
  // Normalize slug-based ?category=<slug> URLs (Header / Footer / Home links) into category GUIDs
  // before useShop()'s start() effect reads readUrlState().
  const normalizedUrlRef = useRef(false);
  if (typeof window !== "undefined" && !normalizedUrlRef.current) {
    normalizedUrlRef.current = true;
    try {
      const url = new URL(window.location.href);
      const rawCat = url.searchParams.get("category");
      if (rawCat) {
        const matched = initialCategories.find(
          (c) => c.id === rawCat || c.slug.toLowerCase() === rawCat.toLowerCase(),
        );
        if (matched && matched.id !== rawCat) {
          url.searchParams.set("category", matched.id);
          window.history.replaceState(null, "", url.toString());
        }
      }
    } catch {
      /* ignore malformed URLs */
    }
  }

  const shop = useShop({
    initialProducts,
    initialCategories,
    initialCategoryId,
    pageSize: 12,
    syncUrl: true,
  });

  const products = shop.products ?? [];
  const activeCategoryId = shop.activeCategoryId;
  const selectedChoiceIds = shop.selectedChoiceIds;
  const activeSearch = shop.filters.search ?? "";
  const minPriceFilter = toNumber(shop.filters.minPrice);
  const maxPriceFilter = toNumber(shop.filters.maxPrice);

  const [hasInteracted, setHasInteracted] = useState(false);
  const [draftQuery, setDraftQuery] = useState(activeSearch);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const boundsMin = Math.floor(shop.priceRange?.min ?? 0);
  const boundsMax = Math.ceil(shop.priceRange?.max ?? 300);
  const effectiveMin = minPriceFilter ?? boundsMin;
  const effectiveMax = maxPriceFilter ?? boundsMax;

  const [draftMin, setDraftMin] = useState(effectiveMin);
  const [draftMax, setDraftMax] = useState(effectiveMax);

  // Staged mobile bottom-sheet filter state
  const [sheetMin, setSheetMin] = useState(effectiveMin);
  const [sheetMax, setSheetMax] = useState(effectiveMax);
  const [sheetChoiceIds, setSheetChoiceIds] = useState<string[]>(selectedChoiceIds);

  const minRangeRef = useRef<HTMLInputElement | null>(null);
  const maxRangeRef = useRef<HTMLInputElement | null>(null);
  const filterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const viewedTrackedRef = useRef(false);

  useEffect(() => {
    setDraftQuery(activeSearch);
  }, [activeSearch]);

  useEffect(() => {
    const nextMin = Math.max(boundsMin, Math.min(effectiveMin, boundsMax));
    const nextMax = Math.min(boundsMax, Math.max(effectiveMax, nextMin));
    setDraftMin(nextMin);
    setDraftMax(nextMax);
  }, [boundsMin, boundsMax, effectiveMin, effectiveMax]);

  const categories = shop.categories.length > 0 ? shop.categories : initialCategories;

  const { allCategory, sportCategories, collectionCategories, allCount } = useMemo(() => {
    const allCat =
      categories.find((c) => c.slug === "all-products" || c.slug === "all-sneakers") ?? null;
    const sportsRoot = categories.find((c) => c.slug === "sports");
    const sports = sportsRoot
      ? categories
          .filter((c) => c.parentId === sportsRoot.id)
          .sort((a, b) => a.index - b.index || a.name.localeCompare(b.name))
      : [];
    const collections = COLLECTION_SLUGS.map((slug) =>
      categories.find((c) => c.slug === slug),
    ).filter((c): c is Category => Boolean(c));

    const fallbackSum = sports.reduce((sum, c) => sum + (c.productCount ?? 0), 0);
    const total =
      allCat?.productCount ?? (fallbackSum > 0 ? fallbackSum : initialTotal ?? products.length);

    return {
      allCategory: allCat,
      sportCategories: sports,
      collectionCategories: collections,
      allCount: total,
    };
  }, [categories, initialTotal, products.length]);

  const activeCategory = useMemo(
    () => (activeCategoryId ? categories.find((c) => c.id === activeCategoryId) ?? null : null),
    [categories, activeCategoryId],
  );
  const activeCategorySlug = activeCategory?.slug ?? "all";

  const colorFacet = useMemo(
    () => shop.facets.find((f) => f.isColor || f.name.toLowerCase() === "color") ?? null,
    [shop.facets],
  );

  const colorById = useMemo(() => {
    const map = new Map<string, FacetChoice>();
    for (const c of colorFacet?.choices ?? []) map.set(c.id, c);
    return map;
  }, [colorFacet]);

  const hasPriceFilter =
    (minPriceFilter != null && minPriceFilter > boundsMin) ||
    (maxPriceFilter != null && maxPriceFilter < boundsMax);
  const hasColorFilter = selectedChoiceIds.length > 0;
  const hasQuery = Boolean(activeSearch.trim());
  const activeFilterCount =
    (hasPriceFilter ? 1 : 0) + selectedChoiceIds.length + (hasQuery ? 1 : 0);

  // Track explore_viewed once after first client state settles.
  useEffect(() => {
    if (viewedTrackedRef.current || shop.loading) return;
    viewedTrackedRef.current = true;
    track("explore_viewed", {
      category_slug: activeCategorySlug,
      has_query: hasQuery,
      has_price_filter: hasPriceFilter,
      has_color_filter: hasColorFilter,
      result_count: shop.total ?? products.length,
    });
  }, [
    shop.loading,
    shop.total,
    products.length,
    activeCategorySlug,
    hasQuery,
    hasPriceFilter,
    hasColorFilter,
  ]);

  // Native change listener for desktop range sliders (commits on pointer/keyboard release, not per pixel).
  const latestDraftRef = useRef({ lo: draftMin, hi: draftMax });
  latestDraftRef.current = { lo: draftMin, hi: draftMax };

  const commitPriceRef = useRef<(lo: number, hi: number) => void>(() => {});
  commitPriceRef.current = (lo: number, hi: number) => {
    const minVal = lo <= boundsMin ? undefined : lo;
    const maxVal = hi >= boundsMax ? undefined : hi;
    setHasInteracted(true);
    shop.setFilters({ minPrice: minVal, maxPrice: maxVal });
    track("explore_filter_applied", {
      filter_type: "price",
      category_slug: activeCategorySlug,
      min_price: minVal ?? boundsMin,
      max_price: maxVal ?? boundsMax,
      has_query: hasQuery,
      query_length: activeSearch.trim().length,
    });
  };

  useEffect(() => {
    const minEl = minRangeRef.current;
    const maxEl = maxRangeRef.current;
    const onNativeChange = () => {
      const { lo, hi } = latestDraftRef.current;
      commitPriceRef.current(lo, hi);
    };
    minEl?.addEventListener("change", onNativeChange);
    maxEl?.addEventListener("change", onNativeChange);
    return () => {
      minEl?.removeEventListener("change", onNativeChange);
      maxEl?.removeEventListener("change", onNativeChange);
    };
  }, []);

  // Mobile sheet body scroll lock + Escape key + focus return.
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileFiltersOpen(false);
        requestAnimationFrame(() => filterTriggerRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileFiltersOpen]);

  const selectCategory = (cat: Category | null, surface: "sidebar" | "mobile_pills") => {
    setHasInteracted(true);
    shop.setActiveCategoryId(cat?.id ?? null);
    track("explore_category_selected", {
      category_id: cat?.id ?? allCategory?.id ?? "all",
      category_slug: cat?.slug ?? "all",
      category_name: cat?.name ?? "All Sneakers",
      product_count: cat?.productCount ?? allCount,
      surface,
    });
  };

  const toggleColorChoice = (choice: FacetChoice) => {
    setHasInteracted(true);
    shop.toggleChoice(choice.id);
    track("explore_filter_applied", {
      filter_type: "color",
      category_slug: activeCategorySlug,
      color_label: choice.name,
      has_query: hasQuery,
      query_length: activeSearch.trim().length,
    });
  };

  const applySearch = (raw: string) => {
    const trimmed = raw.trim();
    setHasInteracted(true);
    shop.setFilters({ search: trimmed || undefined });
    track("explore_filter_applied", {
      filter_type: "search",
      category_slug: activeCategorySlug,
      has_query: Boolean(trimmed),
      query_length: trimmed.length,
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applySearch(draftQuery);
  };

  const handleClearSearch = () => {
    setDraftQuery("");
    if (hasQuery) {
      applySearch("");
    }
  };

  const handleClearAll = () => {
    setHasInteracted(true);
    setDraftQuery("");
    shop.setActiveCategoryId(null);
    shop.clearFilters();
    track("explore_filter_applied", {
      filter_type: "clear_all",
      category_slug: "all",
      has_query: false,
      query_length: 0,
    });
  };

  const openMobileSheet = () => {
    setSheetMin(effectiveMin);
    setSheetMax(effectiveMax);
    setSheetChoiceIds(selectedChoiceIds);
    setMobileFiltersOpen(true);
  };

  const closeMobileSheet = () => {
    setMobileFiltersOpen(false);
    requestAnimationFrame(() => filterTriggerRef.current?.focus());
  };

  const applyMobileSheet = () => {
    setHasInteracted(true);
    const minVal = sheetMin <= boundsMin ? undefined : sheetMin;
    const maxVal = sheetMax >= boundsMax ? undefined : sheetMax;
    shop.setFilters({ minPrice: minVal, maxPrice: maxVal });

    // Sync color choices toggled inside the mobile sheet through shop.toggleChoice
    const changedChoiceIds = [
      ...sheetChoiceIds.filter((id) => !selectedChoiceIds.includes(id)),
      ...selectedChoiceIds.filter((id) => !sheetChoiceIds.includes(id)),
    ];
    for (const id of changedChoiceIds) {
      shop.toggleChoice(id);
    }

    if (minVal !== undefined || maxVal !== undefined) {
      track("explore_filter_applied", {
        filter_type: "price",
        category_slug: activeCategorySlug,
        min_price: minVal ?? boundsMin,
        max_price: maxVal ?? boundsMax,
        has_query: hasQuery,
        query_length: activeSearch.trim().length,
      });
    } else if (changedChoiceIds.length > 0) {
      const firstChoice = colorById.get(changedChoiceIds[0]);
      track("explore_filter_applied", {
        filter_type: "color",
        category_slug: activeCategorySlug,
        color_label: firstChoice?.name,
        has_query: hasQuery,
        query_length: activeSearch.trim().length,
      });
    }
    closeMobileSheet();
  };

  const handleGridClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest<HTMLElement>('[data-analytics-product="true"]');
    if (!anchor) return;
    track("product_clicked", {
      product_id: anchor.dataset.productId ?? "",
      product_slug: anchor.dataset.productSlug ?? "",
      product_name: anchor.dataset.productName ?? "",
      price: anchor.dataset.productPrice ?? "",
      section: "explore",
      position: Number(anchor.dataset.productPos ?? 0),
      trigger:
        (anchor.dataset.productTrigger as "card_image" | "card_title" | "quick_bag") ??
        "card_image",
    });
  };

  const span = Math.max(1, boundsMax - boundsMin);
  const desktopFillLeft = `${((draftMin - boundsMin) / span) * 100}%`;
  const desktopFillWidth = `${((draftMax - draftMin) / span) * 100}%`;
  const sheetFillLeft = `${((sheetMin - boundsMin) / span) * 100}%`;
  const sheetFillWidth = `${((sheetMax - sheetMin) / span) * 100}%`;

  const displayCount = hasQuery
    ? shop.hasMore
      ? `${products.length}+`
      : products.length
    : (shop.total ??
      (hasPriceFilter || hasColorFilter
        ? products.length
        : activeCategory?.productCount ?? products.length));

  const headingLabel = activeCategory
    ? `${displayCount} ${activeCategory.name.toUpperCase()} SNEAKERS`
    : `${displayCount} ALL SNEAKERS`;

  const showInitialError = initialError && products.length === 0 && !shop.loading;
  const showSkeleton = shop.loading && products.length === 0 && !shop.error;
  const showEmpty = !shop.loading && !shop.error && !showInitialError && products.length === 0;

  return (
    <div className="explore-shell">
      {/* Desktop Sidebar */}
      <aside className="explore-sidebar" aria-label="Catalog categories and filters">
        <div className="explore-sidebar-group">
          <h2 className="explore-sidebar-title">Sneakers</h2>
          <nav className="explore-sidebar-list" aria-label="Sneaker categories">
            <button
              type="button"
              onClick={() => selectCategory(null, "sidebar")}
              className={`kix-sidebar-link ${activeCategoryId === null ? "kix-sidebar-link--active" : ""}`}
              aria-current={activeCategoryId === null ? "page" : undefined}
            >
              <span>All Sneakers</span>
              <span className="kix-sidebar-count">({allCount})</span>
            </button>

            {sportCategories.map((cat) => {
              const active = activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategory(cat, "sidebar")}
                  className={`kix-sidebar-link ${active ? "kix-sidebar-link--active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <span>{cat.name}</span>
                  {cat.productCount != null && (
                    <span className="kix-sidebar-count">({cat.productCount})</span>
                  )}
                </button>
              );
            })}

            {collectionCategories.length > 0 && (
              <>
                <div className="explore-sidebar-divider" aria-hidden="true" />
                <div className="explore-sidebar-sublabel">Collections</div>
                {collectionCategories.map((cat) => {
                  const active = activeCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => selectCategory(cat, "sidebar")}
                      className={`kix-sidebar-link ${active ? "kix-sidebar-link--active" : ""}`}
                      aria-current={active ? "page" : undefined}
                    >
                      <span>{cat.name}</span>
                      {cat.productCount != null && (
                        <span className="kix-sidebar-count">({cat.productCount})</span>
                      )}
                    </button>
                  );
                })}
              </>
            )}
          </nav>
        </div>

        <div className="explore-sidebar-group">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <h2 className="font-[var(--font-display)] text-[16px] font-extrabold uppercase tracking-[0.04em] text-[#111111]">
              Filter
            </h2>
            {activeFilterCount > 0 && (
              <button type="button" onClick={handleClearAll} className="explore-clear-link">
                Reset
              </button>
            )}
          </div>

          <div className="explore-filter-block">
            <div className="explore-filter-label">Price</div>
            <div className="explore-price-readout">
              <span>{formatUsd(draftMin)}</span>
              <span>{formatUsd(draftMax)}</span>
            </div>
            <div className="kix-range" aria-label="Price range filter">
              <div className="kix-range-track">
                <div
                  className="kix-range-fill"
                  style={{ left: desktopFillLeft, width: desktopFillWidth }}
                />
              </div>
              <input
                ref={minRangeRef}
                type="range"
                min={boundsMin}
                max={boundsMax}
                value={draftMin}
                aria-label="Minimum price"
                onChange={(e) => setDraftMin(Math.min(Number(e.target.value), draftMax - 1))}
                className="kix-range-input"
              />
              <input
                ref={maxRangeRef}
                type="range"
                min={boundsMin}
                max={boundsMax}
                value={draftMax}
                aria-label="Maximum price"
                onChange={(e) => setDraftMax(Math.max(Number(e.target.value), draftMin + 1))}
                className="kix-range-input"
              />
            </div>
          </div>

          <div className="explore-filter-block">
            <div className="explore-filter-label">Color</div>
            {colorFacet && colorFacet.choices.length > 0 ? (
              <div className="explore-swatch-grid">
                {colorFacet.choices.map((choice) => (
                  <Swatch
                    key={choice.id}
                    color={choice.colorCode ?? "#111111"}
                    label={`${choice.name} (${choice.count})`}
                    bordered={isLightHex(choice.colorCode)}
                    selected={selectedChoiceIds.includes(choice.id)}
                    onClick={() => toggleColorChoice(choice)}
                    className="explore-swatch-item"
                  />
                ))}
              </div>
            ) : !shop.error ? (
              <div className="explore-swatch-grid" aria-hidden="true">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <span key={idx} className="explore-swatch-skeleton" />
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#6B7280] m-0">No color filters in this view.</p>
            )}
          </div>
        </div>
      </aside>

      {/* Main Catalog Area */}
      <div className="explore-main">
        {/* Mobile Category Pills + Filter Sheet Trigger */}
        <div className="explore-mobile-controls">
          <div className="explore-mobile-row">
            <div className="explore-mobile-pills" role="region" aria-label="Categories">
              <CategoryPill
                label={`All (${allCount})`}
                active={activeCategoryId === null}
                onClick={() => selectCategory(null, "mobile_pills")}
              />
              {[...sportCategories, ...collectionCategories].map((cat) => (
                <CategoryPill
                  key={cat.id}
                  label={cat.productCount != null ? `${cat.name} (${cat.productCount})` : cat.name}
                  active={activeCategoryId === cat.id}
                  onClick={() => selectCategory(cat, "mobile_pills")}
                />
              ))}
            </div>
            <button
              ref={filterTriggerRef}
              type="button"
              onClick={openMobileSheet}
              className="kix-btn kix-btn--secondary explore-mobile-filter-btn"
              aria-expanded={mobileFiltersOpen}
            >
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </button>
          </div>
        </div>

        {/* Heading + Search */}
        <div className="explore-header-bar">
          <h1 className="kix-display-headline explore-heading">{headingLabel}</h1>

          <form className="explore-search-form" onSubmit={handleSearchSubmit} role="search">
            <input
              type="search"
              value={draftQuery}
              onChange={(e) => setDraftQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search sneakers"
              className="explore-search-input"
            />
            {draftQuery.length > 0 && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="explore-search-clear"
              >
                <Icon name="close" size={14} />
              </button>
            )}
            <button type="submit" aria-label="Search sneakers" className="explore-search-submit">
              <Icon name="search" size={16} strokeWidth={2} />
            </button>
          </form>
        </div>

        {/* Active Filter Chips */}
        {(activeCategory || activeFilterCount > 0) && (
          <div className="explore-chips-row" aria-label="Active filters">
            {activeCategory && (
              <button
                type="button"
                onClick={() => selectCategory(null, "sidebar")}
                className="kix-filter-chip"
              >
                <span>{activeCategory.name}</span>
                <Icon name="close" size={12} />
              </button>
            )}

            {hasPriceFilter && (
              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  shop.setFilters({ minPrice: undefined, maxPrice: undefined });
                }}
                className="kix-filter-chip"
              >
                <span>
                  {formatUsd(minPriceFilter ?? boundsMin)} –{" "}
                  {formatUsd(maxPriceFilter ?? boundsMax)}
                </span>
                <Icon name="close" size={12} />
              </button>
            )}

            {selectedChoiceIds.map((id) => {
              const choice = colorById.get(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setHasInteracted(true);
                    shop.toggleChoice(id);
                  }}
                  className="kix-filter-chip"
                >
                  {choice?.colorCode && (
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full border border-[#D1D5DB]"
                      style={{ backgroundColor: choice.colorCode }}
                    />
                  )}
                  <span>{choice?.name ?? "Color"}</span>
                  <Icon name="close" size={12} />
                </button>
              );
            })}

            {hasQuery && (
              <button type="button" onClick={handleClearSearch} className="kix-filter-chip">
                <span>Search active</span>
                <Icon name="close" size={12} />
              </button>
            )}

            <button type="button" onClick={handleClearAll} className="explore-clear-link">
              Clear all
            </button>
          </div>
        )}

        {/* Error / Skeleton / Empty / Grid */}
        {(showInitialError || shop.error) && (
          <AlertBanner
            variant="error"
            message={
              shop.error ??
              "Could not load sneakers from the store right now. Please refresh or try again."
            }
          />
        )}

        {showSkeleton && (
          <div className="explore-grid" aria-label="Loading sneakers">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="explore-skeleton-card">
                <div className="explore-skeleton-tile" />
                <div className="explore-skeleton-line w-3/4" />
                <div className="explore-skeleton-line w-1/4" />
              </div>
            ))}
          </div>
        )}

        {showEmpty && (
          <div className="explore-empty">
            <h2 className="kix-display-headline text-[24px]">No sneakers match your filters</h2>
            <p className="text-[14px] text-[#6B7280] max-w-[360px]">
              Try clearing a price bound, color swatch, or search filter to browse all sneakers.
            </p>
            <Button variant="secondary" onClick={handleClearAll}>
              Reset filters
            </Button>
          </div>
        )}

        {products.length > 0 && (
          <div
            className={`explore-grid ${hasInteracted && shop.loading ? "explore-grid--loading" : ""}`}
            onClickCapture={handleGridClickCapture}
          >
            {products.map((product, idx) => {
              const pricing = displayPrice(product);
              const productHref = `/products/${encodeURIComponent(product.slug)}`;
              return (
                <ProductCard
                  key={product.id}
                  title={product.name}
                  price={pricing.price}
                  originalPrice={pricing.originalPrice}
                  imageSrc={product.imageUrl}
                  imageAlt={product.name}
                  imageSizes="(max-width: 640px) 46vw, (max-width: 1024px) 32vw, 24vw"
                  href={productHref}
                  quickAddHref={productHref}
                  tileTone={TILE_TONES[idx % TILE_TONES.length]}
                  fullBleed={true}
                  badgeText={product.ribbons[0] ?? undefined}
                  analytics={{
                    id: product.id,
                    slug: product.slug,
                    section: "explore",
                    position: idx + 1,
                  }}
                />
              );
            })}
          </div>
        )}

        {shop.hasMore && (
          <div className="explore-load-more">
            <Button
              variant="secondary"
              loading={shop.loadingMore}
              onClick={() => {
                setHasInteracted(true);
                shop.loadMore();
              }}
            >
              Load More
            </Button>
          </div>
        )}
      </div>

      {/* Mobile Bottom Sheet Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="explore-sheet-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMobileSheet();
          }}
        >
          <div
            className="explore-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="explore-sheet-title"
          >
            <div className="explore-sheet-head">
              <h2
                id="explore-sheet-title"
                className="font-[var(--font-display)] text-[18px] font-extrabold uppercase tracking-[0.04em]"
              >
                Filters
              </h2>
              <button
                type="button"
                onClick={closeMobileSheet}
                aria-label="Close filters"
                className="kix-icon-btn w-8 h-8"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="explore-sheet-body">
              <div className="explore-filter-block">
                <div className="explore-filter-label">Price</div>
                <div className="explore-price-readout">
                  <span>{formatUsd(sheetMin)}</span>
                  <span>{formatUsd(sheetMax)}</span>
                </div>
                <div className="kix-range" aria-label="Mobile price range filter">
                  <div className="kix-range-track">
                    <div
                      className="kix-range-fill"
                      style={{ left: sheetFillLeft, width: sheetFillWidth }}
                    />
                  </div>
                  <input
                    type="range"
                    min={boundsMin}
                    max={boundsMax}
                    value={sheetMin}
                    aria-label="Mobile minimum price"
                    onChange={(e) => setSheetMin(Math.min(Number(e.target.value), sheetMax - 1))}
                    className="kix-range-input"
                  />
                  <input
                    type="range"
                    min={boundsMin}
                    max={boundsMax}
                    value={sheetMax}
                    aria-label="Mobile maximum price"
                    onChange={(e) => setSheetMax(Math.max(Number(e.target.value), sheetMin + 1))}
                    className="kix-range-input"
                  />
                </div>
              </div>

              {colorFacet && colorFacet.choices.length > 0 && (
                <div className="explore-filter-block">
                  <div className="explore-filter-label">Color</div>
                  <div className="explore-swatch-grid">
                    {colorFacet.choices.map((choice) => {
                      const active = sheetChoiceIds.includes(choice.id);
                      return (
                        <Swatch
                          key={choice.id}
                          color={choice.colorCode ?? "#111111"}
                          label={`${choice.name} (${choice.count})`}
                          bordered={isLightHex(choice.colorCode)}
                          selected={active}
                          onClick={() =>
                            setSheetChoiceIds((prev) =>
                              prev.includes(choice.id)
                                ? prev.filter((id) => id !== choice.id)
                                : [...prev, choice.id],
                            )
                          }
                          className="explore-swatch-item"
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="explore-sheet-foot">
              <Button
                variant="secondary"
                className="flex-1 justify-center"
                onClick={() => {
                  setSheetMin(boundsMin);
                  setSheetMax(boundsMax);
                  setSheetChoiceIds([]);
                }}
              >
                Clear
              </Button>
              <Button variant="primary" className="flex-1 justify-center" onClick={applyMobileSheet}>
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
