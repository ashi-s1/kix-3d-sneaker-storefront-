# 07 · Explore Page (Categories, Price & Color Filters, Search, Shareable URL & PostHog)

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Build the explore page from the attached design using real Wix data from the storefont part of the wix headless kit skill. include the category list with counts,price and color filters,search and the product grid, and keep the chosen filters in the page adress so a filtered view can be shared. track browsing and filtering with the PostHog instrument product analytics skill

## Goal

Build `/explore` (`src/pages/explore.astro` + `src/components/storefront/ExploreView.tsx`) matching `wix-explore.png` at `1440px` and `390px`—with the left `SNEAKERS` category list and counts, `PRICE` dual-handle range slider, `COLOR` swatch grid, right-aligned `SEARCH` bar, active filter chips, and 3-column (2-column on phone) pastel product grid—powered by live Wix Stores data through `useShop()` (`src/hooks/storefront/useShop.ts` + `src/wix/storefront/shop-store.ts`) with shareable URL query state and PostHog browsing/filtering tracking (`src/scripts/analytics.ts`).

## Out of scope

- Building `/category/[slug]`, `/products/[slug]`, or `/cart` pages (handled in separate plans).
- Mounting the kit's unstyled `FilterPanel.tsx` or `QuickAdd.tsx` (`wix-explore.png` has a dedicated sidebar/search/tile layout).
- Inventing star ratings, review counts `(1,248)`, or the `FOOTBALL` category (absent from `.seed/kix-catalog/`).
- Rewriting `src/wix/storefront/shop-store.ts` internals or running `npm run release` without user confirmation.

## Decisions

- Decision: Build `ExploreView.tsx` on top of `useShop()` (`src/hooks/storefront/useShop.ts`) rather than mounting the kit's generic `FilterPanel.tsx`, because `wix-explore.png` specifies a custom `SNEAKERS` category-with-counts sidebar, `$min`–`$max` price slider, `COLOR` swatch grid, and `N <CATEGORY> SNEAKERS` + `SEARCH` header bar; `useShop()` still owns all Wix search, facet, cursor paging, and URL sync logic untouched.
- Decision: Normalize slug-based `?category=<slug>` links (used by `SiteHeader`, `SiteFooter`, and Home) to the matching category GUID in `explore.astro` SSR and via `history.replaceState` before `useShop().start()` runs, so both human-friendly slug links (`/explore?category=lifestyle`) and `shop-store.ts` shared filter URLs (`?category=<id>&min=...&max=...&q=...&choice=...`) work seamlessly without modifying `shop-store.ts`.
- Decision: Show `All Sneakers` plus the 5 `Sports` subcategories (`Lifestyle`, `Running`, `Basketball`, `Skate`, `Training` sorted by `index`) with live `productCount`s, followed by a compact `Collections` group (`Men`, `Women`, `Kids`, `New Arrivals`, `Popular`) so every navigation link from Header/Home maps to a highlighted category in the sidebar.
- Decision: On `390px` mobile, render a compact horizontal category pill bar + `Filters` button opening a bottom-sheet filter drawer (closing on scrim/Escape/Apply, locking body scroll, returning focus) so the product grid stays immediately visible above the fold.
- Decision: Keep `ProductCard` floating bag icons linking to `/products/${slug}` (matching `wix-explore.png` and Plan 06) and omit star ratings/review counts per `AGENTS.md`.
- Decision: Track `explore_viewed`, `explore_category_selected`, `explore_filter_applied` (for `price`, `color`, `search`, `clear`), and `product_clicked` (`section: "explore"`) through `src/scripts/analytics.ts`, strictly omitting raw typed `search` text (`has_query` + `query_length` only) per `AGENTS.md`.

## Context

- `AGENTS.md` (no rewritten `shop-store.ts`, range slider commit on native `change`, `fetchCategories()` empty-result error detection, `loading` SSR dim rule, no raw typed search terms in PostHog, no invented ratings, 1440px/390px checks).
- `kix-assets/prompt-assets/wix-explore.png` (attached Explore layout reference).
- `prompts/05-store-data-and-catalog.md` & `prompts/06-home-live-data.md` (catalog schema, `ProductCard`, `SiteHeader`, `SiteFooter`, `src/scripts/analytics.ts`).
- `src/wix/storefront/shop-store.ts`, `src/wix/storefront/catalog.ts`, `src/hooks/storefront/useShop.ts`, `src/wix/media.ts`.
- Live `fetchFacetData()` check: `Color` facet (24 choices with hex `colorCode`), `Size` facet (21 choices), `priceRange: { min: 69, max: 229 }`.

## Approach

### 1. Analytics Event Catalog (`src/scripts/analytics.ts`)
- Extend `HomeProductSection` (or `ProductClickSection`) to include `"explore"`.
- Add `explore_viewed`, `explore_category_selected`, and `explore_filter_applied` to `AnalyticsEventMap` in `src/scripts/analytics.ts` (never accepting raw search text—only `has_query: boolean` and `query_length: number`).

### 2. SSR Route (`src/pages/explore.astro`)
- Wrap SSR reads in `try/catch`:
  - Call `fetchCategories()` first (2 sub-requests) to resolve `?category=<slugOrId>` (if present) and detect empty-category failure.
  - Call `searchCatalog({ limit: 24, categoryId: matchedCategory?.id ?? null })` (2 sub-requests; total ≤ 4 sub-requests on SSR).
- Pass `initialProducts`, `initialCategories`, `initialCategoryId`, `initialTotal`, and `ssrError` to `<ExploreView client:load ... />` inside `Layout`, `SiteHeader`, `SiteFooter`.

### 3. Explore Island (`src/components/storefront/ExploreView.tsx`) & Layout Styles (`src/styles/site.css`, `src/styles/global.css`)
- **Pre-start URL slug normalization:** Before `useShop` mounts its `start()` effect, if `?category=<slug>` matches a category by `slug` in `initialCategories`, call `window.history.replaceState` to swap `<slug>` → `<id>` so `shop-store.ts` `readUrlState()` adopts the exact category.
- **Left Sidebar (`SNEAKERS` + `FILTER`):**
  - `SNEAKERS`: `All Sneakers` button (`setActiveCategoryId(null)`) + 5 `Sports` subcategories (`Lifestyle`, `Running`, `Basketball`, `Skate`, `Training` sorted by `index`) + `Collections` (`Men`, `Women`, `Kids`, `New Arrivals`, `Popular`), each showing `(c.productCount)` when non-null and active left border bar when selected.
  - `FILTER`:
    - `PRICE`: Dual-handle range slider bounded by `shop.priceRange` (`$min` – `$max` labels above track), using native `change` / `pointerUp` / `keyUp` commit (never per-step React `onChange` network calls; matching `FilterPanel.tsx` + `AGENTS.md`).
    - `COLOR`: Circular `Swatch` grid from `shop.facets.find(f => f.isColor)` (using `c.colorCode`, `aria-label={c.name}`, `title={c.name}`, `aria-pressed`, selected ring), calling `shop.toggleChoice(c.id)`.
- **Right Main Column:**
  - Header bar: Condensed uppercase heading (`{count} {CATEGORY} SNEAKERS` in `.kix-display-headline`) + `SEARCH` input + dark square magnifying-glass submit button (submitting via `shop.setFilters({ ...shop.filters, search })` + `track("explore_filter_applied", { filter_type: "search", ... })`, plus clear control).
  - Active filter chips row (`Price`, selected `Color` swatches/names, `Search` query chip, `Clear all`) when `shop.hasActiveFilters`.
  - States: `ssrError` / `shop.error` (`AlertBanner` + `Retry` button); `products === null` (6 skeleton tiles); `loading && products !== null` (`opacity-60` dim + `aria-busy="true"` only after initial mount hydration, never during SSR); `products.length === 0` (honest empty / no-matches state with `Clear filters`); `hasMore` (`Load More` button).
  - 3-column desktop / 2-column mobile product grid using `ProductCard` (`fullBleed`, pastel tones, `imgAttrs` sizes, `quickAddHref`, `analytics` with `section: "explore"`).
- **Mobile Filter Bottom Sheet (`< 768px`):**
  - Horizontal scrollable `CategoryPill` row + `Filters` button with active count badge.
  - Root-level sheet overlay locking body scroll, closing on Escape/scrim/Apply, returning focus on close.

## Steps

- [x] 1. Extend `src/scripts/analytics.ts` with `explore_viewed`, `explore_category_selected`, `explore_filter_applied`, and `"explore"` on `product_clicked` (without raw search text). (check: `npx tsc --noEmit` passes)
- [x] 2. Add `.explore-*` layout classes and range-slider / filter-sidebar primitive styles to `src/styles/site.css` and `src/styles/global.css`. (check: `npx tsc --noEmit` passes)
- [x] 3. Build `src/components/storefront/ExploreView.tsx` (category sidebar + counts, price slider, color swatches, search bar, active chips, 3-col/2-col grid, mobile filter sheet, loading/empty/error states, URL slug normalization, PostHog events) and `src/pages/explore.astro`. (check: `npx tsc --noEmit` and `npm run build` exit 0)
- [x] 4. Verify live on `http://localhost:4321/explore` at `1440px` and `390px`: test category switching + counts, price slider, color swatch filter, search, shareable URL reload restoring filters, PostHog events (`explore_viewed`, `explore_category_selected`, `explore_filter_applied`, `product_clicked` with zero raw search text), full-page screenshots compared with `wix-explore.png`, fix any visual differences, and repeat. (check: screenshots + `tsc --noEmit` + `npm run build` pass)

## Files

- Create: `src/components/storefront/ExploreView.tsx`, `src/pages/explore.astro`
- Change: `src/scripts/analytics.ts`, `src/components/ui/react/ProductCard.tsx`, `src/styles/global.css`, `src/styles/site.css`

## Acceptance criteria

- WHEN `/explore` loads THE SITE SHALL render live Wix Stores categories with counts, price bounds (`$69`–`$229`), 24 color swatches, search bar, and all 12 Kix sneakers matching `wix-explore.png` without fake star ratings.
- WHEN a shopper selects a category, adjusts the price slider, toggles color swatches, or searches THE SITE SHALL filter via `useShop()`, update the browser URL query string (`?category=...&min=...&max=...&choice=...&q=...`), and restore the exact filtered results when that URL is reloaded or shared.
- WHEN `/explore?category=lifestyle` (or `men`, `women`, `kids`, `new-arrivals`, `popular`) is opened from Home or Header THE SITE SHALL select and display that category immediately.
- WHEN browsing, filtering, searching, or clicking products on `/explore` THE SITE SHALL fire typed PostHog events via `track()` without ever sending raw typed search terms.
- WHEN `/explore` is viewed at `1440px` and `390px` THE SITE SHALL render with zero broken images, clean mobile filter sheet, and zero horizontal overflow, and `npx tsc --noEmit` + `npm run build` SHALL exit 0.

## Verification

- Run `npx tsc --noEmit` and `npm run build` and record exit 0 output.
- Open `http://localhost:4321/explore` in headless Edge CDP at `1440px` and `390px`, verify initial load, category click + URL update, price & color filter + URL reload persistence, search + PostHog payload check (confirming no typed query text in `explore_filter_applied`), zero broken images, zero overflow, and compare full-page screenshots with `wix-explore.png`.

## Risks and open questions

- **No PostHog MCP connected:** Client-side PostHog `capture` calls are verified via CDP `window.posthog.capture` inspection; live project ingestion can be checked in PostHog Activity.
- **24 color swatches in Wix Stores:** Each of the 12 Kix sneakers has 2 unique colorway names (24 distinct swatch choices in `Color` facet). We render all live choices in a tidy 5-column swatch grid matching `wix-explore.png` with tooltips (`title` + `aria-label`) showing each colorway name.

## Result

Implemented `/explore` in `src/pages/explore.astro` and `src/components/storefront/ExploreView.tsx` using Wix Stores data via `fetchCategories`, `searchCatalog`, and `useShop()` with `syncUrl: true`, plus `.explore-*` layout and filter control styling in `src/styles/site.css` and `src/styles/global.css`.

What changed compared with the draft plan:
- Fixed mobile filter bar compression where `.kix-btn { width: 100% }` squeezed `.explore-mobile-pills` at `390px`; added `flex: 1 1 auto; min-width: 0` on `.explore-mobile-pills`, `flex-shrink: 0; white-space: nowrap` on `.kix-cat-pill`, and `width: auto` on `.explore-mobile-filter-btn`.
- `catalog.ts` `countProducts({ filter })` does not apply `query.search`, so `ExploreView.tsx` uses `products.length` (or `${products.length}+` if `hasMore`) for the heading count whenever a search query is active.
- Extended `FacetChoice` labels/names accurately (`choice.name`), `ProductSummary` formatting (`displayPrice`), and added swatch skeleton circles while initial facets load.

Verification (`npx tsc --noEmit`, `npm run build`, and headless Edge CDP at `1440px` and `390px` on `http://localhost:4321/explore`): all 12 products render with `static.wixstatic.com` images (`0` broken), category switching (`Lifestyle (4)` -> `4 LIFESTYLE SNEAKERS`), price range (`$69`–`$140`), color swatch (`Cloud White`), search (`High` -> `4`), shareable URL reload (`?q=High` and slug `?category=men` -> `6 MEN SNEAKERS`), mobile filter drawer + Escape key, and PostHog capture (`explore_viewed`, `explore_category_selected`, `explore_filter_applied` with `rawTextLeakedCount: 0`, `product_clicked`) all passed.
