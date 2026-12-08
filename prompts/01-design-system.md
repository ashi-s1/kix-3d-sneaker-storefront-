# 01 · Design System

Status: approved

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Build the design system exactly as shown in the attached image.

## Goal

Establish Kix's visual foundation—design tokens, typography scale, reusable Astro and React UI primitives in `src/components/ui/`, and a living reference sheet at `/design-system`—matching the 10-card design system sheet (Brand Colors, Typography, Buttons, Input Fields, Navigation, Product Card Variations, Thumbnails, Selectors, Badges, and Icons) at both 1440px desktop and 390px mobile.

## Out of scope

- Replacing the home page (`src/pages/index.astro`) or building Store/Cart/Auth/3D Customizer pages.
- Wiring Wix Stores, Wix Members, CMS collections, or PostHog analytics.
- Adding real customer reviews or dynamic wishlist persistence (only the static/interactive UI primitives are showcased here).

## Decisions

- Decision: Install `tailwindcss`, `@tailwindcss/vite`, and `lucide-react` because `AGENTS.md` specifies Tailwind CSS (and its preflight gotchas) plus an icon library rather than hand-drawn SVG paths, and `lucide-react` covers all 20 minimal 24px line icons cleanly for both Astro SSR and React islands.
- Decision: Render the visual showcase at `/design-system` (`src/pages/design-system.astro`) and keep `src/pages/index.astro` untouched because the home page will be built in its own plan.
- Decision: Use `"Helvetica Now", "Helvetica Neue", "Inter", system-ui, -apple-system, sans-serif` with Google Fonts `Inter` (400/500/600/700) as the web fallback because `Helvetica Now` is a commercial font not bundled in the repo.
- Decision: Use free-license stock sneaker photos from Unsplash saved locally under `public/images/design-system/` with photographer names and source URLs recorded in the plan and `AGENTS.md` because the user selected stock photos with recorded credits and local files avoid external network failures during builds and screenshots.
- Decision: Replace all Nike logos and product names shown in the reference screenshot (`Air Jordan 1 Retro`, `Nike Air Force 1 High`, `Nike SB Zoom Stefan Janos`, `Nike Air Span II Premium`, `Nike Air Huarache Premium`) with a marked `KIX` wordmark placeholder (`BrandMark`) and Kix product names (`Kix Court 1 Retro`, `Kix Aero 1 High`, `Kix Street Low`, `Kix Runner II`, `Kix Pulse Premium`) because `AGENTS.md` prohibits real brand names, logos, or shoe designs.
- Decision: Include star rating rows and wishlist/bookmark icon buttons inside the `/design-system` showcase primitives only (using visual demo props) while noting that live store pages will omit fake ratings until a real review source exists, because `AGENTS.md` forbids faking reviews/ratings in live commerce pages.
- Decision: Derive the 390px mobile layout by stacking the 3 desktop rows into a 1-column card stack, collapsing the 4 product cards into a 2-column grid and the 6 thumbnails into a 3-column grid, and allowing the mini header links to wrap cleanly without horizontal overflow.

## Context

- `AGENTS.md` (brand rules, Tailwind preflight gotcha, `src/components/ui/` Astro + React twin convention, `global.css` vs `site.css` split, 1440px/390px visual check).
- `package.json` (`astro@5.18.2`, `@astrojs/react@4.4.2`, `react@18.3.1`, `react-dom@18.3.1`, `typescript@5.9.3`).
- `astro.config.mjs` (Astro 5 with `@wix/astro`, `@wix/astro-pages`, `@astrojs/react`, `@wix/astro-wix-hosting-adapter`, `output: "server"`).
- `src/layouts/Layout.astro` (base document shell).
- Astro 5 Tailwind v4 docs (`@tailwindcss/vite` plugin + `@import "tailwindcss";` in `src/styles/global.css`).

## Approach

### 1. Tokens & Styles (`src/styles/global.css` and `src/styles/site.css`)

`src/styles/global.css` imports Tailwind v4 (`@import "tailwindcss";`), declares `@theme` tokens and CSS custom properties, sets base typography/reset rules (including preserving `text-decoration` on underlined links and `margin: auto` on `<dialog>`), and defines reusable primitive classes (with base rules declared before state/variant rules so specificity order is predictable).

- **Color tokens:**
  - `--color-primary: #E10600` (Primary)
  - `--color-black: #111111` (Black)
  - `--color-background: #F7F1E9` (Background)
  - `--color-surface: #EDE3DB` (Surface)
  - `--color-text-secondary: #6B7280` (Text Secondary)
  - `--color-success: #2F6B3A` (Success)
  - `--color-warning: #F6A21A` (Warning)
  - `--color-info: #2563EB` (Info)
  - `--color-sale: #FF6B6B` (Sale)
  - `--color-border: #E5E7EB` (Border)
- **Proposed tokens (derived from sheet elements without named swatches):**
  - `--color-surface-card: #FFFFFF` (card & white control background)
  - `--color-surface-muted: #F3F4F6` (inactive pill / limited badge / soft input hover)
  - `--color-btn-hover: #6B7280` (Buttons card `Hover` state chip)
  - `--color-btn-pressed: #4B5563` (Buttons card `Pressed` state chip)
  - `--color-btn-disabled-bg: #E5E7EB` / `--color-btn-disabled-text: #9CA3AF` (`Disabled` state chip)
  - `--color-tile-stone: #ECE6E0` (Product card 1 pastel tile)
  - `--color-tile-mint: #DCEFEF` (Product card 2 pastel tile)
  - `--color-tile-peach: #F9E4CD` (Product card 3 pastel tile)
  - `--color-tile-blush: #FADEE2` (Product card 4 pastel tile)
  - `--color-badge-sale-bg: #FEE2E2`
  - `--color-badge-info-bg: #DBEAFE`
  - `--color-badge-success-bg: #DCFCE7`
  - `--color-badge-custom-bg: #F4EAE0` / `--color-badge-custom-text: #8B5E34`
  - `--color-swatch-navy: #1E3A5F`
  - `--color-swatch-olive: #3F4E2C`
- **Typography tokens (`Helvetica Now`, fallback `Helvetica Neue`, `Inter`, `sans-serif`):**
  - `--text-display: 3.5rem` (`56px` / line-height `64px`)
  - `--text-h1: 2.5rem` (`40px` / `48px`)
  - `--text-h2: 2rem` (`32px` / `40px`)
  - `--text-h3: 1.5rem` (`24px` / `32px`)
  - `--text-body: 1rem` (`16px` / `24px`)
  - `--text-small: 0.875rem` (`14px` / `20px`)
  - `--text-caption: 0.75rem` (`12px` / `16px`)
- **Radii & Motion tokens:**
  - `--radius-xs: 4px`, `--radius-sm: 8px`, `--radius-md: 10px`, `--radius-lg: 12px`, `--radius-xl: 16px`, `--radius-full: 9999px`
  - `--duration-fast: 150ms`, `--duration-normal: 220ms`, `--ease-standard: cubic-bezier(0.2, 0, 0, 1)`

`src/styles/site.css` handles only layout sizes and responsive grids for `/design-system` (`max-width: 1440px`, `24px` padding, `20px` grid gap):
- Row 1: 4 columns (`repeat(4, minmax(0, 1fr))`) → Brand Colors, Typography, Buttons, Input Fields.
- Row 2: 2 columns (`5fr 7fr`) → Navigation, Product Card Variations (4-col inner product grid).
- Row 3: 4 columns (`3.4fr 2.4fr 2.2fr 2.2fr`) → Thumbnails (6-col inner strip), Selectors (2x5 size grid), Badges (2-col grid), Icons (5x4 grid).
- Below `1024px`: 2-col tablet layout; below `640px` (tested at `390px`): 1-col stacked layout with 2-col product cards and 3-col thumbnails.

### 2. UI Primitives (`src/components/ui/` + React twins `src/components/ui/react/`)

Every primitive shares identical CSS classes defined in `global.css` so Astro SSR pages and interactive React islands stay visually identical:
- `BrandMark` — marked placeholder `KIX` geometric wordmark.
- `Icon` — `24px` minimal line icons (`strokeWidth={1.5}`) mapping the 20 design-system icons (`search`, `user`, `bag`, `heart`, `menu`, `grid`, `chevron-left`, `chevron-right`, `chevron-up`, `chevron-down`, `plus`, `minus`, `close`, `share`, `lock`, `truck`, `shield`, `refresh`, `gift`, `star`).
- `Button` — `primary`, `secondary`, `chip-default`, `chip-hover`, `chip-pressed`, `chip-disabled` variants with optional start/end icon slots.
- `IconButton` — `outline`, `solid`, and compact `tile-action` variants.
- `Input` — `text`, `search` (leading icon), `password` (eye visibility toggle), and `select` (chevron icon).
- `QuantityStepper` — `[-] 1 [+]` stepper control.
- `Badge` — `solid-sale`, `soft-sale`, `info`, `muted`, `success`, `surface`.
- `Swatch` — circular color picker button (`selected` double-ring + `bordered` for light colors).
- `SizePill` — shoe size selector button (`default` / `selected`).
- `CategoryPill` — category filter pill (`default` / `active`).
- `ProductCard` — pastel image tile (`stone`, `mint`, `peach`, `blush`), optional badge, quick-add `IconButton`, product title, price/sale price, and star rating row.

### 3. Interactive Design System Sheet (`src/pages/design-system.astro`)

Uses the Astro primitives for static tokens/displays and a small React island (`src/components/design-system/InteractiveControls.tsx` or direct DOM-free React twins) where interactivity is helpful on the sheet (password show/hide, size dropdown, quantity stepper, category pills, thumbnail view selector, color swatch selector, size selector), ensuring all controls work cleanly at 1440px and 390px.

## Steps

- [x] 1. Install `tailwindcss`, `@tailwindcss/vite`, and `lucide-react`, and register `tailwindcss()` in `astro.config.mjs`. (check: `npx tsc --noEmit` passes with updated config)
- [x] 2. Source sneaker stock photo(s) (`public/images/design-system/sport-right.png` — `Shoes sport-right.png` by Walké, retouched by Karta24, CC BY-SA 3.0 via Wikimedia Commons) and record source & credit. (check: asset exists in `public/images/design-system/`)
- [x] 3. Create `src/styles/global.css` (Tailwind import, `@theme`, color/type/radius/motion tokens, base + primitive CSS classes) and `src/styles/site.css` (design-system sheet grid & responsive breakpoints), and wire `global.css` + Google Fonts `Inter` in `src/layouts/Layout.astro`. (check: builds cleanly in `npm run build`)
- [x] 4. Build Astro UI primitives in `src/components/ui/` (`BrandMark`, `Icon`, `Button`, `IconButton`, `Input`, `QuantityStepper`, `Badge`, `Swatch`, `SizePill`, `CategoryPill`, `ProductCard`) and matching React twins in `src/components/ui/react/`. (check: `npx tsc --noEmit` passes)
- [x] 5. Build `src/pages/design-system.astro` assembling all 10 design system cards matching the reference layout, typography, colors, icons, states, and proportions. (check: `npx tsc --noEmit` and `npm run build` succeed)
- [ ] 6. Run the local server and visually inspect `/design-system` at `1440px` and `390px` via screenshots, compare side-by-side with the design image, fix any spacing/color/alignment discrepancies, and re-verify. (check: pending — browser subagent cancelled by user; verify visually in browser at `http://localhost:4321/design-system`)

## Files

- Create: `src/styles/global.css`
- Create: `src/styles/site.css`
- Create: `src/components/ui/BrandMark.astro` & `src/components/ui/react/BrandMark.tsx`
- Create: `src/components/ui/Icon.astro` & `src/components/ui/react/Icon.tsx`
- Create: `src/components/ui/Button.astro` & `src/components/ui/react/Button.tsx`
- Create: `src/components/ui/IconButton.astro` & `src/components/ui/react/IconButton.tsx`
- Create: `src/components/ui/Input.astro` & `src/components/ui/react/Input.tsx`
- Create: `src/components/ui/QuantityStepper.astro` & `src/components/ui/react/QuantityStepper.tsx`
- Create: `src/components/ui/Badge.astro` & `src/components/ui/react/Badge.tsx`
- Create: `src/components/ui/Swatch.astro` & `src/components/ui/react/Swatch.tsx`
- Create: `src/components/ui/SizePill.astro` & `src/components/ui/react/SizePill.tsx`
- Create: `src/components/ui/CategoryPill.astro` & `src/components/ui/react/CategoryPill.tsx`
- Create: `src/components/ui/ProductCard.astro` & `src/components/ui/react/ProductCard.tsx`
- Create: `src/components/design-system/InteractivePreviews.tsx`
- Create: `src/pages/design-system.astro`
- Create: `public/images/design-system/*` (recorded stock photos)
- Change: `package.json` & `package-lock.json` (add `tailwindcss`, `@tailwindcss/vite`, `lucide-react`)
- Change: `astro.config.mjs` (enable `@tailwindcss/vite`)
- Change: `src/layouts/Layout.astro` (import `global.css` and fallback Google Font `Inter`)

## Acceptance criteria

- WHEN `/design-system` is loaded at 1440px THE SITE SHALL render all 10 cards (Brand Colors, Typography, Buttons, Input Fields, Navigation, Product Card Variations, Thumbnails, Selectors, Badges, Icons) in the exact 3-row layout with matching colors, type scale, radii, and spacing.
- WHEN `/design-system` is loaded at 390px THE SITE SHALL stack all 10 cards cleanly in a single column with zero horizontal overflow and all text/images readable.
- WHEN interactive controls on `/design-system` (password eye toggle, quantity stepper, category pills, thumbnail views, color swatches, size pills) are clicked THE SITE SHALL update their selected/active states visibly.
- WHEN `npm run check` and `npm run build` run THE SITE SHALL pass with zero TypeScript or Astro build errors.
- WHEN brand marks or product names are displayed THE SITE SHALL use the `KIX` wordmark placeholder and Kix product names, with zero third-party brand logos or trademarks.

## Verification

- Run `npm run check` and `npm run build` and capture full pass output.
- Start the dev server on port 4321 and capture screenshots of `/design-system` at `1440px` desktop and `390px` mobile (scrolling first so all images load), comparing visually against the design reference.
- Verify interactive state changes (password toggle, stepper increment/decrement, swatch/size/thumbnail/category selection) in the browser.

## Risks and open questions

- `Helvetica Now` is a commercial desktop font; visitors without it installed will see `Helvetica Neue` or `Inter`, which may produce minor glyph width differences from the reference image.
- Stock shoe photos from Unsplash will naturally differ in exact shoe silhouette/angles from the Nike reference renders in the screenshot; we will pick clean side/angle sneaker shots and record all credits.
- No Wix AI credits or paid services will be spent.

## Result

- Shipped Tailwind CSS v4 + `lucide-react`, `src/styles/global.css` tokens & primitive styles, `src/styles/site.css` layout grids, all Astro + React UI primitives in `src/components/ui/`, `src/components/design-system/InteractivePreviews.tsx`, and `src/pages/design-system.astro`.
- Differed from plan: used one clean unbranded transparent cutout (`public/images/design-system/sport-right.png`, Wikimedia Commons `Shoes sport-right.png` by Walké / Karta24, CC BY-SA 3.0) across the design-system sheet tiles because Unsplash/StockSnap blocked non-browser requests and the user noted images can wait for later builds (preferring Unsplash/Pexels/free stock images when building future pages). Also ran `npx tsc --noEmit` instead of `npm run check` because `@astrojs/check` is not installed yet; 1440px/390px browser screenshot inspection remains pending.
