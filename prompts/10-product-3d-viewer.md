# 10 · Product Detail 3D Viewer (`ProductModels` + React Three Fiber)

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** `@[d:\Kix\kix\kix-assets\prompt-assets\wix-details.png]` Turn on the 3D view on the product page, using the attached design. The 3D button and the 3D View thumbnail should open a React Three Fiber viewer that loads the shoe's model from Wix in the color the shopper picked, and show the photos if 3D can't load. track viewer use with the Posthug instrument product analytics skill and report 3d errors with the instrument error tracking skill

## Goal

Enable the `3D` button and `3D View` thumbnail on `/products/[slug]` (`wix-details.png`) so shoppers can toggle the main stage into an interactive React Three Fiber 3D viewer that lazily loads the sneaker's `.glb` model from Wix Media via the `ProductModels` CMS collection, frames and orbits the shoe on the floor, tints its parts to match the selected colorway swatch in real time, falls back gracefully to product photos when WebGL or model loading fails, and tracks 3D viewer usage and 3D errors via PostHog (`track()` + `captureException()`).

## Out of scope

- Interactive per-part custom color picker drawer or saving custom colorways to a `SavedDesigns` CMS collection (handled in a dedicated 3D customizer plan).
- Editing `ProductModels` schema or re-uploading `.glb` files (already completed in Plan 09).
- Running `npm run release` without explicit user confirmation.

## Decisions

- Decision: Install `three@0.170.0`, `@react-three/fiber@^8.17.10`, `@react-three/drei@^9.122.0`, and dev `@types/three@0.170.0` (user-approved A1), matching the installed React `18.3.1` major per `AGENTS.md` (R3F v9 requires React 19).
- Decision: Toggle 3D inline inside `.pdp-stage` via the `3D` button and `3D View` thumbnail, keeping color swatches synced live to the 3D presets and reverting automatically to product photos with a concise inline notice on WebGL/load errors (user-approved A2).
- Decision: Load `Sneaker3DCanvas.tsx` lazily behind `React.lazy` + `!import.meta.env.SSR` only when the shopper activates 3D mode, list `three`, `three/examples/jsm/libs/meshopt_decoder.module.js`, `@react-three/fiber`, and `@react-three/drei` in `astro.config.mjs` `vite.optimizeDeps.include`, use the bundled `MeshoptDecoder` from `three` (`EXT_meshopt_compression` in all 12 GLBs), and light procedurally with `<Environment>` + `<Lightformer>` + `<ContactShadows>` so zero decoders or HDR environment maps load from CDNs (`AGENTS.md`).
- Decision: Frame each loaded sneaker model manually with `THREE.Box3` (`min.y = 0`, X/Z centered, `rotateYDegrees` applied) rather than `drei <Bounds>`, because `AGENTS.md` notes `<Bounds>` misframes floor-standing shoes.
- Decision: Fetch `ProductModels` on SSR via `wixFetch` (`GET /wix-data/v2/items/${productId}?dataCollectionId=ProductModels`) in `src/pages/products/[slug].astro` (+1 sub-request, total still ≤ 8 of 20), and instrument client-side PostHog events (`product_3d_opened`, `product_3d_loaded`, `product_3d_color_changed`, `product_3d_closed`) plus `captureError()` (`posthog.captureException`) verified in headless Edge CDP (user-approved A3; no PostHog MCP connected).

## Context

- `AGENTS.md`: React 18 → R3F v8; lazy island behind `import.meta.env.SSR`; no CDN decoders/env maps; manual floor `Box3` framing; `vite.optimizeDeps.include`; fall back to photos when WebGL unavailable; `npx tsc --noEmit` + `npm run build`; 1440px & 390px visual checks.
- Design reference: [kix-assets/prompt-assets/wix-details.png](file:///d:/Kix/kix/kix-assets/prompt-assets/wix-details.png) (`3D View` thumbnail in `.pdp-thumbs` and bottom-center `3D` pill in `.pdp-stage`).
- Earlier plans: [prompts/08-product-detail-page.md](file:///d:/Kix/kix/prompts/08-product-detail-page.md) (`/products/[slug]`, `ProductDetailView.tsx`), [prompts/09-product-models-cms.md](file:///d:/Kix/kix/prompts/09-product-models-cms.md) (`ProductModels` CMS schema & 12 `EXT_meshopt_compression` GLBs).
- Existing files read: `package.json`, `astro.config.mjs`, `src/pages/products/[slug].astro`, `src/components/storefront/ProductDetailView.tsx`, `src/wix/sdk.ts`, `src/components/posthog.astro`, `src/scripts/analytics.ts`, `src/styles/global.css`, `src/styles/site.css`.

## Approach

### 1. Dependencies & Vite Optimization (`package.json`, `astro.config.mjs`)
- Install `three@0.170.0`, `@react-three/fiber@^8.17.10`, `@react-three/drei@^9.122.0`, and `-D @types/three@0.170.0` via `npm install --ignore-scripts --no-audit --no-fund`.
- Add `"three"`, `"three/examples/jsm/libs/meshopt_decoder.module.js"`, `"@react-three/fiber"`, and `"@react-three/drei"` to `vite.optimizeDeps.include` in `astro.config.mjs`.

### 2. `ProductModels` CMS Reader (`src/wix/storefront/product-models.ts`, `src/pages/products/[slug].astro`)
- Export `ProductModelPart`, `ProductModelPreset`, `ProductModelData`, and `fetchProductModel(productId)`.
- Query `GET /wix-data/v2/items/${encodeURIComponent(productId)}?dataCollectionId=ProductModels` via `wixFetch`:
  - Return `{ model: null, error: null }` on 404.
  - Normalize `dataItem.data` (`productId`, `productSlug`, `productName`, `modelUrl`, `rotateYDegrees`, `madeFromColor`, `zones`, `parts`, `presets`).
  - On non-404 errors, return `{ model: null, error: message }` so SSR never crashes and client can report `model_fetch_failed` to PostHog if 3D is attempted.
- In `src/pages/products/[slug].astro`, fetch `fetchProductModel(product.id)` in parallel with recommendations and pass `productModel` and `productModelError` to `ProductDetailView`.

### 3. Lazy R3F 3D Viewer (`src/components/storefront/Sneaker3DCanvas.tsx`)
- Export `isWebGLAvailable()` helper (tests `canvas.getContext("webgl2") || canvas.getContext("webgl")` safely on client).
- Export `Sneaker3DCanvas` (default + named export for `React.lazy`):
  - Wrap `<Canvas>` in a React `ErrorBoundary` that invokes `onError(err, "canvas_render_error")` on render/GLTF errors.
  - Configure `<Canvas dpr={[1, 2]} camera={{ fov: 38, near: 0.1, far: 50, position: [0, 0.9, 3.2] }} gl={{ antialias: true, alpha: true }} onCreated={({ gl }) => { gl.domElement.addEventListener("webglcontextlost", ...); }}>`.
  - Use `useGLTF(model.modelUrl, false, false, (loader) => loader.setMeshoptDecoder(MeshoptDecoder))` with `MeshoptDecoder` from `three/examples/jsm/libs/meshopt_decoder.module.js`.
  - Clone `scene` once and clone each `Mesh`'s material (`mesh.material = mesh.material.clone()`) so cached scenes stay clean.
  - Frame standing on `y = 0`: apply `rotateYDegrees`, normalize max dimension to `2.1` world units, center X/Z at `0`, seat `min.y = 0`, and point `OrbitControls` (`enablePan={false}`, `enableDamping`, `minDistance={2.0}`, `maxDistance={5.2}`, `maxPolarAngle={Math.PI * 0.48}`) at `[0, height * 0.45, 0]`.
  - Apply active color preset (`presets.find(p => p.choiceId === selectedChoiceId) ?? presets.find(p => p.color === model.madeFromColor) ?? presets[0]`): traverse `clonedScene`, match `mesh.name` in `parts` → `zone`, set `material.color.set(preset.zones[zone])`.
  - Light with local studio lights + `<Environment resolution={128}>` containing `<Lightformer>` panels + `<ContactShadows position={[0, 0.002, 0]} opacity={0.28} scale={5} blur={2.4} />` (zero CDN URLs).
  - Fire `onLoaded({ meshCount, loadMs })` once the scene mounts and `onColorApplied` whenever the preset updates.

### 4. PDP Stage Toggle, Photo Fallback & PostHog (`ProductDetailView.tsx`, `posthog.astro`, `analytics.ts`, `global.css`, `site.css`)
- Update `src/components/posthog.astro`: add `captureException` to the inline stub method list `o`.
- Update `src/scripts/analytics.ts`:
  - Add `product_3d_opened`, `product_3d_loaded`, `product_3d_color_changed`, and `product_3d_closed` to `AnalyticsEventMap`.
  - Add `captureError(error: unknown, properties?: Record<string, unknown>): void` calling `window.posthog?.captureException?.(err, properties)` inside `try/catch`.
- Update `src/styles/global.css` & `src/styles/site.css`:
  - Enable `.kix-thumb-item` for `3D View` (removing `--disabled` when `productModel` exists, using active border when `viewMode === "3d"`).
  - Style enabled `.kix-3d-trigger` hover/active states (`kix-3d-trigger--active` dark/outlined toggle) and `.pdp-stage-3d-canvas`, `.pdp-stage-3d-status`, and `.pdp-stage-3d-hint`.
- Update `src/components/storefront/ProductDetailView.tsx`:
  - Lazy-load `Sneaker3DCanvas` via `React.lazy` guarded by `!import.meta.env.SSR && viewMode === "3d"`.
  - Clicking either the bottom-center `3D` button or `3D View` thumbnail activates `viewMode === "3d"` (unless `!productModel` or `webglFailed`, in which case it stays on photos, shows the subtle fallback notice, and calls `captureError`). Clicking `3D` again while in 3D mode (or any photo thumbnail) returns to `"photos"`.
  - While in `"3d"`, keep the stage showing the 3D canvas (with the selected colorway photo behind a crisp loading overlay until `onLoaded` fires), hide photo-only `<` / `>` and photo-expand buttons, and recolor live on swatch clicks.
  - On `isWebGLAvailable() === false`, GLTF load error, or ErrorBoundary catch: call `captureError(err, { surface: "product_3d_viewer", reason, product_id, product_slug })`, set `viewMode` back to `"photos"`, and display the inline photo-fallback `AlertBanner`.
  - Update the `Custom Design Code` side-note copy to reflect that 3D colorway preview is active.

## Steps

- [x] 1. Install `three@0.170.0`, `@react-three/fiber@^8.17.10`, `@react-three/drei@^9.122.0`, and `-D @types/three@0.170.0`, and add the 3D packages + `meshopt_decoder.module.js` to `vite.optimizeDeps.include` in `astro.config.mjs`. (check: `npm ls three @react-three/fiber @react-three/drei --depth=0` succeeds)
- [x] 2. Add `captureException` to the stub in `src/components/posthog.astro`, extend `src/scripts/analytics.ts` with 3D events + `captureError()`, and create `src/wix/storefront/product-models.ts` wired into `src/pages/products/[slug].astro`. (check: `npx tsc --noEmit` passes)
- [x] 3. Create `src/components/storefront/Sneaker3DCanvas.tsx` (WebGL probe, ErrorBoundary, `useGLTF` + local `MeshoptDecoder`, manual floor `Box3` + `rotateYDegrees` framing, procedural `<Lightformer>` `<Environment>`, live preset recoloring) and update `src/styles/global.css`, `src/styles/site.css`, and `src/components/storefront/ProductDetailView.tsx` for lazy 3D toggle + photo fallback + PostHog tracking. (check: `npx tsc --noEmit` and `npm run build` exit 0 and `three` is absent from server bundle chunks)
- [x] 4. Verify live on `http://localhost:4321/products/kix-court-1-retro` (and `kix-circuit-trainer`) at `1440px` and `390px`: test `3D` button + `3D View` thumbnail, confirm `.glb` loads from `static.wixstatic.com` with zero CDN decoder/HDR requests, test colorway swatch recoloring in 3D, test OrbitControls drag & photo toggle, verify photo fallback + `posthog.captureException` when WebGL / model load fails, inspect `window.posthog.capture` 3D events, compare screenshots against `wix-details.png`, fix any visual issues, and re-run `npx tsc --noEmit` + `npm run build`. (check: screenshots + `tsc --noEmit` + `npm run build` pass)

## Files

- Create: `src/wix/storefront/product-models.ts`, `src/components/storefront/Sneaker3DCanvas.tsx`, `src/components/storefront/ViewerErrorBoundary.tsx`
- Change: `package.json`, `package-lock.json`, `astro.config.mjs`, `src/components/posthog.astro`, `src/scripts/analytics.ts`, `src/pages/products/[slug].astro`, `src/components/storefront/ProductDetailView.tsx`, `src/styles/global.css`, `src/styles/site.css`

## Acceptance criteria

- WHEN `/products/[slug]` renders for any seeded Kix sneaker THE SITE SHALL keep `three` out of the server bundle and initial page payload, loading `Sneaker3DCanvas` and the Wix Media `.glb` lazily only when the shopper clicks `3D` or `3D View`.
- WHEN the shopper clicks `3D` or the `3D View` thumbnail THE SITE SHALL render the interactive React Three Fiber viewer inside `.pdp-stage` framed on the floor, tinted in the currently picked color preset (or `madeFromColor` if none picked yet), updating live when a color swatch is clicked, and returning to photos on clicking `Photos` / any photo thumbnail.
- WHEN WebGL is unavailable, `ProductModels` has no entry, or GLTF loading/rendering throws THE SITE SHALL fall back cleanly to product photos with a clear inline notice and report the error via `posthog.captureException`.
- WHEN the shopper opens, loads, switches colors in, or closes the 3D view THE SITE SHALL capture `product_3d_opened`, `product_3d_loaded`, `product_3d_color_changed`, and `product_3d_closed` via `track()` in `src/scripts/analytics.ts`.
- WHEN inspected at `1440px` and `390px` THE SITE SHALL match `wix-details.png` with zero horizontal overflow and pass `npx tsc --noEmit` and `npm run build`.

## Verification

- Run `npx tsc --noEmit` and `npm run build` after the final edit and confirm `dist/server` contains no `three` bundle.
- Verify live in headless Edge CDP on `http://localhost:4321/products/kix-court-1-retro` at `1440×900` and `390×844`:
  - Confirm `three` is not loaded until `3D` or `3D View` is clicked.
  - Open 3D view, confirm non-blank WebGL canvas rendering the sneaker from `static.wixstatic.com/3d/...glb`, zero CDN requests (`gstatic`, `raw.githack`, etc.), switch color swatch (`Team Red / White` → `Black / Sail`) and confirm pixel/material update, drag to orbit, and switch back to photos.
  - Test fallback path (mock GLTF failure / WebGL unavailable) and confirm photos render + `window.posthog.captureException` is called.
  - Inspect captured `window.posthog.capture` calls (`product_3d_opened`, `product_3d_loaded`, `product_3d_color_changed`, `product_3d_closed`) and compare 1440px/390px screenshots against `wix-details.png`.

## Risks and open questions

- **No PostHog MCP connected:** Client-side `POST https://us.i.posthog.com/i/v0/e/` requests (`200`) were observed live during 3D interactions; exact event payloads (`product_3d_opened`, `product_3d_loaded`, `product_3d_color_changed`, `product_3d_closed`) and `captureException` telemetry were not inspected inside the browser JS context because `webview_browser` does not support `page.evaluate()`, and should be confirmed in the PostHog Activity / Error Tracking UI.
- **Meshopt WASM / JS decoder size:** Using `three-stdlib`'s local bundled `MeshoptDecoder` (`useGLTF(url, false, true)`) loads with zero external CDN requests.

## Result

Enabled the interactive React Three Fiber 3D viewer on `/products/[slug]` (`src/components/storefront/Sneaker3DCanvas.tsx`, `src/components/storefront/ViewerErrorBoundary.tsx`, `src/components/storefront/ProductDetailView.tsx`, `src/wix/storefront/product-models.ts`, `src/pages/products/[slug].astro`) backed by `ProductModels` in Wix CMS and Wix Media `.glb` files.

What was refined during implementation and follow-up comparison:
- **Outer `ViewerErrorBoundary` & 20s timeout:** Wrapped `<React.Suspense><LazySneaker3DCanvas /></React.Suspense>` in `ViewerErrorBoundary.tsx` (zero `three` imports) so failed lazy chunk downloads (`chunk`) and render/GLTF errors (`load`/`render`) are caught cleanly, paired with a 20-second loading timeout (`timeout`) and `useGLTF.clear(modelUrl)` on unmount when incomplete so retrying genuinely re-fetches.
- **Retryable transient errors vs. WebGL-off disable:** Only `webgl_unavailable` (and missing `ProductModels`) disables `3D` / `3D View` with a tooltip and fires `product_3d_fallback` without error spam; transient failures (`load`, `chunk`, `timeout`, `context_lost`, `render`) return to photos with an inline notice, report via `captureError(..., { feature: "3d_viewer", stage })`, and keep `3D` / `3D View` clickable to retry.
- **Slow auto-turn & frameloop:** Added `OrbitControls` `autoRotate` (`autoRotateSpeed={0.75}`) which pauses on first user orbit/zoom (`frameloop` switches from `"always"` to `"demand"` while `<ContactShadows frames={1} resolution={256} />` bakes once), paired with `[2.4, 1.5, 4.1]` camera framing.
- **6 `product_3d_*` events + `viewed_3d`:** Extended `src/scripts/analytics.ts` with `product_3d_opened`, `product_3d_loaded`, `product_3d_interacted`, `product_3d_color_changed`, `product_3d_closed`, `product_3d_fallback`, plus `viewed_3d: boolean` on `product_added_to_cart`.
- **CSS & unmount fixes:** Fixed `.pdp-stage-3d-canvas` (`position: absolute; inset: 0`), `.kix-3d-trigger--active` text color (`var(--color-surface-card)`), mobile `.pdp-stage-wrap` order, and unmount-guarded `webglcontextlost`.
- **Final verification:** `npx tsc --noEmit` & `npm run build` exited `0`, `SERVER_3D_HITS=0` in `dist/server/`, and live browser checks passed across both `kix-court-1-retro` (`Team Red / White` + `Black / Sail` + exit/re-open + `Add to Cart`) and `kix-circuit-trainer` (`Cloud White` + `Coral Glow` at `1440×900` and `390×844`).
