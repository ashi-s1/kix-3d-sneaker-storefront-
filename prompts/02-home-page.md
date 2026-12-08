# 02 · Home Page

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Build the complete home page from the attached design, the whole landing page from the header and hero down to the footer, using only our design system components. Use placeholder data shaped like the store data types the wix headless kit skill ships so we can swap in real Wix data later. Match the design at desktop and phone width, then release it.

## Goal

Replace the starter `/` home page with the complete Kix landing page—sticky/clean header, interactive 4-slide hero carousel, 5-tile Shop by Category row, 3-card New Arrivals grid, mid-page Limited Collection promo banner, 4-card Popular Right Now grid, 3-card Members Get More value strip, and 5-column newsletter footer—backed by `src/data/mock.ts` typed to the `wix-headless-kit` storefront DTOs (`ProductSummary`, `Category`) and composed exclusively from `src/components/ui/` primitives.

## Out of scope

- Wiring live Wix Stores, Wix Members, or Cart V2 API calls (home reads `src/data/mock.ts` for now).
- Building `/explore`, `/products/[slug]`, `/cart`, `/sign-in`, or `/3d` routes (links point cleanly to their target routes `/explore`, `/category/<slug>`, `/products/<slug>`, `/cart`, `/sign-in`).
- Inventing customer reviews, star ratings, stock counts, or delivery promises.
- Running `npm run release` without explicit user approval after local verification.

## Decisions

- Decision: Use the local `kix-assets/kix-catalog/` photos copied into `public/images/catalog/` and `public/images/categories/` because the user approved using the provided `kix-assets` catalog matched to Kix product slugs and categories.
- Decision: Omit star rating rows on home page product cards (`rating` omitted on `ProductCard`) because `kix-catalog` has no review data and `AGENTS.md` prohibits inventing ratings.
- Decision: Use non-binding Kix member/studio perks in `Members Get More` (`3D Customizer`, `Saved Designs`, `Member Drops`) with honest copy and no shipping/return promises, because `AGENTS.md` prohibits inventing delivery promises.
- Decision: Verify locally first at 1440px and 390px and ask the user before running `npm run release`, because `AGENTS.md` requires asking before releasing.
- Decision: Shape `src/data/mock.ts` using exact `ProductSummary` and `Category` interfaces copied from `node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/app/wix/storefront/types.ts` (plus thin view-model wrappers for hero slides and promo banner) so swapping in `fetchProducts` / `fetchCategories` later requires no UI rewrite.
- Decision: Add `--font-display` (`"Barlow Condensed"`, `"Oswald"`, fallback `--font-sans`) as a proposed token in `src/styles/global.css` for the condensed uppercase hero/promo display headlines shown in the design (`KIX COURT 1 RETRO`, `BUILT FOR WHAT'S NEXT`), matching `AGENTS.md` Brand rules ("condensed uppercase headlines").
- Decision: Add `--color-tile-lavender: #DCD7F2` and `--color-banner-stone: #D8CECA` as proposed tokens in `src/styles/global.css`, plus optional `href`, `fullBleed`, and optional `rating` props on `ProductCard`, so callers pass layout classes only and never hardcode colors.
- Decision: Derive the 390px phone layout by stacking the header nav behind a toggleable mobile menu drawer/panel, stacking the hero and promo banners vertically (copy above shoe visual), wrapping the 5 categories into a 2-column grid (5th spanning or 2+2+1), wrapping New Arrivals (3) and Popular Right Now (4) into 2-column product grids, stacking Members Get More into 1 column, and stacking footer columns cleanly above the newsletter form.

## Context

- `AGENTS.md` (brand rules, `src/data/mock.ts` DTO contract, `src/components/ui/` composition rule, `global.css` vs `site.css` split, release approval rule, 1440px/390px checks).
- `prompts/01-design-system.md` (existing tokens & UI primitives in `src/components/ui/` and `src/components/ui/react/`).
- `node_modules/@wix/agent-skills/skills/wix-headless-kit/SKILL.md` & `node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/app/wix/storefront/types.ts` (`ProductSummary`, `Category`, `Breadcrumb`).
- `kix-assets/kix-catalog/catalog.json` and `kix-assets/kix-catalog/README.md` (12 products, 5 sport categories with images, New Arrivals = Court 1 Retro / Strap High LX / Summit High, Popular = Meridian Premium / Nightshift High / Orbit High / Sandlot Suede).

## Approach

### 1. Storefront DTOs & Mock Data (`src/wix/storefront/types.ts` & `src/data/mock.ts`)

- Create `src/wix/storefront/types.ts` containing the exact `Availability`, `ProductSummary`, `Breadcrumb`, and `Category` DTO interfaces from `wix-headless-templates/storefront/app/wix/storefront/types.ts` so `src/data/mock.ts` and UI components import the canonical types directly.
- Copy the 5 category images (`lifestyle.png`, `running.png`, `basketball.png`, `skate.png`, `training.png`) into `public/images/categories/` and the featured home product photos (`kix-court-1-retro`, `kix-strap-high-lx`, `kix-summit-high`, `kix-meridian-premium`, `kix-nightshift-high`, `kix-orbit-high`, `kix-sandlot-suede`, `kix-pacer-2`) into `public/images/catalog/`.
- Populate `src/data/mock.ts` with typed `MOCK_CATEGORIES: Category[]`, `MOCK_NEW_ARRIVALS: ProductSummary[]`, `MOCK_POPULAR: ProductSummary[]`, `MOCK_HERO_SLIDES` (4 slides featuring Kix silhouettes), and `MOCK_PROMO_BANNER` (`LIMITED COLLECTION` / `BUILT FOR WHAT'S NEXT` / `Icons, reimagined.`).

### 2. Design System Token & Primitive Extensions (`src/styles/global.css`, `ProductCard`, `SiteHeader`, `SiteFooter`)

- In `src/styles/global.css`:
  - Add proposed tokens: `--font-display` (`"Barlow Condensed", "Oswald", var(--font-sans)`), `--color-tile-lavender: #DCD7F2`, `--color-banner-stone: #D8CECA`, `--color-hero-from: #EBE2D8`, `--color-hero-to: #F6F1EA`.
  - Add `.kix-tile--lavender` and `.kix-product-tile--bleed` (full-bleed `object-fit: cover` with zero inner padding for studio pastel PNGs), plus `.kix-display-headline` (`font-family: var(--font-display); text-transform: uppercase; letter-spacing: -0.01em`).
  - Add header/footer/hero/perk-card primitive utility classes using existing tokens (`--color-surface-soft`, `--color-border`, `--color-black`, `--color-text-secondary`).
- Load Google Fonts `Barlow Condensed` (600, 700, 800) alongside `Inter` in `src/layouts/Layout.astro`.
- Update `ProductCard.astro` and `react/ProductCard.tsx`:
  - Make `rating?: number` optional (omit star row when `undefined`).
  - Add optional `href?: string` (renders `<a>` around tile image + title + price while keeping quick-add `IconButton` as a sibling inside the relative tile wrapper so buttons are never nested in links).
  - Add optional `fullBleed?: boolean` and `"lavender"` to `TileTone`.
- Add reusable chrome & section components in `src/components/ui/` (and React island where interactive):
  - `SiteHeader.astro` + `react/MobileMenuToggle.tsx` (or `SiteHeaderIsland.tsx` for mobile drawer toggle): `BrandMark`, 5 uppercase nav links (`MEN`, `WOMEN`, `KIDS`, `CUSTOMIZE`, `MEMBERSHIP`), bag + account `Icon` links, and responsive mobile menu toggle at `< 768px`.
  - `SiteFooter.astro`: 5-column desktop grid (`BrandMark` + copyright `© 2026 Kix, Inc. All rights reserved.`, `Shop`, `Support`, `Company`, `Join Our Newsletter` using `Input` + `IconButton` arrow + social links).
  - `HeroCarousel.tsx`: interactive 4-slide hero banner with `NEW RELEASE` eyebrow, condensed display headline, subtitle, `Shop Now` `Button`, dot indicators, and `<` / `>` `IconButton` controls.
  - `PromoBanner.astro`: mid-page `LIMITED COLLECTION` / `BUILT FOR WHAT'S NEXT` split banner with `Explore` `Button`, featured sneaker image, and 4 indicator dots.
  - `CategoryTile.astro`: square pastel category card linking to `/explore?category=<slug>`.

### 3. Home Page Layout (`src/styles/site.css` & `src/pages/index.astro`)

- Add `.home-*` layout grids and spacing rules in `src/styles/site.css` (canvas max-width `1320px` / `1440px` outer alignment, generous vertical rhythm `48px`–`64px` between sections on desktop, `32px` on mobile):
  - Header (`64px` height, full-width bordered bottom or clean white surface).
  - Hero banner (`min-height: 460px` on desktop, `24px`–`48px` inner padding, `16px` radius).
  - Shop by Category (`5` equal columns desktop, `2` columns mobile) with header row (`Shop by Category` + `View All`).
  - New Arrivals (`3` equal columns desktop, `2` columns mobile) with header row (`New Arrivals` + `View All`).
  - Limited Collection mid-banner (`min-height: 300px` desktop, stacked on mobile).
  - Popular Right Now (`4` equal columns desktop, `2` columns mobile) with header row (`Popular Right Now` + `View All`).
  - Members Get More (`3` equal columns desktop, `1` column mobile): `3D Customizer` (`refresh` icon), `Saved Designs` (`bookmark` icon), `Member Drops` (`lock` icon).
  - Footer (5-col desktop, stacked mobile).
- Replace `src/pages/index.astro` to compose `Layout`, `SiteHeader`, all 6 body sections from `src/data/mock.ts`, and `SiteFooter`.

## Steps

- [x] 1. Create `src/wix/storefront/types.ts` with `wix-headless-kit` storefront DTOs and `src/data/mock.ts` populated from `kix-assets/kix-catalog/`, copying the required category and product PNGs into `public/images/categories/` and `public/images/catalog/`. (check: `npx tsc --noEmit` passes and all referenced image files exist)
- [x] 2. Extend `src/styles/global.css` (proposed tokens `--font-display`, `--color-tile-lavender`, `--color-banner-stone`, `--color-hero-from/to`, bleed tile & display headline classes), `src/layouts/Layout.astro` (load `Barlow Condensed` font), and `src/styles/site.css` (home page section grids & 390px breakpoints). (check: `npx tsc --noEmit` passes)
- [x] 3. Update `ProductCard` (`optional rating`, `href`, `fullBleed`, `lavender`) and create `SiteHeader`, `SiteFooter`, `CategoryTile`, `HeroCarousel`, and `PromoBanner` in `src/components/ui/` (and React island twins where interactive). (check: `npx tsc --noEmit` passes)
- [x] 4. Build `src/pages/index.astro` assembling the full landing page from header to footer using only design system components and `src/data/mock.ts`. (check: `npx tsc --noEmit` and `npm run build` pass)
- [x] 5. Start the local server on port 4321, open `/` at `1440px` and `390px`, scroll full page, verify interactive hero carousel & mobile menu, screenshot and compare against the design, fix any visual differences, and repeat. (check: screenshots at 1440px and 390px show clean layout, zero broken images, zero horizontal overflow)
- [x] 6. Ask the user for confirmation before running `npm run release` (since `AGENTS.md` requires explicit confirmation before releasing live).

## Files

- Create: `src/wix/storefront/types.ts`
- Create: `src/data/mock.ts`
- Create: `public/images/categories/*.png` (5 category photos from `kix-assets/kix-catalog/categories/`)
- Create: `public/images/catalog/*.png` (product colorway photos from `kix-assets/kix-catalog/products/`)
- Create: `src/components/ui/SiteHeader.astro` & `src/components/ui/react/SiteHeader.tsx`
- Create: `src/components/ui/SiteFooter.astro`
- Create: `src/components/ui/CategoryTile.astro`
- Create: `src/components/ui/PromoBanner.astro`
- Create: `src/components/ui/react/HeroCarousel.tsx`
- Change: `src/styles/global.css`
- Change: `src/styles/site.css`
- Change: `src/layouts/Layout.astro`
- Change: `src/components/ui/ProductCard.astro` & `src/components/ui/react/ProductCard.tsx`
- Change: `src/pages/index.astro`

## Acceptance criteria

- WHEN `/` is loaded at 1440px THE SITE SHALL render Header, 4-slide Hero Carousel, Shop by Category (5 tiles), New Arrivals (3 cards), Limited Collection banner, Popular Right Now (4 cards), Members Get More (3 cards), and 5-column Footer in the exact section order and proportions of the design, using Kix branding and `kix-assets` photos.
- WHEN `/` is loaded at 390px THE SITE SHALL stack all sections cleanly with a toggleable mobile nav menu, 2-column category and product grids, 1-column member perks and footer, and zero horizontal overflow.
- WHEN hero carousel prev/next buttons or slide dots are clicked THE SITE SHALL switch the active slide headline, subtitle, image, and indicator dot.
- WHEN `src/data/mock.ts` is inspected THE SITE SHALL export `Category` and `ProductSummary` arrays strictly matching `wix-headless-kit` storefront DTO shapes.
- WHEN `npx tsc --noEmit` and `npm run build` run THE SITE SHALL exit 0 with zero errors.

## Verification

- Run `npx tsc --noEmit` and `npm run build` and capture output.
- Open `http://localhost:4321/` at `1440px` and `390px` in browser, scroll full page, verify every image loads (`naturalWidth > 0`), test hero carousel controls and mobile menu, capture full-page screenshots, and compare with the attached design.
- After verification passes, ask user before running `npm run release -- --version-type minor --comment "Home page"`.

## Risks and open questions

- `kix-assets/kix-catalog/README.md` notes that `kix-court-1-retro` and `kix-nightshift-high` photos are Wix AI placeholders (with `kix-court-1-retro` silhouette close to a high-top classic); they are used here per user selection until real studio photos or 3D renders replace them.
- Target navigation routes (`/explore`, `/products/[slug]`, `/cart`, `/sign-in`) will 404 until their respective feature plans are built.
- Releasing (`npm run release`) deploys live to the Wix site in `wix.config.json`; requires explicit user confirmation after local checks pass.

## Result

- Shipped the full Kix landing page (`src/pages/index.astro`), `src/wix/storefront/types.ts` DTOs, `src/data/mock.ts` backed by `kix-assets/kix-catalog/` PNGs copied to `public/images/categories/` and `public/images/catalog/`, `SiteHeader`, `SiteFooter`, `CategoryTile`, `HeroCarousel`, `PromoBanner`, and updated `ProductCard` / `IconButton` / `global.css` / `site.css`.
- Visual check at 1440px and 390px caught an 18px mobile horizontal overflow caused by unlayered `.kix-icon-btn` (`width: 100%`) overriding Tailwind's `w-[42px]` utility on the footer newsletter button; fixed by wrapping primitive classes in `@layer components` in `src/styles/global.css` and adding `size="square"` to `IconButton`, then re-verified zero horizontal overflow (`overflowCount: 0`, `html.x === 0`) and working `HeroCarousel` `Next slide` clicks.
- Released live via `npm run release -- --version-type minor --comment "Home page"` to https://headless-uqwjmicjlaz-sweetpoison23r-140e.wix-site-host.com.
- Subsequent update: replaced landing page product, category, hero, and promo photos with 13 inspected studio Unsplash sneaker photos (`public/images/unsplash/*.jpg`, allowing visible shoe logos per updated `AGENTS.md`) with credits recorded in `public/images/unsplash/credits.json`; `tsc --noEmit` and `astro build` passed, while 1440px/390px screenshot re-verification hit `BROWSER_TOOL_TIMEOUT` in the webview host.
- One-pass prompt summary: "Build the Kix home page (Header, 4-slide HeroCarousel, 5 Categories, 3 New Arrivals, Limited Collection banner, 4 Popular cards, 3 non-binding studio perks, 5-column Footer) using `src/components/ui/` primitives, `kix-assets/kix-catalog/` photos, and `wix-headless-kit` DTO-shaped `src/data/mock.ts` without inventing ratings or delivery promises."
