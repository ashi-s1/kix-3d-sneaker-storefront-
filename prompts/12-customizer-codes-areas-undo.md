# 12 · Deterministic Design Codes, Real Geometry Proportions & Undo Delete

Status: done

<!-- User explicitly instructed: "build the missing part now" after reviewing the gap list. -->

**Request:** build the missing part now

## Goal

Upgrade the 3D sneaker customizer so every custom colorway produces a short, reversible, shareable `KX<colorway>-<partKeys>` design code from a fixed 16-color palette (usable by guests and members alike on `?design=` URLs and cart line items), size the proportional circle swatch by real 3D mesh triangle surface area, prevent duplicate saves (`"Already saved"`), support 5-second Undo on saved-design deletion, and showcase the proportional design swatch on `/design-system`.

## Decisions

- Decision: Lock customizer color picks to a 16-color palette with 1-character keys (omitting `O`, with `0` = original colorway color) so every custom combination encodes deterministically into `KX<colorway>-<partKeys>` (`<= 20` chars for `Design code`) and round-trips without authentication.
- Decision: Measure real 3D triangle surface area per mesh node inside `SneakerMesh` (`Sneaker3DCanvas.tsx`) and pass `partAreas` through `onLoaded` to weight `buildProportionalSlices` (falling back to node count if 3D hasn't loaded yet).
- Decision: Sync `?design=KX...` in the browser URL via `history.replaceState` as the shopper customizes, auto-fill the `Design code` modifier for both guests and signed-in members, and display `"This design couldn't be opened."` for invalid `?design=` codes.
- Decision: Prevent duplicate CMS entries when saving an already-saved design (`"Already saved"` banner) and defer `deleteSavedDesign()` behind a shared 5-second `Undo` hook (`useUndoDelete.ts`) across `CustomizerPanel` and `AccountView`.
- Decision: Showcase the proportional design swatch in `InteractiveSelectors` (`/design-system`) and include `design_code` on `product_added_to_cart` in `analytics.ts` for deterministic `KX...` codes.

## Steps

- [x] 1. Update `src/wix/storefront/customizer.ts` with the 16-color keyed palette (`0` = original, no `O`), `encodeDesignCode`, `decodeDesignCode`, and area-weighted `buildProportionalSlices`.
- [x] 2. Update `src/components/storefront/Sneaker3DCanvas.tsx` to measure per-mesh triangle surface areas (`partAreas`) and pass them via `onLoaded`.
- [x] 3. Create `src/hooks/storefront/useUndoDelete.ts`, update `src/components/storefront/CustomizerPanel.tsx` (16-color + `Original` swatches, `"Already saved"`, 5s `Undo` delete), and update `src/components/members/AccountView.tsx` (5s `Undo` delete).
- [x] 4. Update `src/components/storefront/ProductDetailView.tsx` (live `?design=` URL sync, guest + member `Design code` auto-fill, invalid `?design=` handling, `partAreas` state, `"Already saved"` check), `src/components/design-system/InteractivePreviews.tsx`, and `src/scripts/analytics.ts`.
- [x] 5. Verify round-trip encoding/area slices across all 12 models, `npx tsc --noEmit`, `npm run build`, and live browser checks at `1440px` and `390px`.

## Result

Built deterministic 16-color `KX...` design codes, real 3D geometry surface-area slice proportions, guest-and-member `?design=` URL & `Design code` cart sync, `"Already saved"` duplicate detection, 5-second `Undo` delete (`useUndoDelete.ts`), `/design-system` proportional swatch display, and `design_code` on `product_added_to_cart`.

- **Verified:** `verify-customizer-codec.mjs` passed 2,019 encode/decode round-trips & `100%` pie slice sums across all 12 catalog models (`O` rejected). Live browser verification confirmed `17` swatches (`Original` + 16 keys, zero `<input type="color">`), `KX1-0KY000` with geometry-area slices (`42%`, `33%`, `15%`, `11%`) fitting side-by-side at `1440×900`, `Add to Cart` HTTP `200` (`Shopping bag (1 items)`), `Reset` cleanup, guest `?design=` deep-links on `kix-court-1-retro` & `kix-tempo-run`, invalid `?design=KX1-INVALID99` error `"This design couldn't be opened."`, `/design-system` `Selectors` swatch, `390×844` zero horizontal overflow, `npx tsc --noEmit` exit `0`, `npm run build` exit `0`, and `WORKER_3D_HITS=0`.
- **Not tested live:** Signed-in `"Already saved"` banner and 5s `Undo` delete flow in the browser (session signed out), and `/cart` page inspection (`/cart` returns `404` as it hasn't been built yet).
