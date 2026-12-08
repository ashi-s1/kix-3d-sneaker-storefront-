# 05 · Page Data Architecture, Store Catalog Seed & Storefront Data Layer

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Plan the data behind all of our page designs, which I've attached, and show which parts come from Wix Stores, Wix CMS or Wix Members. Point out anything that has no data source yet. Then set up our store from the Kix catalog I've unzipped into the .seed folder, following its README but leaving the 3D models for later, and add the store data layer using the storefront part of the wix headless kit skill.

## Goal

Define the complete data architecture across all 7 Kix designs (`wix-design-system`, `wix-home`, `wix-explore`, `wix-details`, `wix-cart`, `wix-sign-in`, `wix-sign-up`), seed the Wix Stores Catalog V3 and nested Categories V1 tree on site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e` from `.seed/kix-catalog/` (12 sneakers, 24 colorway photos, 11 categories with 5 sport images, `Design code` modifier, unique per-product `infoSections`, leaving 3D models for a later plan), and deploy the `wix-headless-kit` storefront data layer and React hooks (`src/wix/storefront/*`, `src/hooks/storefront/*`, `src/wix/media.ts`, `src/wix/money.ts`) ready for page wiring.

## Out of scope

- Uploading `model.glb` files or creating the `ProductModels` / `SavedDesigns` Wix CMS collections (explicitly deferred to a later 3D customizer plan).
- Rewiring `src/pages/index.astro` or building `/explore`, `/category/[slug]`, `/products/[slug]`, or `/cart` UI pages (those will follow in separate feature plans on top of this data layer and seeded catalog).
- Copying the kit's unstyled `components/storefront/*` or overwriting `src/layouts/Layout.astro` / `src/styles/global.css` / `src/wix/config.ts`.
- Inventing reviews, ratings, stock counts, SKUs, or shipping/return promises.
- Running `npm run release` without explicit user approval.

## Page Data Architecture (All 7 Designs)

### Summary by Wix Backend Service

- **Wix Stores (Catalog V3 + Categories V1 + Inventory V3) & Wix eCom (Cart V2 + Redirects):** Products, variants (Color × Size), prices/compare-at prices, automatic discounts, ribbons, gallery & per-color linked photos, `Design code` free-text modifier, `Features`/`Materials`/`Care` info sections, nested category hierarchy & product counts, server-side search/sort/facets/price bounds, live cart lines, coupons, order notes, and Wix Hosted Checkout.
- **Wix Members & `@wix/astro` / `@wix/identity`:** Auth state (`loggedIn`, `loading`, `member`), email/password sign-in & sign-up with reCAPTCHA Enterprise, email verification, password recovery email, Google OAuth, header `MemberMenu`, and `/account` profile read/update. (Already wired in Plan 04.)
- **Wix CMS (Planned for Later):** `ProductModels` (keyed by product ID: `modelUrl`, `parts`, `colorPresets` for 3D recoloring) and member-owned `SavedDesigns` (`_owner` = member ID, saved colorway JSON + design code).
- **No Data Source Yet (Gaps in Designs):**
  1. **Customer reviews & star ratings** (card stars, `(1,248)` counts, PDP `4.5 out of 5`, review cards, `Write a Review`).
  2. **Wishlist / favorite heart button** (PDP heart icon; no built-in wishlist in `wix-headless-kit`).
  3. **Editorial marketing slots** (Home 4-slide hero copy, mid-page Limited Collection banner copy/slides, Auth split-panel editorial copy/images).
  4. **Shipping, returns & member perk promises** (Home `Members Get More` free shipping/returns/early access, PDP trust strip & `Shipping & Returns`, Cart `Free Shipping on all orders over $50`, Cart `Shipping: FREE` line — shipping resolves at Wix Hosted Checkout, never in cart).
  5. **Express checkout button (`shop Pay` on Cart)** (payment methods render inside Wix Hosted Checkout, not headless cart).
  6. **PDP extra product metadata** (`Style`, `Origin`, `SKU` rows in `Product Details`, `Fit & Sizing` text, `Size Guide` modal content, per-feature icon mapping, 6 angle thumbnails like `Side/Front/Back/Top/Bottom` — `.seed/kix-catalog` has 1 photo per colorway and no SKU/Style/Origin).
  7. **Footer newsletter signup** (requires Wix CRM Contacts / Wix Forms later).
  8. **Explore `FOOTBALL` category & `16% OFF` / `Sale` prices** (Kix catalog has `Lifestyle`, `Running`, `Basketball`, `Skate`, `Training` under `Sports`, plus `Men`, `Women`, `Kids`, `New Arrivals`, `Popular`; none of the 12 seeded products currently have a `compareAtPrice` discount or `Football` category).
  9. **Legal pages (`/terms`, `/privacy`)** linked from Sign Up checkbox.

### Page-by-Page Breakdown

| Page / Design | UI Element | Source | Notes / Gaps |
|---|---|---|---|
| **Design System** (`wix-design-system.png`) | Nav (`MEN`, `WOMEN`, `KIDS`, `CUSTOMIZE`, `MEMBERSHIP`) | Wix Stores Categories + Wix CMS + Wix Members | `CUSTOMIZE` maps to products with `ProductModels` CMS rows (later) & `Design code` modifier; `MEMBERSHIP` → `/account`. |
| | Bag icon badge & Account icon | Wix eCom Cart V2 + Wix Members | `useCart().itemCount`; `MemberMenu` via `useMember()`. |
| | Category pills (`All`, `Running`, …) | Wix Stores Categories V1 | `Sports` subcategories (`fetchCategories()`). |
| | Product Card (image, title, price, struck price, ribbons, swatches, quick-add) | Wix Stores Catalog V3 + eCom Cart V2 | `ProductSummary`; `CUSTOMIZABLE` badge can pair with `ProductModels` CMS later. |
| | Card star ratings | **No data source yet** | Omit until a Reviews CMS/app exists (`AGENTS.md`). |
| | Thumbnails (`Side`–`Bottom` vs `3D View`) | Wix Stores + Wix CMS (`ProductModels`) | Seed has 1 photo per colorway (2 total); `3D View` uses `ProductModels` later. |
| | Badges (`IN STOCK`, `16% OFF`, `NEW RELEASE`, `BESTSELLER`, `LIMITED`) | Wix Stores Inventory V3 + Catalog V3 | `availability`, `ribbons`, and `compareAtPrice`; no sale prices or ribbons in `.seed/kix-catalog` yet. |
| **Home** (`wix-home.png`) | Hero Carousel (4 slides: shoe, link, eyebrow, headline, subtitle) | Wix Stores + **No data source yet** (editorial copy) | Product/photo from Wix Stores; marketing copy from curated config or future Wix CMS `HomeBanners`. |
| | Shop by Category (5 tiles) | Wix Stores Categories V1 | `Sports` children (`Lifestyle`, `Running`, `Basketball`, `Skate`, `Training`) with uploaded category PNGs. |
| | New Arrivals (3 cards) | Wix Stores Catalog V3 | Category `new-arrivals` (`kix-court-1-retro`, `kix-strap-high-lx`, `kix-summit-high`). Star ratings have no source. |
| | Limited Collection banner | Wix Stores + **No data source yet** | Shoe from Wix Stores; headline/subtitle/dots are editorial config or future CMS. |
| | Popular Right Now (4 cards) | Wix Stores Catalog V3 | Category `popular` (`kix-meridian-premium`, `kix-nightshift-high`, `kix-orbit-high`, `kix-sandlot-suede`). Star ratings have no source. |
| | Members Get More (3 cards) | **No data source yet** | Shipping/return promises omitted per `AGENTS.md`; keep honest studio perks (`3D Studio Customizer`, `Saved Designs`, `Member Drops`). |
| | Footer Newsletter form | **No data source yet** | Needs Wix CRM Contacts / Wix Forms later. |
| **Explore** (`wix-explore.png`) | Category sidebar + counts | Wix Categories V1 | Top-level (`Men`, `Women`, `Kids`, `New Arrivals`, `Popular`, `Sports`) + `Sports` children (`productCount`). No `Football` category in catalog. |
| | Total heading (`N SNEAKERS`) | Wix Stores Catalog V3 | `useShop().total` (`countProducts`). |
| | Search box | Wix Stores Catalog V3 | `useShop().setFilters({ search })` (server-side name search). |
| | Price slider & Color swatch filters | Wix Stores Catalog V3 | `fetchFacetData()` (`priceRange` + `SWATCH_CHOICES` facets) + `searchCatalog()`. |
| | Product grid & quick-add bag icon | Wix Stores Catalog V3 + eCom Cart V2 | `ProductSummary` + `QuickAdd` / `addToCart`. Card star ratings & review counts have no source. |
| **Details** (`wix-details.png`) | Gallery + color-linked primary image | Wix Stores Catalog V3 | `ProductDetail.gallery` + choice `imageUrl` (2 colorway photos per shoe; not 6 angles). |
| | `+ 3D` button & 3D customizer | Wix CMS (`ProductModels`, `SavedDesigns`) + Wix Stores modifier | Deferred to 3D plan; `Design code` `FREE_TEXT` modifier (max 20 chars) is seeded in Stores now. |
| | Breadcrumbs, title, price, description, swatches, sizes, Add to Cart | Wix Stores Catalog V3 + Inventory V3 + eCom Cart V2 | `useProductDetail()` + `addToCart()` (passes `variantId`, `optionChoices`, `customTextFields`). |
| | Wishlist heart button | **No data source yet** | Needs member-owned Wix CMS `Wishlist` collection later. |
| | `About This Product` & `Product Details` | Wix Stores Catalog V3 + **partial gaps** | `descriptionHtml` + `infoSections` (`Features`, `Materials`, `Care`) + selected Colorway from Wix Stores; `Style`, `Origin`, `SKU`, per-bullet icons, `Fit & Sizing`, `Size Guide` have no source. |
| | Trust strip & `Shipping & Returns` | **No data source yet** | Omit invented shipping/return promises per `AGENTS.md`. |
| | Customer Reviews (`4.5/5`, cards, `Write a Review`) | **No data source yet** | Needs Wix CMS `Reviews` or Reviews app later. |
| | `You Might Also Like` (4 cards) | Wix Stores Catalog V3 | Query category siblings excluding current product; omit star ratings. |
| **Cart** (`wix-cart.png`) | Bag count, line items, qty `- / +`, Remove, `Design code` | Wix eCom Cart V2 + Wix Stores Catalog V3 | `useCart()` (`cart.lines`, `descriptionLines`, `updateQuantity`, `removeLine`). |
| | Order Summary (`Subtotal`, `Discount`, `Total`, `CHECKOUT`) | Wix eCom Cart V2 + Wix Redirects | `cart.subtotal`, `cart.discount`, `cart.total`, `checkout()` → Wix Hosted Checkout. |
| | `Shipping: FREE` & `shop Pay` | **Not supported in headless cart** | Shipping & Shop Pay / express wallets resolve inside Wix Hosted Checkout. |
| | Promo Code (`APPLY` / remove) | Wix eCom Cart V2 | `applyCoupon(code)` / `removeCoupon()` (merchant creates coupons in Wix Dashboard). |
| | Trust strip & `You Might Also Like` | **No source** (promises) + Wix Stores | Omit shipping threshold promise; query Wix Stores for related shoes (no ratings). |
| **Sign In & Sign Up** (`wix-sign-in.png`, `wix-sign-up.png`) | Email/password, reCAPTCHA, email verification, Forgot Password, Google OAuth, First/Last name | Wix Members + `@wix/astro` + `@wix/identity` | Already wired in Plan 04 (`/api/auth/*`, `/api/auth/forgot-password`, `/api/members/profile`, `RecaptchaWidget`). |
| | `Remember me`, `/terms`, `/privacy`, editorial split visuals | Client UI / **No CMS source yet** | `Remember me` is UI state; legal pages & editorial split visuals have no CMS source yet. |

## Decisions

- Decision: Install `@wix/stores@^1.0.888`, `@wix/categories@^1.0.220`, `@wix/ecom@^1.0.2451`, and `@wix/redirects@^1.0.125` and copy the `wix-headless-kit` storefront data layer (`src/wix/storefront/*`, `src/hooks/storefront/*`, `src/wix/money.ts`, and `src/wix/media.ts`) directly rather than running `deploy.mjs storefront --stack lib`, because `--stack lib` omits `src/hooks/storefront/` and overwrites `WIX_CLIENT_ID = null` in `src/wix/config.ts` (breaking `@wix/astro` ambient auth), while `--stack astro` would pull unstyled kit components we don't mount yet.
- Decision: Keep `@wix/astro` (`2.75.5`) and `astro` (`5.18.2`) as established in Plan 04, and defer `@wix/seo` until `/category/[slug]` and `/products/[slug]` pages are built.
- Decision: Write an idempotent `.seed/seed-kix.mjs` script (importing shared helpers from `seed-storefront.mjs`, `seed-storefront-plan.mjs`, `images.mjs`, and `site.mjs`) instead of calling `seed-storefront.mjs` with a bare `plan.json`, because `.seed/kix-catalog/README.md` requires nested categories (`Sports` → `Basketball`, `Lifestyle`, `Running`, `Skate`, `Training`), exact product/category `slug`s, and product-unique `infoSections` `uniqueName`s (`<slug>-features`, `<slug>-materials`, `<slug>-care`) which `seed-storefront.mjs` does not set.
- Decision: Upload all local PNGs (5 category images + 24 product colorway images) from `.seed/kix-catalog/` via `resolveItemImagesDetailed` (`path`) so zero Wix AI credits are spent, and set site `paymentCurrency` to `USD` before creating products (matching `catalog.json` on a site where Wix Stores is not yet installed).
- Decision: Add `.seed/` to `.gitignore` because `AGENTS.md` specifies `.seed/` is git-ignored.

## Context

- `AGENTS.md` (Docs first, Who owns what, `.seed/` git-ignored, `uniqueName` for infoSections, ambient auth, dependency approval).
- `.seed/kix-catalog/README.md`, `.seed/kix-catalog/catalog.json`, `.seed/kix-catalog/products/*/product.json` (12 products, 11 categories, 5 category PNGs, 24 product colorway PNGs, `Design code` modifier, `USD` currency, untracked `inStock: true`).
- `node_modules/@wix/agent-skills/skills/wix-headless-kit/SKILL.md` & `install/deploy.mjs`.
- `node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/` (`INSTRUCTIONS.md`, `seed/SEED.md`, `seed/seed-storefront.mjs`, `seed/seed-storefront-plan.mjs`, `seed/read-site.mjs`, `app/wix/storefront/*`, `app/hooks/storefront/*`).
- `node_modules/@wix/agent-skills/skills/wix-headless-templates/shared/` (`app/wix/media.ts`, `app/wix/money.ts`, `seed/images.mjs`, `seed/site.mjs`).
- Wix API schema verified via `wix_mcp` `SearchWixAPISpec`:
  - `create-category` (`POST /categories/v1/categories`): supports `category.slug` and `category.parentCategory.id`.
  - `bulk-create-products-with-inventory` (`POST /stores/v3/bulk/products-with-inventory/create`): supports `product.slug` and `product.infoSections[].uniqueName`.
- Site probe (`read-site.mjs` on `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`): Wix Stores currently `installed: false`.

## Approach

### 1. Dependencies & `.gitignore`
- Add `.seed/` to `.gitignore`.
- Install `@wix/stores@^1.0.888`, `@wix/categories@^1.0.220`, `@wix/ecom@^1.0.2451`, `@wix/redirects@^1.0.125` with `npm install --ignore-scripts --no-audit --no-fund`.

### 2. Storefront Data Layer & Hooks (`src/wix/`, `src/hooks/storefront/`)
- Update `src/wix/media.ts` from `templates/shared/app/wix/media.ts` (adds `imgSrcSet`, `imgAttrs`, `imgRatio`, `mediaKey`).
- Copy `templates/shared/app/wix/money.ts` → `src/wix/money.ts`.
- Copy all `templates/storefront/app/wix/storefront/*.ts` files (`catalog-core.ts`, `catalog.ts`, `cart-core.ts`, `cart.ts`, `cart-store.ts`, `shop-store.ts`, `product-detail-store.ts`, verifying `types.ts` matches) into `src/wix/storefront/`.
- Copy `templates/storefront/app/hooks/storefront/*.ts` (`useCart.ts`, `useShop.ts`, `useProductDetail.ts`) into `src/hooks/storefront/`.
- Keep `src/wix/config.ts` (`WIX_CLIENT_ID = null`) and `src/wix/sdk.ts` untouched so every module binds to `@wix/astro` ambient auth.

### 3. Idempotent Kix Catalog Seed (`.seed/seed-kix.mjs`)
- Read `.seed/kix-catalog/catalog.json` and each `.seed/kix-catalog/products/<slug>/product.json`.
- Install Wix Stores (`installStoresApp`), wait for Catalog V3, and set `paymentCurrency` to `USD` (`setSiteCurrency`).
- Upload the 5 category PNGs (`basketball.png`, `lifestyle.png`, `running.png`, `skate.png`, `training.png`) to Wix Media via `resolveItemImagesDetailed` (`path`).
- Query existing categories (`/categories/v1/categories/query`):
  - Create missing top-level categories (`Kids`, `Men`, `New Arrivals`, `Popular`, `Sports`, `Women`) sequentially with explicit `slug` and `visible: true`.
  - Create missing child categories (`Basketball`, `Lifestyle`, `Running`, `Skate`, `Training`) sequentially with `slug`, `visible: true`, `parentCategory: { id: sportsId }`, and `image: { url }`.
- Query existing products (`readAllProducts`):
  - For each missing product, construct Catalog V3 create payload with `slug`, `description` (`mkDesc`), `options` (`Color` swatches + `Size` pills), `modifiers` (`Design code` optional free-text max 20 chars), `infoSections` with `uniqueName: "${slug}-${titleSlug}"`, and full Color × Size `variants` (`inStock: true`, `actualPrice`).
  - Bulk create via `POST /stores/v3/bulk/products-with-inventory/create` (with provisioning 428 retry and `originalIndex` mapping).
- Assign all 12 products to their categories from `catalog.json` via `addProductsToCategories`.
- Upload all 24 colorway PNGs (`photos/*.png`) in parallel via `resolveItemImagesDetailed`, attach each product's gallery via `attachProductImages` with the `main: true` photo first, and link each color choice's `mediaId` via `linkChoiceImages`.
- Skip `model.glb` and `ProductModels` CMS completely.

## Steps

- [x] 1. Add `.seed/` to `.gitignore` and install `@wix/stores`, `@wix/categories`, `@wix/ecom`, `@wix/redirects`. (check: `npm ls @wix/stores @wix/categories @wix/ecom @wix/redirects --depth=0` succeeds)
- [x] 2. Copy the `wix-headless-kit` storefront data layer and hooks (`src/wix/media.ts`, `src/wix/money.ts`, `src/wix/storefront/*`, `src/hooks/storefront/*`) without modifying `src/wix/config.ts` or `src/wix/sdk.ts`. (check: `npx tsc --noEmit` and `npm run build` exit 0)
- [x] 3. Create `.seed/seed-kix.mjs` following `.seed/kix-catalog/README.md` (nested categories + 5 category images, 12 products with exact slugs, Color/Size options, `Design code` modifier, unique `<slug>-<section>` infoSections, `main: true` photo first, color choice media links, USD currency, no 3D models) and run it against `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`. (check: script exits 0 with 12 products, 11 categories, 24 images attached, 24 choice links, 0 failures)
- [x] 4. Verify the live Wix Stores catalog via `read-site.mjs` and a read-only verification query checking nesting, slugs, infoSections uniqueness, modifiers, and choice images, plus re-run `npx tsc --noEmit` and `npm run build`. (check: all checks pass and match `.seed/kix-catalog/`)

## Files

- Create: `.seed/seed-kix.mjs` (git-ignored)
- Create: `src/wix/money.ts`
- Create: `src/wix/storefront/catalog-core.ts`, `catalog.ts`, `cart-core.ts`, `cart.ts`, `cart-store.ts`, `shop-store.ts`, `product-detail-store.ts`
- Create: `src/hooks/storefront/useCart.ts`, `useShop.ts`, `useProductDetail.ts`
- Change: `.gitignore`, `package.json`, `package-lock.json`, `src/wix/media.ts`
- Verify unchanged/matching: `src/wix/storefront/types.ts`, `src/wix/config.ts`, `src/wix/sdk.ts`

## Acceptance criteria

- WHEN `npx tsc --noEmit` and `npm run build` run THE SITE SHALL exit 0 with zero errors and export all storefront data layer functions (`searchCatalog`, `fetchProducts`, `fetchProductBySlug`, `fetchCategories`, `fetchCategoryBySlug`, `fetchFacetData`, `fetchInventory`, `fetchCart`, `addToCart`, `updateQuantity`, `removeLine`, `applyCoupon`, `removeCoupon`, `setNote`, `checkoutUrl`) and hooks (`useShop`, `useProductDetail`, `useCart`).
- WHEN `.seed/seed-kix.mjs` completes THE SITE SHALL have Wix Stores installed in USD with all 11 categories (nested `Sports` → 5 sport subcategories with images), all 12 Kix products with exact slugs, Color swatches + Size pills, optional `Design code` free-text modifier (max 20 chars), product-unique `Features`/`Materials`/`Care` info sections, and 24 colorway photos attached and linked to their color choices.
- WHEN inspecting Wix Stores and Wix CMS after seeding THE SITE SHALL contain zero `model.glb` uploads or `ProductModels` CMS collections (3D models left for a later plan).

## Verification

- Run `npx tsc --noEmit` and `npm run build` and record output.
- Run `node node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/seed/read-site.mjs --limit 50` and record output confirming `installed: true`, `currency: "USD"`, 12 Kix products (plus note any Wix sample products in `preexisting[]`), and 11 categories.
- Run a verification read (against Wix APIs / storefront DTO mappers) confirming `Sports` parent-child nesting, `main` photo order, `choice.imageUrl` links, `Design code` modifier, and distinct per-product `infoSections`.

## Risks and open questions

- **Wix Stores sample catalog:** Installing Wix Stores on a fresh site often auto-seeds ~12 sample products ("Baseball Cap", "Ceramic Flower Vase", etc.). `.seed/seed-kix.mjs` will never delete them; any `preexisting[]` items will be reported with the Wix Dashboard link so the owner can remove or hide them.
- **Placeholder photos in `.seed/kix-catalog`:** As documented in `.seed/kix-catalog/README.md`, 6 photos (`Nightshift High`, `Drill TR`, `Court 1 Retro`) are Wix AI placeholders that the owner plans to replace later.
- **No Wix AI credits or money spent:** All 29 uploaded images (5 category + 24 product) come from local PNGs in `.seed/kix-catalog/`.

## Result

- **What shipped:** Documented the complete page-by-page data architecture across all 7 Kix designs (`wix-design-system`, `wix-home`, `wix-explore`, `wix-details`, `wix-cart`, `wix-sign-in`, `wix-sign-up`) in this plan; installed `@wix/stores@1.0.1016`, `@wix/categories@1.0.235`, `@wix/ecom@1.0.2726`, and `@wix/redirects@1.0.134`; copied the `wix-headless-kit` storefront data layer (`src/wix/storefront/*`, `src/wix/media.ts`, `src/wix/money.ts`) and hooks (`src/hooks/storefront/*`) keeping `WIX_CLIENT_ID = null` in `src/wix/config.ts` for `@wix/astro` ambient auth; added `.seed/` and `models/raw/` to `.gitignore`; created `.seed/seed-kix.mjs`, `.seed/fix-main-order.mjs`, `.seed/cleanup-and-export-ids.mjs`, `.seed/reorder-categories.mjs`, `.seed/verify-kix.mjs`, and `.seed/test-storefront-layer.mjs` (plus `.seed/seed-ids.json` for the 3D plan) to install Wix Stores on `adcfe38a-0508-40cc-a1a9-2c68ee7c023e` in `USD`, delete Wix's 12 default demo products (per user approval), create all 11 nested categories (`Lifestyle`, `Running`, `Basketball`, `Skate`, `Training` under `Sports` in design order with uploaded images), create all 12 Kix products, Color/Size options, optional `Design code` modifier, 36 product-unique `infoSections`, and attach/link all 24 colorway photos (`main: true` first)—leaving 3D models (`model.glb` / `ProductModels` CMS) for a later plan.
- **What differed from the initial draft & lessons learned:**
  - `resolveItemImagesDetailed` with 24 concurrent ~3 MB PNG uploads hit transient `fetch failed` socket errors on 17 images on the first pass; throttling uploads to `concurrency = 2` with retries in `.seed/seed-kix.mjs` uploaded and linked all 24/24 images cleanly.
  - Because `kix-summit-high` and `kix-circuit-trainer` initially received their secondary photo first before retry, `.seed/fix-main-order.mjs` reordered their galleries by matching the `main: true` color choice's `mediaId` and restored choice links.
  - `setSiteCurrency` in `shared/seed/site.mjs` (`PATCH /site-properties/v4/properties`) left Wix Stores prices in `INR` (`₹`); calling `POST /site-properties/v4/properties/business-region` (`UpdateBusinessRegion` with `paymentCurrency: "USD"`) switched all 12 products to `USD` (`$`) immediately.
  - Reordered the 5 `Sports` subcategories via `POST /categories/v1/categories/{id}/move` to match the design order (`Lifestyle`, `Running`, `Basketball`, `Skate`, `Training`) and deleted Wix's 12 preexisting demo products via `POST /stores/v3/bulk/products/delete`.
- **Verification:** `npx tsc --noEmit` and `npm run build` exited 0; `read-site.mjs --limit 50` confirmed `installed: true`, `currency: "USD"`, `productCount: 12` (all 12 Kix sneakers, 0 demo products), and 11 visible categories; `.seed/verify-kix.mjs` confirmed all 5 `Sports` subcategories have parent `sports`, images, and exact item counts, and all 12 Kix products have `USD` pricing, `mediaCount: 2` with `main: true` color first, `linkedColors: 2`, `Design code` modifier (`maxChars: 20`), and unique `infoSections`; `.seed/test-storefront-layer.mjs` verified live SDK runtime (`11` categories in design order, `12` product summaries with photos & swatches, `Kix Court 1 Retro` detail, `addToCart` with `Color: Team Red / White`, `Size: 9.5`, `Design code: TEST-01` → `$229.00`, and Wix checkout redirect URL).
- **One-pass prompt:** "Plan the data mapping across all 7 Kix designs (Wix Stores, Wix CMS, Wix Members, and gaps), install the `wix-headless-kit` storefront SDK deps and copy `src/wix/storefront/*`, `src/hooks/storefront/*`, `src/wix/media.ts`, and `src/wix/money.ts` preserving `WIX_CLIENT_ID = null`, and run an idempotent `.seed/seed-kix.mjs` script (throttled image uploads, `UpdateBusinessRegion` USD currency, nested categories, exact slugs, unique `<slug>-<section>` info sections, `Design code` modifier, `main: true` photo first, no 3D models) to populate Wix Stores from `.seed/kix-catalog/`."
