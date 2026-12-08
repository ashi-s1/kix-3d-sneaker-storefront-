# 06 · Live Home Page (Wix Stores Data & PostHog Analytics)

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Switch the home page from placeholder data to real Wix data, following our data plan and the storefront part of the wix headless skill kit skill. The page should still match the attached design exactly (@/prompts/prompt-assets/wix-home.png). Track product and promotion clicks with the PostHog Instrument product analytics skill.

## Goal

Replace all placeholder catalog data on `/` (`src/pages/index.astro`) with live Wix Stores Catalog V3 and Categories V1 data fetched via `src/wix/storefront/catalog.ts` (Hero slides, 5 Sport category tiles, 3 New Arrivals, Limited Collection promo shoe, 4 Popular Right Now cards, and live header bag count via `useCart`), preserve exact visual parity with `wix-home.png` at 1440px and 390px with honest loading/empty/error states, and track product, promotion, and category clicks through a typed `track()` wrapper in `src/scripts/analytics.ts` backed by `src/components/posthog.astro` (pinned `defaults` + `$referrer` masking in `before_send`).

## Out of scope

- Building `/explore`, `/category/[slug]`, `/products/[slug]`, or `/cart` pages (handled in their own plans; Home links cleanly to those routes).
- Adding a PostHog server-side capture API or feature flag/experiment split (no experiments on Home yet).
- Inventing star ratings, review counts, shipping/return promises, or stock scarcity.
- Removing `public/images/unsplash/` (auth pages `/sign-in` and `/sign-up` still use `YxFXHNNVDko.jpg` and `PcI3V1VbbrU.jpg`) or running `npm run release` without user confirmation.

## Decisions

- Decision: Keep `src/pages/index.astro` SSR fetching under 8 Wix API sub-requests in two parallel batches (`Promise.all([fetchCategories(), fetchProducts({ limit: 12 })])`, then `Promise.all([fetchProductsByCategory(newArrivals), fetchProductsByCategory(popular)])`), because Wix server requests cap at 20 sub-requests and 1000 CPU-ms.
- Decision: Keep editorial copy (`eyebrow`, `subtitle`, `ctaLabel`, `HOME_MEMBER_PERKS`) in a dedicated `src/data/home.ts` module (with zero mock product arrays or image URLs) while sourcing every product name, price, slug, and photo from Wix Stores, matching `prompts/05-store-data-and-catalog.md`.
- Decision: Preserve `wix-home.png`'s card layout with the floating bag `IconButton` linking to `/products/${slug}` rather than mounting `QuickAdd`'s full-width `"Choose options"` button below the card, because `QuickAdd`'s inline text button alters the card design and the user required exact visual parity with `wix-home.png`.
- Decision: Wire `SiteHeader.tsx` to `useCart()` (`refresh()` on mount) so the bag icon renders a live `itemCount` badge when items are in the Wix cart.
- Decision: Pin `defaults: "2026-08-30"` (from installed `@posthog/types` `CONFIG_DEFAULTS_DATES`) and mask `$referrer` / `$referring_domain` (and strip any `email`/`search`/`query` PII keys) via `before_send` in `src/components/posthog.astro`, routing all custom events (`product_clicked`, `promotion_clicked`, `category_clicked`) through `src/scripts/analytics.ts` (`object_action` `snake_case`, non-blocking).
- Decision: Use Wix Media responsive image helpers (`imgSrc`, `imgSrcSet`, `imgAttrs`) from `src/wix/media.ts` across `HeroCarousel`, `CategoryTile`, `ProductCard`, and `PromoBanner` with graceful pastel placeholders when `imageUrl` is empty.

## Context

- `AGENTS.md` (backend 20 sub-request limit, `fetchCategories()` empty-result error detection, PostHog `src/scripts/analytics.ts`, `before_send` `$referrer` masking, dated `defaults`, no invented ratings/promises, 1440px/390px visual checks).
- `prompts/02-home-page.md` (existing layout, tokens, `.home-*` classes in `src/styles/site.css`).
- `prompts/05-store-data-and-catalog.md` (data architecture for `wix-home.png`: `Sports` children `Lifestyle`/`Running`/`Basketball`/`Skate`/`Training`, `new-arrivals`, `popular`, editorial hero/promo copy).
- `src/wix/storefront/catalog.ts`, `src/wix/storefront/types.ts`, `src/wix/media.ts`, `src/hooks/storefront/useCart.ts`.
- `src/components/posthog.astro`, `node_modules/@posthog/types/dist/posthog-config.d.ts` (`CONFIG_DEFAULTS_DATES`), PostHog Astro + JS config docs (`https://posthog.com/docs`).

## Approach

### 1. Storefront Data Fetching & Editorial Config (`src/data/home.ts`, `src/pages/index.astro`)
- Create `src/data/home.ts` holding typed editorial copy only:
  - `HERO_SLIDE_SPECS`: 4 ordered slide specs keyed by `slug` (`kix-court-1-retro`, `kix-pacer-2`, `kix-strap-high-lx`, `kix-summit-high`) with `eyebrow`, `subtitle`, `ctaLabel` (`"Shop Now"`).
  - `PROMO_BANNER_SPEC`: `{ productSlug: "kix-nightshift-high", eyebrow: "LIMITED COLLECTION", headline: "BUILT FOR WHAT'S NEXT", subtitle: "Icons, reimagined.", ctaLabel: "Explore", ctaHref: "/explore" }`.
  - `HOME_MEMBER_PERKS`: existing non-binding studio perks (`3D Studio Customizer`, `Saved Designs`, `Member Drops`).
  - Export `HeroSlide` and `PromoBannerData` interfaces (re-export from `src/data/home.ts`, updating `HeroCarousel.tsx` and `PromoBanner.astro` imports).
- In `src/pages/index.astro`:
  - Wrap SSR fetches in `try/catch` (`fetchError = true` if a request throws OR if `fetchCategories()` returns `[]` alongside empty products).
  - Batch 1: `Promise.all([fetchCategories(), fetchProducts({ limit: 12 })])`.
  - Resolve `sportsCat` (`slug === "sports"`), `sportCategories` (`parentId === sportsCat.id` sorted by `index`, sliced to 5), `newArrivalsCat` (`slug === "new-arrivals"`), `popularCat` (`slug === "popular"`).
  - Batch 2: `Promise.all([newArrivalsCat ? fetchProductsByCategory(newArrivalsCat.id, { limit: 3 }) : [], popularCat ? fetchProductsByCategory(popularCat.id, { limit: 4 }) : []])`.
  - Build `heroSlides` and `promoBanner` by matching product `slug` against the fetched Wix Stores products (using `ProductSummary.name`, `/products/${slug}`, and `imgSrc(product.imageUrl, 960, 960)`).
  - Render clear error banner (`AlertBanner`) when `fetchError` is true, and honest empty states if any section has 0 live items.

### 2. Responsive Wix Images, Price Formatting & Live Cart Badge (`CategoryTile`, `ProductCard`, `HeroCarousel`, `PromoBanner`, `SiteHeader`)
- Update `CategoryTile.astro`, `ProductCard.astro` / `react/ProductCard.tsx`, `HeroCarousel.tsx`, and `PromoBanner.astro` to accept/compute Wix Media `imgAttrs` / `srcSet` + `sizes` (with `loading="eager"` on hero slide 0) and handle empty `imageUrl` cleanly without `<img src="">`.
- Format `ProductCard` price display in `index.astro` per `ProductSummary` rules (`fromPrice` → `"From ${p.price}"`; `p.price !== p.maxPrice` → `"${p.price} – ${p.maxPrice}"`; else `p.price` + optional `compareAtPrice`) and pass `p.ribbons[0]` when present.
- Update `ProductCard` (`quickAddHref` prop) so the floating bag icon navigates to `/products/${product.slug}` (matching `wix-home.png` design) and carries data attributes for analytics.
- Update `SiteHeader.tsx` to read `useCart()` (`refresh()` in `useEffect`) and show a clean numeric badge on the bag icon when `itemCount > 0`.

### 3. PostHog Configuration & Typed Analytics (`src/components/posthog.astro`, `src/scripts/analytics.ts`)
- Update `src/components/posthog.astro`:
  - Add `defaults: "2026-08-30"`.
  - Add `before_send(event)` that masks `$referrer` and `$referring_domain` (`"[MASKED]"` when present) and strips any accidental PII keys (`email`, `search`, `query`).
- Create `src/scripts/analytics.ts`:
  - Define typed `AnalyticsEventMap`:
    - `product_clicked`: `{ product_id: string; product_slug: string; product_name: string; price: string; section: "new_arrivals" | "popular"; position: number; trigger: "card_image" | "card_title" | "quick_bag" }`
    - `promotion_clicked`: `{ promotion_id: string; promotion_name: string; placement: "hero_carousel" | "promo_banner"; slide_index?: number; product_slug?: string; target_url: string }`
    - `category_clicked`: `{ category_id: string; category_slug: string; category_name: string; position: number; placement: "home_categories" }`
  - Export `track<K extends keyof AnalyticsEventMap>(event: K, properties: AnalyticsEventMap[K]): void` wrapped in `try/catch`, calling `window.posthog?.capture(event, properties)` safely without throwing or blocking navigation.
- Wire `track("promotion_clicked", ...)` in `HeroCarousel.tsx` (on `Shop Now` click) and `PromoBanner.astro` (on `Explore` click), and wire `track("product_clicked", ...)` + `track("category_clicked", ...)` on Home tiles via clean `data-analytics-*` attributes + a tiny delegated click handler (so `CategoryTile` and `ProductCard` remain pure Astro/React primitives without analytics coupling).

## Steps

- [x] 1. Update `src/components/posthog.astro` (`defaults: "2026-08-30"`, `before_send` masking `$referrer` & PII) and create `src/scripts/analytics.ts` with typed `track()` catalog. (check: `npx tsc --noEmit` passes)
- [x] 2. Create `src/data/home.ts` (editorial copy only), update `HeroCarousel.tsx`, `PromoBanner.astro`, `CategoryTile.astro`, `ProductCard.astro` / `react/ProductCard.tsx`, and `SiteHeader.tsx` (responsive Wix Media `srcSet`/`sizes`, `quickAddHref`, live cart count badge, `promotion_clicked` on hero CTA). (check: `npx tsc --noEmit` passes)
- [x] 3. Wire `src/pages/index.astro` to live Wix Stores SSR calls (`fetchCategories`, `fetchProducts`, `fetchProductsByCategory`), error/empty states, price/ribbon rules, and delegated `product_clicked` / `promotion_clicked` / `category_clicked` tracking, tuning `src/styles/site.css` / `global.css` if Wix square product photos need framing adjustments. (check: `npx tsc --noEmit` and `npm run build` exit 0)
- [x] 4. Verify live on `http://localhost:4321/` at `1440px` and `390px`: screenshot full page, compare against `wix-home.png`, verify all Wix Media images load (`naturalWidth > 0`), test HeroCarousel + product/promo/category PostHog `track()` calls (inspecting `window.posthog` capture / queue), fix any visual differences, and repeat. (check: screenshots + `tsc --noEmit` + `npm run build` pass)

## Files

- Create: `src/data/home.ts`, `src/scripts/analytics.ts`
- Change: `src/components/posthog.astro`, `src/pages/index.astro`
- Change: `src/components/ui/react/HeroCarousel.tsx`, `src/components/ui/PromoBanner.astro`, `src/components/ui/CategoryTile.astro`, `src/components/ui/ProductCard.astro`, `src/components/ui/react/ProductCard.tsx`, `src/components/ui/react/SiteHeader.tsx`
- Possibly change (only if visual comparison at 1440px/390px needs image framing polish): `src/styles/site.css`, `src/styles/global.css`

## Acceptance criteria

- WHEN `/` is loaded THE SITE SHALL fetch categories, New Arrivals, Popular Right Now, and hero/promo sneaker data live from Wix Stores (`src/wix/storefront/catalog.ts`) within ≤ 8 server sub-requests and zero references to `src/data/mock.ts`.
- WHEN Wix Stores fails or returns empty categories/products THE SITE SHALL render a clear inline error banner (`AlertBanner`) or honest empty state without throwing during SSR.
- WHEN a shopper clicks a product card (`New Arrivals` or `Popular Right Now`), hero `Shop Now`, promo `Explore`, or a category tile on `/` THE SITE SHALL call `track()` in `src/scripts/analytics.ts` (`product_clicked`, `promotion_clicked`, `category_clicked`) with zero PII and without blocking navigation.
- WHEN `posthog.init` runs THE SITE SHALL pin `defaults: "2026-08-30"` and mask `$referrer` / `$referring_domain` in `before_send`.
- WHEN `/` is inspected at `1440px` and `390px` THE SITE SHALL match `wix-home.png` layout, typography, grids, and colors with all Wix Media images loaded (`naturalWidth > 0`) and zero horizontal overflow.

## Verification

- Run `npx tsc --noEmit` and `npm run build` and record exit 0 output.
- Open `http://localhost:4321/` in headless Edge CDP at `1440px` and `390px`, scroll full page, verify all images load from `static.wixstatic.com`, check zero horizontal overflow, verify `HeroCarousel` next/prev, verify `window.posthog` receives `product_clicked` and `promotion_clicked` events on clicks with `$referrer` masked, capture screenshots, and compare with `wix-home.png`.

## Risks and open questions

- **PostHog MCP not connected:** No PostHog MCP/plugin is installed in this workspace, so automated verification checks client-side `posthog.capture` calls and config in the browser; live PostHog project ingestion should also be checked by the user in their PostHog Activity tab.
- **Image crop/framing difference:** Wix Stores product photos are 1024×1024 square studio shots on pastel backgrounds, which differ slightly in aspect from the wide Unsplash photos used in Plan 02 inside `.home-hero-media` and `.home-promo-media`; Step 4 will inspect 1440px and 390px screenshots and tune `object-position` / framing if needed.
- **Target links:** `/explore` and `/products/[slug]` and `/cart` are not built yet until their own plans run.

## Result

- **What shipped:** Switched `src/pages/index.astro` from `src/data/mock.ts` to live Wix Stores Catalog V3 and Categories V1 data via `src/wix/storefront/catalog.ts` (`fetchCategories`, `fetchProducts`, `fetchProductsByCategory` in two parallel SSR batches ≤ 8 sub-requests, with `try/catch` + empty-result error banner and empty-collection states); created `src/data/home.ts` holding editorial copy and `buildHeroSlides` / `buildPromoBanner` helpers; updated `HeroCarousel.tsx`, `PromoBanner.astro`, `CategoryTile.astro`, `ProductCard.astro` / `react/ProductCard.tsx`, and `Button.tsx` (forwarding `onClick` on `href` links) to render responsive Wix Media `srcSet`/`sizes`, `quickAddHref` links, and pricing/ribbon DTO rules; wired `SiteHeader.tsx` to `useCart()` for a live header bag item count badge; updated `src/components/posthog.astro` (`defaults: "2026-08-30"`, `before_send` masking `$referrer` / `$referring_domain` and stripping `email`/`search`/`query`); and added `src/scripts/analytics.ts` with typed `track()` for `product_clicked`, `promotion_clicked`, and `category_clicked`.
- **Visual & functional adjustments during verification:**
  - `Button.tsx` previously omitted `onClick` when rendering `<a href={...}>`; forwarding `onClick` fixed `HeroCarousel` `promotion_clicked` tracking.
  - Increased `.home-hero-grid` / `.home-hero-media` to `490px` desktop (`290px` mobile) and `.home-promo-grid` / `.home-promo-media` to `360px` desktop (`290px` mobile) with `object-position` tuning in `src/styles/site.css` so square Wix Stores sneaker photos fit unclipped.
- **Verification:**
  - Headless Edge CDP on `http://localhost:4321/` at `1440px` and `390px` verified: `14/14` images loaded (`brokenImgs: []`) from `static.wixstatic.com`, `overflow: false` (`scrollWidth: 1425` at `1440px`, `390` at `390px`), `HeroCarousel` next/prev switching (`KIX COURT 1 RETRO` → `KIX PACER 2` → `KIX COURT 1 RETRO`), all 5 Sport categories in design order (`Lifestyle`, `Running`, `Basketball`, `Skate`, `Training`), 3 New Arrivals and 4 Popular Right Now sneakers in `USD`, PostHog `cfgDefaults: "2026-08-30"`, `before_send` masking `$referrer` & `$referring_domain`, and all 3 custom events (`promotion_clicked`, `category_clicked`, `product_clicked`) captured on clicks.
  - `npx tsc --noEmit` and `npm run build` exited `0` after the final edits.
- **One-pass prompt:** "Switch `src/pages/index.astro` from `mock.ts` to live Wix Stores data (`fetchCategories`, `fetchProducts`, `fetchProductsByCategory`) with `src/data/home.ts` editorial copy, responsive Wix Media images (`imgAttrs`/`imgSrcSet`), live header cart count via `useCart()`, error/empty states, exact `wix-home.png` layout at `1440px` and `390px`, `defaults: '2026-08-30'` + `$referrer`-masking `before_send` in `posthog.astro`, and typed `product_clicked` / `promotion_clicked` / `category_clicked` tracking via `src/scripts/analytics.ts`."
