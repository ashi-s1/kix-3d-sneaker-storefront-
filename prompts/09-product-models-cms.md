# 09 · Upload 3D Models & Populate `ProductModels` CMS

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** The Kix catalog in the seed folder has an optimized 3D model and color data for every product. Upload each model to Wix Media and save it in a ProductModels CMS collection with its product, its parts and its color presets, following the catalog's README and using the wix manage skill / browser before doing the rest.

## Goal

Upload all 12 optimized `.glb` sneaker models from `.seed/kix-catalog/products/<slug>/model.glb` (1.77 MB–4.53 MB each, zero Wix AI credits) to Wix Media Manager and store their public `static.wixstatic.com` URLs, part-to-zone mappings, rotation/metadata, and live color-choice presets in a `ProductModels` Wix CMS collection on site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`, ready for the future 3D customizer without altering any storefront UI yet.

## Out of scope

- Building or enabling the interactive 3D WebGL sneaker viewer or `3D` / `3D View` controls on `/products/[slug]` (handled in a subsequent 3D customizer plan).
- Creating the member-owned `SavedDesigns` CMS collection (handled in the 3D customizer / saved designs plan).
- Modifying existing Wix Stores products, categories, or images.
- Running `npm run release` without explicit user confirmation.

## Decisions

- Decision: Check the live Wix Dashboard (`wix-cms/` and `wix-stores/products`) in the browser first before creating anything (user-selected A1); confirmed `15` built-in app collections (`ProductModels` absent) and all `12` Kix products present.
- Decision: Create `ProductModels` with `_id = productId` (per `.seed/kix-catalog/README.md`) plus `productId` (`TEXT`), `productSlug` (`TEXT`), `productName` (`TEXT`), `modelUrl` (`URL`), `rotateYDegrees` (`NUMBER`), `madeFromColor` (`TEXT`), `zones` (`ARRAY_STRING`), `parts` (`ARRAY` of `{ node, zone, label }`), and `presets` (`ARRAY` of `{ choiceId, color, zones }`), with `read: "ANYONE"` and `insert`/`update`/`remove: "ADMIN"` (user-approved A2).
- Decision: Query live Wix Stores products via `POST /stores/v3/products/query` inside `.seed/seed-models.mjs` rather than reading only `.seed/seed-ids.json`, so `productId` and each color option's `choiceId` match the live store even if IDs ever change.
- Decision: Upload each `model.glb` via `POST /site-media/v1/files/generate-upload-url` (`mimeType: "model/gltf-binary"`, `fileName: "<slug>-<sha1_8>.glb"`, `filePath: "/3d-models"`, `private: false`) + binary `PUT` + `GET /site-media/v1/files/get-file-by-id` polling for `operationStatus === "READY"` (with `POST /site-media/v1/files/search` reuse by deterministic hashed filename so re-runs are idempotent and never upload duplicates).
- Decision: Do not write `.seed/seed-models.mjs` until this plan is approved; check `npx tsc --noEmit` and `npm run build` at close-out per `AGENTS.md`.

## Context

- `AGENTS.md`: `Other data (3D model links, saved designs)` uses Wix CMS site collections (`POST /wix-data/v2/collections`) keyed by product ID; `.seed/` is git-ignored; stop for approval before building.
- `.seed/kix-catalog/README.md` (lines 67–91) and `.seed/kix-catalog/products/<slug>/product.json`: 12 `.glb` files (all < 5 MB; largest `kix-pacer-2` at 4,752,176 bytes), `rotateYDegrees`, `madeFromColor`, `zones`, `parts[]` (`mesh`, `zone`, `label`), and `colorPresets[]` (`color`, `zones`).
- `wix-manage` recipes read:
  - `references/media/upload-media-to-wix.md` (`POST /site-media/v1/files/generate-upload-url`, `PUT` binary upload, `GET /site-media/v1/files/get-file-by-id`, `POST /site-media/v1/files/search`).
  - `references/cms/cms-schema-management.md` (`GET /wix-data/v2/collections`, `POST /wix-data/v2/collections`).
  - `references/cms/cms-data-items-crud.md` (`POST /wix-data/v2/bulk/items/save`, `POST /wix-data/v2/items/query`).
  - `references/cms/cms-dashboard-navigation.md` (`wix-cms/data/{collectionId}`).
- Wix MCP `SearchWixAPISpec` verified:
  - `MediaType` includes `MODEL3D`; `GenerateFileUploadUrlRequest` supports `mimeType`, `fileName`, `filePath`, `private`.
  - `CreateDataCollectionRequest` supports `TEXT`, `URL`, `NUMBER`, `ARRAY_STRING`, `ARRAY`, and `permissions.read: "ANYONE"`.
- Browser pre-check completed via `browser` subagent (`https://manage.wix.com/dashboard/adcfe38a-0508-40cc-a1a9-2c68ee7c023e/wix-cms/` and `wix-stores/products`): confirmed 15 collections (no `ProductModels`) and 12 Kix products.

## Approach

1. **Auth & Catalog Read (`.seed/seed-models.mjs`):**
   - Reuse `makeCtx()` from `node_modules/@wix/agent-skills/skills/wix-headless-templates/storefront/seed/seed-storefront.mjs` (`siteId` from `wix.config.json`, site token via Wix CLI).
   - Load `.seed/kix-catalog/catalog.json` and each `products/<slug>/product.json`.
   - Query live products via `POST /stores/v3/products/query` to map each `slug` → `{ productId, name, colorChoiceMap: Map<colorName, choiceId> }`. Fail loudly if any of the 12 slugs or any preset's color name is missing.
2. **Idempotent 3D Model Upload to Wix Media:**
   - Compute `<slug>-<sha1(bytes).slice(0,8)>.glb` per model.
   - Check `POST /site-media/v1/files/search` (`search: displayName`, `rootFolder: "MEDIA_ROOT"`, `mediaTypes: ["MODEL3D"]`) — if a non-FAILED file with matching `displayName` and `url` exists (or after polling `PENDING` → `READY`), reuse `{ id, url }`.
   - Otherwise call `POST /site-media/v1/files/generate-upload-url` with `{ mimeType: "model/gltf-binary", fileName: displayName, filePath: "/3d-models", private: false }`, `PUT` the raw `.glb` buffer with `Content-Type: model/gltf-binary`, and poll `GET /site-media/v1/files/get-file-by-id?fileId=...` until `operationStatus === "READY"`. Upload with concurrency `2`.
3. **Create/Verify `ProductModels` CMS Collection:**
   - Check `GET /wix-data/v2/collections?fields=displayName,plugins`.
   - If `ProductModels` does not exist, call `POST /wix-data/v2/collections` with:
     - `id: "ProductModels"`, `displayName: "ProductModels"`, `displayField: "productName"`
     - `permissions: { insert: "ADMIN", update: "ADMIN", remove: "ADMIN", read: "ANYONE" }`
     - `fields`: `productId` (`TEXT`, required), `productSlug` (`TEXT`, required), `productName` (`TEXT`, required), `modelUrl` (`URL`, required), `rotateYDegrees` (`NUMBER`), `madeFromColor` (`TEXT`), `zones` (`ARRAY_STRING`), `parts` (`ARRAY`), `presets` (`ARRAY`).
4. **Upsert & Verify 12 Items:**
   - Build 12 items with `id: product.id` and `data`:
     - `productId`, `productSlug`, `productName`, `modelUrl`, `rotateYDegrees`, `madeFromColor`, `zones`
     - `parts`: `model.parts.map(p => ({ node: p.mesh, zone: p.zone, label: p.label }))`
     - `presets`: `model.colorPresets.map(pr => ({ choiceId: colorChoiceMap.get(pr.color), color: pr.color, zones: pr.zones }))`
   - Call `POST /wix-data/v2/bulk/items/save` with `returnEntity: true`.
   - Read back all items via `POST /wix-data/v2/items/query` (`limit: 50`) and perform an HTTP `HEAD` check on every `modelUrl` to verify public delivery (`200 OK`).

## Steps

- [x] 1. Create `.seed/seed-models.mjs` implementing idempotent `.glb` upload to Wix Media Manager (`/3d-models`), `ProductModels` collection creation (`POST /wix-data/v2/collections`), and `bulk/items/save` upsert mapped to live product IDs and `choiceId`s. (check: script passes syntax check `node --check .seed/seed-models.mjs`)
- [x] 2. Run `node .seed/seed-models.mjs` against site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e` and confirm 12 `MODEL3D` files `READY`, `ProductModels` collection created, and 12 items saved with 0 failures. (check: script exits 0 with 12/12 `READY` URLs and 12/12 CMS rows)
- [x] 3. Run read-only API verification (query `ProductModels` items, verify `_id === productId`, non-empty `parts`, valid `choiceId`s in `presets`, `HEAD` 200 on every `modelUrl`) and inspect `ProductModels` in the Wix Dashboard browser (`https://manage.wix.com/dashboard/adcfe38a-0508-40cc-a1a9-2c68ee7c023e/wix-cms/data/ProductModels`), plus run `npx tsc --noEmit` and `npm run build`. (check: all 12 rows & URLs verified, dashboard screenshot confirms 12 items, `tsc` & `build` exit 0)

## Files

- Create: `.seed/seed-models.mjs` (git-ignored)
- No application source files in `src/` are modified.

## Acceptance criteria

- WHEN `node .seed/seed-models.mjs` finishes THE SITE SHALL have all 12 `model.glb` files stored in Wix Media Manager (`operationStatus: "READY"`, `mediaType: "MODEL3D"`, reachable via HTTPS `HEAD` 200).
- WHEN querying the `ProductModels` CMS collection THE SITE SHALL return 12 items where each item's `_id` equals its Wix Stores `productId`, with `productSlug`, `productName`, `modelUrl`, `rotateYDegrees`, `madeFromColor`, `zones`, `parts` (`node`, `zone`, `label`), and `presets` (mapped to live Wix Stores color `choiceId`s) intact and readable by `ANYONE`.
- WHEN re-running `node .seed/seed-models.mjs` THE SCRIPT SHALL reuse existing Media Manager files and upsert by `_id` without creating duplicate files or rows.

## Verification

- `node .seed/seed-models.mjs` output showing 12 uploaded/reused `MODEL3D` files and 12 saved CMS rows.
- Read-only verification script querying `POST /wix-data/v2/items/query` on `ProductModels` and `HEAD` checking each `modelUrl` + checking `read: ANYONE` schema.
- Wix Dashboard browser inspection of `https://manage.wix.com/dashboard/adcfe38a-0508-40cc-a1a9-2c68ee7c023e/wix-cms/data/ProductModels` via `browser` subagent with screenshot evidence.
- `npx tsc --noEmit` and `npm run build` exit `0`.

## Risks and open questions

- None remaining for this seed; frontend 3D viewer integration (`ProductModels` + `SavedDesigns`) will be planned separately.

## Result

Uploaded all 12 optimized `.glb` sneaker models from `.seed/kix-catalog/products/<slug>/model.glb` to Wix Media Manager (`/3d-models`) and populated the `ProductModels` Wix CMS collection on site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`.

What differed from the initial draft and lessons learned:
- `readAllProducts(ctx)` in `seed-storefront.mjs` omits `options` (`choiceId`s), which failed the first run before writing any CMS rows; switching `.seed/seed-models.mjs` to query `POST /stores/v3/products/query` directly without restricting `fields` resolved all live `productId` and `Color` `choiceId` mappings cleanly.
- Re-running `.seed/seed-models.mjs` after the fix demonstrated Media Manager idempotency (`reused: true` for all 12 `MODEL3D` files) and upserted all 12 rows (`totalSuccesses: 12`, `totalFailures: 0`).
- Read-back verification confirmed `read: "ANYONE"`, `12/12` items with `_id === productId`, valid `parts` and `presets`, HTTP `HEAD 200` on every `https://static.wixstatic.com/3d/...glb` URL, Wix Dashboard browser screenshot (`final_step_20.png`) showing all 12 items, and `npx tsc --noEmit` + `npm run build` exiting `0`.

One short prompt that would reproduce this in one pass:
"Inspect the Wix CMS and Stores dashboard in the browser first, then create `.seed/seed-models.mjs` to idempotently upload all 12 `.seed/kix-catalog/products/*/model.glb` files to Wix Media (`/3d-models`), create the `ProductModels` CMS collection (`read: ANYONE`, `_id = productId` plus `productId`, `productSlug`, `productName`, `modelUrl`, `rotateYDegrees`, `madeFromColor`, `zones`, `parts`, `presets`), populate all 12 items from live `POST /stores/v3/products/query` `choiceId`s, and verify via CMS read-back, `HEAD` checks, and the Wix Dashboard browser."
