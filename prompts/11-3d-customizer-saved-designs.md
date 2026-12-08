# 11 · 3D Sneaker Customizer, Proportional Swatch & Saved Designs

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** When shoe is shown in 3D on the product page, add a customize option there where shoppers change the  color of each part the model has, starting from the color they picked,

whatever customization they have picked, show it in circle besides the color variants with circle showing different colors they choose in proportion

Signed in shoppers can save the design to their account and open it again later. 

Use our design system,since  there is no design for this panel

## Goal

Let shoppers on `/products/[slug]` open an inline **Customize** panel whenever the 3D viewer is active to recolor each distinct part of the sneaker model (starting from whichever colorway preset they picked) using design-system swatches or a custom color picker, reflect their active customization in a proportional multi-color circle swatch beside the product's color variants, auto-fill a `KIX-XXXXXX` design code for checkout, and let signed-in members save designs to a member-owned `SavedDesigns` Wix CMS collection and reopen or delete them from either `/account` or the product page.

## Out of scope

- Server-side 3D rendering, screenshot/thumbnail generation of custom 3D shoes into Wix Media, or modifying `.glb` files / `ProductModels`.
- Creating custom Wix Stores product variants or changing prices for custom colorways (checkout carries the selected base colorway/size variant plus the optional `Design code` text modifier already on every Kix product).
- Public gallery or sharing of another member's saved designs (`SavedDesigns` is strictly private to the authoring member).
- Running `npm run release` without explicit user confirmation.

## Decisions

- Decision: Place the Customize panel inline inside the right-hand `.pdp-buy` column directly beneath the Color swatches (and make `.pdp-gallery` `position: sticky; top: 24px` on desktop `> 900px`) when 3D mode is active and `Customize` is toggled on, offering curated Kix/sneaker color swatches plus a native `<input type="color">` picker for each distinct part label (refined per user layout feedback so the 3D sneaker and customizer stay side-by-side at `1440×900` with zero scrolling). Grouping `ProductModels.parts` that share `(zone, label)` (e.g., 4 `Lace loop` meshes on `kix-circuit-trainer`) keeps the UI concise while applying color to all matching mesh nodes.
- Decision: Render the proportional custom color circle beside `.pdp-swatch-row` using `.kix-swatch` + CSS `conic-gradient(...)` weighted by how many `model.parts` meshes hold each color, whenever the shopper has customized at least one part or loaded a saved design. Clicking the custom circle restores 3D mode and reapplies the customized `partColors` if the shopper had temporarily previewed a standard colorway.
- Decision: Support saving and reopening designs both on `/account` (`AccountView.tsx` "Saved Designs" card with `Open in 3D` -> `/products/[slug]?design=<id>`) and directly inside the product page's Customize panel, and auto-fill the product's `Design code` modifier (`KIX-XXXXXX`, <= 20 chars) on save/load (user-approved A2).
- Decision: Create the `SavedDesigns` Wix CMS site collection via Wix REST API (`POST /wix-data/v2/collections`) with `insert: "SITE_MEMBER"` and `read`/`update`/`remove: "SITE_MEMBER_AUTHOR"` (user-approved A3), read and written directly from the browser as the signed-in member via `wixFetch` (`src/wix/sdk.ts`) filtering on `_owner = member.id` (`AGENTS.md`, zero `auth.elevate()`).
- Decision: Stash an unsaved customization temporarily in `sessionStorage` (`kix_pending_custom_design`) when a guest clicks `Sign in to save` (`/sign-in?returnTo=/products/[slug]`) so their colors and 3D view restore seamlessly upon returning.

## Context

- `AGENTS.md`: Member-owned CMS collections use `SITE_MEMBER_AUTHOR` read/update/remove and `SITE_MEMBER` insert, read/written from browser as the member filtering on `_owner = member.id` (not `contactId`); no secrets in browser; no raw user-typed text (such as custom design names) sent to PostHog; `npx tsc --noEmit` + `npm run build`; 1440px and 390px visual checks.
- `.seed/kix-catalog/README.md`: notes that every product carries the optional `Design code` text field (max 20 chars) for saved designs, and lists `ProductModels` per-part `node`, `zone`, and `label`.
- Earlier plans this builds on:
  - [prompts/01-design-system.md](./01-design-system.md) & `/design-system` (`src/styles/global.css`, `src/components/ui/react/*`)
  - [prompts/04-wix-members-auth.md](./04-wix-members-auth.md) (`useMember`, `AccountView`, `/sign-in?returnTo=`)
  - [prompts/09-product-models-cms.md](./09-product-models-cms.md) (`ProductModels` live schema: 12 models, `parts[]` with `{ node, zone, label }`, `presets[]` with `{ choiceId, color, zones }`)
  - [prompts/10-product-3d-viewer.md](./10-product-3d-viewer.md) (`Sneaker3DCanvas.tsx`, `ProductDetailView.tsx`, `src/scripts/analytics.ts`)
- Docs & recipes read:
  - `node_modules/@wix/agent-skills/skills/wix-manage/references/cms/cms-schema-management.md` (`POST /wix-data/v2/collections`, `SITE_MEMBER` / `SITE_MEMBER_AUTHOR`)
  - `node_modules/@wix/agent-skills/skills/wix-manage/references/cms/cms-data-items-crud.md` (`POST /wix-data/v2/items`, `POST /wix-data/v2/items/query`, `GET /wix-data/v2/items/{itemId}`, `DELETE /wix-data/v2/items/{itemId}`)
  - `node_modules/@wix/agent-skills/skills/wix-headless-templates/cms/rest/items.ts` (REST query/insert/get/remove request & response contracts)
  - `node_modules/@wix/astro/build/dependencies/astro-auth/browser-runtime/setup.js` (confirms `@wix/astro` sets global member session context in browser for `wixFetch`).

## Approach

### 1. Create `SavedDesigns` Wix CMS Collection
Via Wix MCP `ExecuteWixAPI` (`POST https://www.wixapis.com/wix-data/v2/collections`) on site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`:
- `id`: `"SavedDesigns"`, `displayName`: `"SavedDesigns"`, `displayField`: `"name"`
- `permissions`: `{ insert: "SITE_MEMBER", read: "SITE_MEMBER_AUTHOR", update: "SITE_MEMBER_AUTHOR", remove: "SITE_MEMBER_AUTHOR" }`
- `fields`:
  - `designCode` (`TEXT`, required)
  - `name` (`TEXT`, required)
  - `productId` (`TEXT`, required)
  - `productSlug` (`TEXT`, required)
  - `productName` (`TEXT`, required)
  - `baseChoiceId` (`TEXT`)
  - `baseColorName` (`TEXT`)
  - `partColors` (`OBJECT`, required — `{ [node: string]: string }`)
  - `swatches` (`ARRAY`, required — `[{ color: string, ratio: number }]`)

### 2. Customizer Domain Helpers & Proportional Swatch Math (`src/wix/storefront/customizer.ts`)
- `groupModelParts(model: ProductModelData): CustomizerPart[]`: groups `model.parts` by `${part.zone}::${part.label || part.node}` preserving catalog order, returning `{ key, label, zone, nodes }`.
- `buildPresetPartColors(model: ProductModelData, choiceId: string | null): Record<string, string>`: resolves the active `ProductModelPreset` (via `choiceId`, fallback `madeFromColor`, fallback `presets[0]`) and assigns `preset.zones[part.zone]` to every `part.node`.
- `isCustomDesignModified(model: ProductModelData, partColors: Record<string, string>, choiceId: string | null): boolean`: compares normalized hex colors per `part.node` against `buildPresetPartColors(model, choiceId)`.
- `buildProportionalSlices(model: ProductModelData, partColors: Record<string, string>): DesignColorSlice[]`: counts occurrences of each normalized `#RRGGBB` hex across all `model.parts` in first-appearance order and returns `{ color, count, ratio }[]` (sum of `ratio` = 1).
- `buildConicGradient(slices: DesignColorSlice[]): string`: generates `conic-gradient(...)` CSS background string (or solid hex if 1 slice).
- `generateDesignCode(): string`: creates `KIX-XXXXXX` (alphanumeric uppercase, 10 chars <= 20 char `Design code` limit).
- `CUSTOMIZER_PALETTE`: curated list of 14 sneaker colors anchored in our design tokens (`#FFFFFF`, `#F4F4F2`, `#EDE6D6`, `#111111`, `#E10600`, `#1E3A5F`, `#3F4E2C`, `#F2561D`, `#2563EB`, `#C99242`, `#7A5238`, `#5B2A86`, `#EC5FA0`, `#A9C2A4`).

### 3. Member-Owned `SavedDesigns` Client Data Layer (`src/wix/storefront/saved-designs.ts`)
- Export `SavedDesign` DTO and `DesignColorSlice`.
- Use `wixFetch` (`src/wix/sdk.ts`) with `Content-Type: application/json`:
  - `listSavedDesigns(memberId: string, productId?: string): Promise<SavedDesign[]>` — `POST /wix-data/v2/items/query` filtering `{ _owner: memberId, ...(productId ? { productId } : {}) }`, sorted by `[{ fieldName: "_createdDate", order: "DESC" }]`, `paging: { limit: 50, offset: 0 }`.
  - `getSavedDesignById(designId: string): Promise<SavedDesign | null>` — `GET /wix-data/v2/items/${encodeURIComponent(designId)}?dataCollectionId=SavedDesigns` (returns `null` on `404` or `403`).
  - `createSavedDesign(input): Promise<SavedDesign>` — `POST /wix-data/v2/items` (Wix stamps `_owner` automatically).
  - `deleteSavedDesign(designId: string): Promise<void>` — `DELETE /wix-data/v2/items/${encodeURIComponent(designId)}?dataCollectionId=SavedDesigns`.

### 4. 3D Canvas Per-Part Override (`src/components/storefront/Sneaker3DCanvas.tsx`)
- Add optional `partColors?: Record<string, string> | null` to `Sneaker3DCanvasProps`.
- In `SneakerMesh`: resolve each mesh's target hex as `partColors?.[mesh.name] ?? preset?.zones?.[zone]` and call `tintMaterial` + `invalidate()` whenever `partColors` or `preset` changes.

### 5. UI Primitives, Design Tokens & Styling (`Icon.tsx`, `ProportionalSwatch.tsx`, `global.css`, `site.css`)
- Add `"sliders"` (`SlidersHorizontal`) and `"trash"` (`Trash2`) to `src/components/ui/react/Icon.tsx`.
- Create `src/components/ui/react/ProportionalSwatch.tsx` matching `.kix-swatch` (`.kix-swatch--custom`, `.kix-swatch--selected`, `.kix-swatch--bordered` when mostly light) rendering `conic-gradient(...)` of the proportional `slices`.
- Style `.kix-swatch--custom`, `.kix-customizer-card`, `.kix-part-chip`, `.kix-color-dot`, `.kix-color-picker-chip` in `global.css` using existing tokens (`--color-surface-card`, `--color-surface-soft`, `--color-border`, `--color-border-subtle`, `--color-black`, `--color-primary`, `--radius-xl`, `--radius-md`, `--radius-sm`, `--shadow-card`) and `.pdp-customizer-*` / `.account-designs-*` layout rules in `site.css`.

### 6. Customizer Panel & PDP Integration (`CustomizerPanel.tsx`, `ProductDetailView.tsx`)
- Create `src/components/storefront/CustomizerPanel.tsx`:
  - Renders inside `.pdp-stage-wrap` below `.pdp-stage` when `viewMode === "3d" && customizerOpen`.
  - Part chips/tabs (`CustomizerPart[]`) showing part label + current color dot; selecting a part lets the shopper pick from `CUSTOMIZER_PALETTE` swatches or the native `<input type="color">` picker.
  - `Reset` button reverts `partColors` to the selected colorway's preset.
  - Save Design form (`Input` for name + `Button` `"Save Design"`) when `useMember().loggedIn` is true; otherwise a compact card with `"Sign in to save"` button linking to `/sign-in?returnTo=...` (stashing unsaved `partColors` in `sessionStorage`).
  - `"Your Saved Designs"` strip listing saved designs for this `productId` (loading skeleton, empty message, error banner, proportional circle, name, `designCode` badge, `Open` and `Delete` actions).
- Update `src/components/storefront/ProductDetailView.tsx`:
  - Show `Customize` toggle button next to `Photos` in `.pdp-stage-3d` when `viewMode === "3d" && modelLoaded`.
  - Track `customPartColors`, `customBaseChoiceId`, `customizerOpen`, `activeSavedDesignId`, and `pendingSessionRestore`.
  - Render `<ProportionalSwatch>` right beside the product's `Swatch` list in `.pdp-swatch-row` whenever `hasCustomDesign` is true; clicking it switches to `"3d"`, opens the customizer, and reapplies the custom `partColors` (and saved `designCode` if any).
  - Switching a standard color swatch while in customizer updates the preview to that preset (keeping the proportional custom swatch beside it so the shopper can jump back to their custom build, or click `Customize` to start fresh from the new color).
  - Handle `?design=<id>` query parameter on mount (waiting for `useMember()`): load the saved design, select its base colorway, apply `partColors`, set the `Design code` text modifier, and open 3D + Customize panel.

### 7. Account Saved Designs (`src/components/members/AccountView.tsx`)
- Add a `"Saved Designs"` `.account-card` section below `"Profile Details"`:
  - Fetch `listSavedDesigns(member.id)` when `loggedIn && member?.id`.
  - Render loading skeletons, empty state (`"No saved 3D designs yet"` + `"Browse Sneakers"` link to `/explore`), error state with retry, and design rows/cards with `<ProportionalSwatch>`, design name, `designCode` badge, product name & base colorway, saved date, `"Open in 3D"` link (`/products/${slug}?design=${id}`), and `"Delete"` action.

### 8. PostHog Analytics (`src/scripts/analytics.ts`)
- Add typed events: `product_3d_customizer_opened`, `product_3d_part_colored`, `product_3d_design_reset`, `product_3d_design_saved`, `product_3d_design_loaded`, `product_3d_design_deleted` (zero shopper-typed design names or PII).

## Steps

- [x] 1. Create the `SavedDesigns` CMS collection via Wix MCP `ExecuteWixAPI` (`SITE_MEMBER` insert, `SITE_MEMBER_AUTHOR` read/update/remove) and verify its schema via `GET /wix-data/v2/collections/SavedDesigns`. (check: collection schema returns expected fields and permissions)
- [x] 2. Create `src/wix/storefront/customizer.ts` and `src/wix/storefront/saved-designs.ts`, and extend `src/scripts/analytics.ts` with customizer/saved-design events. (check: `npx tsc --noEmit` passes)
- [x] 3. Update `src/components/ui/react/Icon.tsx`, create `src/components/ui/react/ProportionalSwatch.tsx`, update `src/styles/global.css` and `src/styles/site.css`, and extend `src/components/storefront/Sneaker3DCanvas.tsx` with `partColors` per-node override. (check: `npx tsc --noEmit` passes)
- [x] 4. Create `src/components/storefront/CustomizerPanel.tsx`, wire it + `<ProportionalSwatch>` + `?design=` deep-link + `sessionStorage` auth handoff into `src/components/storefront/ProductDetailView.tsx`, and add the `"Saved Designs"` section to `src/components/members/AccountView.tsx`. (check: `npx tsc --noEmit` and `npm run build` exit 0 with zero `three` in `dist/server/`)
- [x] 5. Verify live at `1440×900` and `390×844` in headless browser on `/products/kix-court-1-retro` and `/account`: open 3D + `Customize`, recolor distinct parts, confirm proportional circle appears beside color variants with accurate color proportions, verify guest `Sign in to save` prompt & zero overflow at 1440px/390px, verify PostHog requests, and re-run `npx tsc --noEmit` and `npm run build` (`SavedDesigns` CMS collection verified via `ExecuteWixAPI`; authenticated member save -> `/account` -> `?design=` -> delete awaiting live member sign-in). (check: screenshots + CMS schema check + `tsc` + `build` pass)

## Files

- Create: `src/wix/storefront/customizer.ts`, `src/wix/storefront/saved-designs.ts`, `src/components/ui/react/ProportionalSwatch.tsx`, `src/components/storefront/CustomizerPanel.tsx`
- Change: `src/scripts/analytics.ts`, `src/components/ui/react/Icon.tsx`, `src/styles/global.css`, `src/styles/site.css`, `src/components/storefront/Sneaker3DCanvas.tsx`, `src/components/storefront/ProductDetailView.tsx`, `src/components/members/AccountView.tsx`

## Acceptance criteria

- WHEN the shoe is shown in 3D on `/products/[slug]` THE SITE SHALL offer a `Customize` control that opens a design-system-styled panel listing each distinct part of the model, initialized from the picked colorway preset, and updating the 3D mesh colors live as the shopper picks swatches or custom hex colors.
- WHEN the shopper customizes any part THE SITE SHALL display a circular proportional swatch beside the product's color variants showing all selected part colors in exact proportion to the model's parts, and clicking it restores the customized 3D view.
- WHEN an unauthenticated shopper tries to save THE SITE SHALL preserve their unsaved part colors across `/sign-in?returnTo=/products/[slug]` and offer a one-click sign-in link.
- WHEN a signed-in shopper saves a custom design THE SITE SHALL persist it to the member-owned `SavedDesigns` Wix CMS collection, auto-fill the product's `Design code` field (`KIX-XXXXXX`), and allow reopening (restoring 3D part colors and design code) or deleting the design from both `/account` and the product page.
- WHEN inspected at `1440px` and `390px` THE SITE SHALL have zero horizontal overflow, pass `npx tsc --noEmit` and `npm run build`, and keep `three` out of `dist/server/`.

## Verification

- `npx tsc --noEmit` and `npm run build` exit `0` after the final edit, with zero `three` imports in `dist/server/`.
- Live `SavedDesigns` CMS schema & item check via Wix MCP `ExecuteWixAPI` (`permissions` + saved item read-back).
- Live browser verification at `1440×900` and `390×844` on `/products/kix-court-1-retro` and `/account` with screenshots confirming:
  - 3D `Customize` panel opens and recolors individual shoe parts live from the picked colorway.
  - Proportional `conic-gradient` circle swatch renders beside the color variant swatches.
  - Signed-in member saves design -> `Design code` populated -> design appears on `/account` -> `Open in 3D` reopens `/products/kix-court-1-retro?design=<id>` with saved part colors restored -> delete removes it.
  - PostHog `track()` fires customizer/saved-design events with no raw design-name text.

## Risks and open questions

- **No PostHog MCP connected:** Customizer analytics events will be verified via `window.posthog.capture` network/stub inspection in the browser, matching Plans 08 and 10.
- **Browser Wix Data member token:** `@wix/astro`'s browser runtime sets `wixSession` context for `ambientFetch`; live testing with a real signed-in member session will confirm `SITE_MEMBER` insert and `SITE_MEMBER_AUTHOR` query/get/delete on `SavedDesigns`.

## Result

Built the 3D Sneaker Customizer, proportional multi-color circle swatch, `Design code` auto-fill, and member-owned `SavedDesigns` persistence across `/products/[slug]` and `/account` (`src/wix/storefront/customizer.ts`, `src/wix/storefront/saved-designs.ts`, `src/components/ui/react/ProportionalSwatch.tsx`, `src/components/storefront/CustomizerPanel.tsx`, `src/components/storefront/Sneaker3DCanvas.tsx`, `src/components/storefront/ProductDetailView.tsx`, `src/components/members/AccountView.tsx`, `src/scripts/analytics.ts`, `src/styles/global.css`, `src/styles/site.css`).

What differed from the initial plan and lessons learned:
- **Side-by-side scroll-free placement:** Initially placed `CustomizerPanel` below `.pdp-stage` inside `.pdp-stage-wrap`; moved it into `.pdp-buy` directly under the Color swatches and made `.pdp-gallery` `position: sticky; top: 24px;` above `900px`, with compact pill chips and `24px` palette swatches so the 3D sneaker and full `Customize` card sit side-by-side at `1440×900` (`scrollY = 0`) without scrolling.
- **Rules of Hooks cleanup:** Moved `handle3DFallback`, the 20s timeout `useEffect`, `handle3DLoaded`, `handle3DInteract`, and `handle3DError` above the early `if (d.notFound)` / `if (!product)` returns in `ProductDetailView.tsx` alongside the new customizer/member hooks.
- **Native color picker analytics:** Attached a native `"change"` event listener to `<input type="color">` so 3D previews update smoothly on drag while `track("product_3d_part_colored")` fires only once committed.
- **Verified live vs. pending sign-in check:** `SavedDesigns` collection created and schema-verified (`SITE_MEMBER` insert, `SITE_MEMBER_AUTHOR` read/update/remove); live browser verification at `1440×900` (`scrollY = 0`) and `390×844` confirmed 3D per-part recoloring, proportional `conic-gradient` circle swatch, preset/custom switching, zero horizontal overflow, signed-out `Sign in to save` prompt, PostHog `200` telemetry, `npx tsc --noEmit` exit `0`, `npm run build` exit `0`, and `WORKER_3D_HITS=0`. The authenticated `Save Design -> /account -> Open in 3D (?design=) -> Delete` flow is wired against `SavedDesigns` and ready for live testing once signed in as a member.
