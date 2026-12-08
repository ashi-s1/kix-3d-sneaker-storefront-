# 08 · Product Detail Page (`/products/[slug]`)

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Build the product page from the attached design using real Wix data from the storefront part of the wix headless kit skill. Include the photo gallery, color and size pickers, add to cart, the detail sections and the recommendations. Show the 3D button and the 3D View thumbnail but keep them disabled for now. Track product views and adds to cart with the PostHog instrument product analytics skill.

## Goal

Give shoppers a dedicated `/products/[slug]` page matching `wix-details.png` backed by live Wix Stores Catalog V3 (`fetchProductBySlug`, `fetchInventory`, `fetchCategories`, `fetchProductsByCategory`) and Wix eCommerce Cart V2 (`useProductDetail` + `useCart`), supporting gallery/thumbnail navigation with a lightbox zoom view, color-synced product images, size & optional `Design code` selection, live stock/add-to-cart gating with inline bag confirmation (`Checkout` + `View Bag`), `About This Product`, `Product Details`, `You Might Also Like` recommendations, dashboard-editable Wix SEO tags (`@wix/seo`), disabled `3D` button and `3D View` thumbnail placeholders for the upcoming 3D customizer, and PostHog `product_viewed`, `product_added_to_cart`, and `product_clicked` analytics.

## Out of scope

- Interactive 3D WebGL sneaker viewer or `ProductModels` / `SavedDesigns` Wix CMS collections (explicitly kept disabled here; handled in the upcoming 3D customizer plan).
- Dedicated `/cart` page or mounting `CartDrawer` (handled in the cart page plan; PDP confirms additions inline with live bag badge + `Checkout` / `View Bag` actions).
- Fabricating customer reviews, star ratings, wishlist persistence, Size Guide measurements, Style/Origin codes, or shipping/return promises (`AGENTS.md` + `prompts/05-store-data-and-catalog.md`).
- Running `npm run release` without explicit user confirmation.

## Decisions

- Decision: Install `@wix/seo` (`^1.0.118`) and wire `wixMetadata`, `loadSEOTagsServiceConfig`, and `<SEO.Tags slot="seo-tags" />` in [src/pages/products/[slug].astro](file:///d:/Kix/kix/src/pages/products/[slug].astro) and [src/layouts/Layout.astro](file:///d:/Kix/kix/src/layouts/Layout.astro) (user-approved in question panel A1) so merchant dashboard SEO metadata works identically to `wix-headless-kit`'s PDP skeleton.
- Decision: Show an inline `"Added to cart"` confirmation panel with selected variant summary, `Checkout` button (`useCart().checkout()`), and `View Bag` (`/cart`) link right below the CTA when `add()` succeeds (user-approved A2), because `/cart` is not yet built and `SiteHeader` shows the live bag count badge.
- Decision: Omit customer reviews, star ratings, shipping/return promise strip, `Size Guide`, `Style`/`Origin`, and wishlist heart button (`AGENTS.md` + user-approved A3), while rendering real Wix Stores `descriptionHtml`, parsed `Features`/`Materials`/`Care` `infoSections`, live `Colorway` + resolved `SKU` rows, and optional `Design code` text modifier input (max 20 chars).
- Decision: Render all live `gallery` photos from Wix Stores (2 colorway photos per sneaker) as interactive thumbnails plus one disabled `3D View` thumbnail and the disabled `+ 3D` gallery button (`title="3D customizer coming soon"`), never duplicating photos to fake extra camera angles.
- Decision: Build custom [src/components/storefront/ProductDetailView.tsx](file:///d:/Kix/kix/src/components/storefront/ProductDetailView.tsx) over `useProductDetail()` + existing design-system UI primitives (`Swatch`, `SizePill`, `QuantityStepper`, `Button`, `Badge`, `AlertBanner`, `ProductCard`, `Icon`) rather than mounting the unstyled `OptionPicker.tsx` template directly, keeping 1:1 visual parity with `wix-details.png` while preserving 100% of `useProductDetail()` variant resolution, inventory enrichment, preorder, and notify-me logic.
- Decision: Track `product_viewed`, `product_added_to_cart` (`has_design_code: boolean`, never raw typed `Design code` text), and `product_clicked` (`section: "recommendations"`) via `track()` in [src/scripts/analytics.ts](file:///d:/Kix/kix/src/scripts/analytics.ts).

## Context

- `AGENTS.md`: Docs first, `@wix/astro` ambient auth, `< 20` backend sub-requests per SSR load, no invented reviews/stock/delivery promises, no raw user-typed strings in PostHog, ask before dependency install, `npx tsc --noEmit` + `npm run build`, 1440px & 390px visual checks.
- Design reference: [kix-assets/prompt-assets/wix-details.png](file:///d:/Kix/kix/kix-assets/prompt-assets/wix-details.png) (two-column gallery/thumb rail + buy box, disabled `3D` button & `3D View` thumbnail, swatches + 5-col size grid, `About This Product` split, `Product Details` key-value table, `You Might Also Like` 4-col grid).
- Storefront contracts & existing modules:
  - [node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/INSTRUCTIONS.md](file:///d:/Kix/kix/node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/INSTRUCTIONS.md) (PDP SEO skeleton + `useProductDetail` contract).
  - [src/wix/storefront/product-detail-store.ts](file:///d:/Kix/kix/src/wix/storefront/product-detail-store.ts), [src/hooks/storefront/useProductDetail.ts](file:///d:/Kix/kix/src/hooks/storefront/useProductDetail.ts), [src/hooks/storefront/useCart.ts](file:///d:/Kix/kix/src/hooks/storefront/useCart.ts), [src/wix/storefront/catalog.ts](file:///d:/Kix/kix/src/wix/storefront/catalog.ts), [src/wix/storefront/types.ts](file:///d:/Kix/kix/src/wix/storefront/types.ts), [src/wix/media.ts](file:///d:/Kix/kix/src/wix/media.ts).
  - [prompts/05-store-data-and-catalog.md](file:///d:/Kix/kix/prompts/05-store-data-and-catalog.md) (Catalog V3 DTOs & gap inventory).

## Approach

### 1. Dependencies, SEO Layout, Icons & Analytics
- Install `@wix/seo` (`npm install @wix/seo --ignore-scripts --no-audit --no-fund`).
- Update `src/layouts/Layout.astro` to accept optional `description?: string`, render `<slot name="seo-tags" />`, and guard `<title>`/`<meta name="description">` with `!Astro.slots.has("seo-tags")` so `<SEO.Tags />` owns the tag cleanly on item pages.
- Extend `src/components/ui/react/Icon.tsx` with `maximize` (`Maximize2`) and `box` (`Box`) Lucide icons for the fullscreen gallery trigger and disabled `3D` button / `3D View` thumbnail.
- Extend `src/scripts/analytics.ts` and `ProductCard.tsx`:
  - Add `"recommendations"` to `ProductClickSection`.
  - Add `product_viewed`: `{ product_id, product_slug, product_name, price, category_slug, colorway_count, size_count }`.
  - Add `product_added_to_cart`: `{ product_id, product_slug, product_name, variant_id, color_name, size_name, price, quantity, has_design_code }`.

### 2. Styling (`src/styles/site.css` & `src/styles/global.css`)
- Reuse existing `.kix-swatch`, `.kix-size-pill`, `.kix-stepper`, `.kix-badge`, `.kix-thumb-item`, `.kix-btn`, `.kix-product-card` in `src/styles/global.css`, adding `.kix-thumb-item--disabled` and `.kix-3d-trigger` (disabled pill state) styles.
- Add `.pdp-*` layout rules in `src/styles/site.css`:
  - `1440px` shell (`padding: 32px 48px 88px`): 2-column hero split (`minmax(0, 1.15fr)` gallery + `minmax(0, 1fr)` buy box, `gap: 48px`).
  - Gallery rail: vertical `72px` thumbnail stack on left of the `1:1` primary stage on desktop (`flex-direction: row` bottom strip on `< 768px`), primary image constrained to `max-height: 44vh` on `< 768px` so title, price, swatches, and `Add to Cart` stay above the fold.
  - Overlay controls inside primary stage: top-right fullscreen zoom button, left/right `<` / `>` carousel buttons, bottom-center disabled `3D` button (`pointer-events: none` / `disabled`).
  - `About This Product`: hairline-separated 2-column editorial split (`About This Product` copy left, 4 `Features` rows with Lucide icons right).
  - `Product Details`: 2-column split (key-value table for `Colorway`, `Materials`, `Product Care`, and resolved `SKU` left; `Design code` personalization + Wix Checkout shipping note right).
  - `You Might Also Like`: 4-column recommendation grid (`repeat(4, minmax(0, 1fr))` desktop, `2` columns `< 900px`).

### 3. PDP Route & Island (`src/pages/products/[slug].astro`, `src/components/storefront/ProductDetailView.tsx`)
- In `src/pages/products/[slug].astro`:
  - Export required `wixMetadata` (`WIX_APPS.checkoutAndOrders.productPageMetadata`).
  - Read `slug = Astro.params.slug!` and `pageUrl` via `x-wix-forwarded-url` fallback.
  - Fetch in parallel inside `try/catch`: `fetchProductBySlug(slug)`, `loadSEOTagsServiceConfig(...)`, `fetchCategories()` (to derive clean category labels/slugs and primary category for recommendations). Returns `404` when `!product`.
  - Fetch up to 4 related `ProductSummary` recommendations via `fetchProductsByCategory` (excluding `product.id`, topped up from `fetchProducts({ limit: 6 })` if fewer than 4 in the primary category), keeping total server sub-requests well below 10.
  - Pass `initial={product}`, `categoryLabels`, and `recommendations` to `<ProductDetailView client:load ... />`.
- In `ProductDetailView.tsx`:
  - Drive all selection, variant resolution, inventory updates, modifiers, preorder, notify-me, and cart additions through `useProductDetail({ initial })` and checkout trigger through `useCart().checkout()`.
  - Keep active gallery photo synced: picking a color sets active display image via `d.imageUrl`; clicking a thumbnail or `<` / `>` switches the viewed gallery photo explicitly until the next color pick; fullscreen button opens a keyboard-accessible lightbox (`Escape` / scrim / `X` closes).
  - Render `Color: <Selected or Choose color>`, 5-column `Size` pill grid, optional `Design code` text input (`maxLength={m.maxChars ?? 20}`), `QuantityStepper`, `Add to Cart` button gated by `d.canAdd` + `d.blockedReason` guidance, and inline `Added to cart` confirmation card (`Checkout` button + `View Bag` link) on success.
  - Render `About This Product`, `Product Details`, and `You Might Also Like` (`ProductCard` links with `track("product_clicked", { section: "recommendations", ... })`).

## Steps

- [x] 1. Install `@wix/seo`, update `src/layouts/Layout.astro` with `description` + `<slot name="seo-tags" />`, add `maximize` & `box` icons to `src/components/ui/react/Icon.tsx`, and extend `src/scripts/analytics.ts` + `ProductCard.tsx` with `product_viewed`, `product_added_to_cart`, and `"recommendations"`. (check: `npx tsc --noEmit` passes)
- [x] 2. Add `.kix-thumb-item--disabled` / `.kix-3d-trigger` primitive styles to `src/styles/global.css` and `.pdp-*` responsive layout styles to `src/styles/site.css`. (check: `npx tsc --noEmit` passes)
- [x] 3. Build `src/components/storefront/ProductDetailView.tsx` and `src/pages/products/[slug].astro` (Wix SEO metadata, live `useProductDetail` gallery/swatches/sizes/`Design code`/add-to-cart, disabled `3D` button & `3D View` thumbnail, inline added-to-cart bar, `About This Product`, `Product Details`, `You Might Also Like`, and PostHog tracking). (check: `npx tsc --noEmit` and `npm run build` exit 0)
- [x] 4. Verify live on `http://localhost:4321/products/kix-court-1-retro` at `1440px` and `390px`: check real gallery + disabled `3D` button/`3D View` thumbnail, colorway photo switching, size picker enabling `Add to Cart`, optional `Design code`, real Wix cart add updating header badge + showing inline confirmation, `About This Product`, `Product Details`, `You Might Also Like` cards, `404` on unknown slug, PostHog events (`product_viewed`, `product_added_to_cart` without raw `Design code` text, `product_clicked`), compare screenshots against `wix-details.png`, fix any visual differences, and run final `npx tsc --noEmit` + `npm run build`. (check: screenshots + `tsc --noEmit` + `npm run build` pass)

## Files

- Create: `src/components/storefront/ProductDetailView.tsx`, `src/pages/products/[slug].astro`
- Change: `package.json`, `package-lock.json`, `src/layouts/Layout.astro`, `src/components/ui/react/Icon.tsx`, `src/components/ui/react/ProductCard.tsx`, `src/scripts/analytics.ts`, `src/styles/global.css`, `src/styles/site.css`

## Acceptance criteria

- WHEN `/products/kix-court-1-retro` (or any seeded sneaker slug) opens THE SITE SHALL render live Wix Stores product data (photos, description, colors, sizes, `Design code` modifier, `Features`/`Materials`/`Care`, SKU, category labels, and 4 sibling recommendations) alongside `@wix/seo` tags, and return HTTP 404 for unknown slugs.
- WHEN a shopper clicks a color swatch THE SITE SHALL swap the main product photo (`d.imageUrl`), update the `Color:` label, and filter unavailable option combinations via `useProductDetail()`.
- WHEN a shopper views the gallery and thumbnail rail THE SITE SHALL display the `3D` button and `3D View` thumbnail clearly visible in a disabled state (`disabled`, non-interactive) matching `wix-details.png`.
- WHEN a shopper picks color and size and clicks `Add to Cart` THE SITE SHALL add the resolved variant (+ optional `Design code`) to the Wix cart, update the header bag count badge, show the inline confirmation panel with `Checkout` and `View Bag`, and fire `product_viewed` + `product_added_to_cart` via `track()` without leaking raw typed text.
- WHEN viewed at `1440px` and `390px` THE SITE SHALL show image, title, price, first swatch, and `Add to Cart` above the fold on mobile, pass zero horizontal overflow and zero broken images, and pass `npx tsc --noEmit` + `npm run build`.

## Verification

- Run `npx tsc --noEmit` and `npm run build` after the final edit and record exit `0` output.
- Verify live in headless Edge CDP at `1440×900` and `390×844` on `/products/kix-court-1-retro` and `/products/non-existent-slug` (`404`): inspect captured screenshots against `wix-details.png`, verify live `addLine` cart addition (`itemCount` increment + inline confirmation), and inspect `window.posthog.capture` events (`product_viewed`, `product_added_to_cart`, `product_clicked`).

## Risks and open questions

- **No PostHog MCP connected:** Client-side events are verified via `window.posthog.capture` inspection in headless Edge CDP; live ingestion can be viewed in PostHog Activity.
- **`View Bag` link target (`/cart`):** `/cart` will be built in the next plan (`wix-cart.png`), while `Checkout` in the inline confirmation already redirects straight to Wix Hosted Checkout via `useCart().checkout()`.

## Result

Implemented `/products/[slug]` (`src/pages/products/[slug].astro`) and `ProductDetailView.tsx` using Wix Stores (`fetchProductBySlug`, `fetchCategories`, `fetchProductsByCategory`), `useProductDetail()`, `useCart()`, and `@wix/seo` (`wixMetadata`, `loadSEOTagsServiceConfig`, `<SEO.Tags slot="seo-tags" />` in `Layout.astro`).

What changed or stood out during implementation:
- Added `disabled` prop support on `Swatch.tsx` and `SizePill.tsx` plus `"maximize"`, `"box"`, and `"layers"` icons in `Icon.tsx`, and updated carousel arrow button variant to `IconButton variant="circle"`.
- Changed gallery thumbnails in `.pdp-thumbs` to `loading="eager"` after initial screenshot comparison showed secondary above-the-fold thumbnail waiting on lazy load.
- Verified live on `http://localhost:4321/products/kix-court-1-retro` and `/products/non-existent-sneaker-slug` (`404`): `1440px` and `390px` rendered cleanly with zero broken images (`7/7` loaded) and zero horizontal overflow; picking `Black / Sail` updated label + main gallery photo, picking `9.5` enabled `Add to Cart`, submitting with optional `Design code` added `1 × Kix Court 1 Retro (Black / Sail, Size 9.5)` to the Wix cart (`Shopping bag (1 items)` badge + inline `Checkout` / `View Bag (1)` confirmation), photo lightbox opened & closed on `Escape`, and PostHog captured `product_viewed`, `product_added_to_cart` (`has_design_code: true` with `0` leaked raw text), and `product_clicked` (`section: "recommendations"`). `npx tsc --noEmit` and `npm run build` exited `0`.
