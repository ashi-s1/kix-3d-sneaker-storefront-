# 13 · Cart, Hosted Checkout, Thank-You, Past Orders & Paid-Order PostHog Event

Status: done

<!-- Approved by user: "build with these results what are the missing to build by following 2 photos" -->

**Request:** Build the cart page from the attached design using Wix's cart, and send shoppers to Wix's hosted checkout with a thank you page at the end. @[d:\Kix\kix\kix-assets\prompt-assets\wix-cart.png]
Let shoppers add a customized shoe to the cart with its design code, using the wix manage skill to add a design code field to the products.
Show past orders on the account page, and use the wix app skill to add a backend event that sends every paid order to PostHog with its revenue.

## Goal

Give Kix shoppers a complete purchase loop: review cart items (including 3D `Design code` badges, changed-color dots, and `"Edit design"` links) on `/cart` matching `wix-cart.png`, apply promo codes, transition smoothly to Wix Hosted Checkout, land back on `/thank-you?orderId=...` with a real order confirmation summary, inspect paginated past orders (`10` per page) on `/account`, and automatically send deduplicated non-PII paid order revenue events (`order_paid`) to PostHog from a Wix backend event extension.

## Out of scope

- Building custom in-app payment or address forms (Wix Hosted Checkout handles payment methods, shipping calculation, tax finalization, and order creation).
- Order cancellation, refunds, or tracking-number webhook emails (merchant manages fulfillment in Wix Dashboard).
- Shipping/return policy guarantees or fake product star ratings not backed by Wix Stores data.

## Decisions

- Decision: Omit `Shop Pay` express button and product star ratings from `wix-cart.png`, show `Calculated at checkout` for Shipping in `ORDER SUMMARY`, replace unbacked `Free Shipping` / `Easy Returns` promo rows with truthful Wix Checkout & Custom Design Code notes (matching PDP), and pin a compact Checkout bar to the bottom on phones (`390px`) because `AGENTS.md` forbids invented delivery promises, ratings, and third-party brand marks.
- Decision: Keep the existing `Design code` `FREE_TEXT` modifier (`maxCharCount: 20`, verified present on all 12 live Wix Stores V3 catalog products) as-is, add an idempotent `.seed/ensure-design-code.mjs` verification script (`wix-manage` pattern), expose `productId` on `CartLine`, look up product slugs (`product-refs.ts`), and render `Design code` badges, changed-color dots (`changedColorsFromCode`), and `"Edit design"` links (`/products/<slug>?design=<code>`) on customized cart lines.
- Decision: Set `callbacks.thankYouPageUrl` to `${origin}/thank-you` and `callbacks.postFlowUrl` to `${origin}/cart` in `src/wix/storefront/cart.ts` `checkoutUrl()` so completed checkouts arrive at `/thank-you?orderId=<id>` while abandoned/canceled checkouts return to `/cart`.
- Decision: Read `/account` past orders (`10` per page with cursor pagination) and `/thank-you` order details (`orders.getOrder(orderId)`) using the shopper's own Wix session (no `auth.elevate`), mapping through a shared non-PII DTO (`src/wix/storefront/orders.ts` & `orders-core.ts`) that resolves product slugs (`product-refs.ts`) and handles empty, anonymous/unauthorized, and error/retry states cleanly.
- Decision: Add `tag` and `package` icons to both `src/components/ui/react/Icon.tsx` and `src/components/ui/Icon.astro` for promo code and order/delivery UI rows.
- Decision: Scaffold a Wix CLI `EVENT` extension via `npm run generate -- --params '{"extensionType":"EVENT","folder":"posthog-order-paid"}'` listening to `orders.onOrderPaymentStatusUpdated` (`@wix/ecom`), firing only when `order.paymentStatus === "PAID"` and `previousPaymentStatus !== "PAID"`, reading `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` from `astro:env/server` (`astro.config.mjs` `env.schema`), and sending non-PII `order_paid` capture payloads (`$insert_id` deduplicated by order ID) to PostHog.
- Decision: Ask explicit user confirmation before executing `npm run release -- --version-type major` (required to activate the project's first backend event extension on Wix).

## Context

- Plans built upon: [05-store-data-and-catalog.md](./05-store-data-and-catalog.md), [08-product-detail-page.md](./08-product-detail-page.md), [11-3d-customizer-saved-designs.md](./11-3d-customizer-saved-designs.md), [12-customizer-codes-areas-undo.md](./12-customizer-codes-areas-undo.md).
- Visual references inspected: `kix-assets/prompt-assets/wix-cart.png` and user's 2 reference result screenshots (`media_1796634143543_e6a77148.jpg`, `media_1796634150287_b6fde2c3.jpg`).
- Skills, SDK types, and live Wix catalog verified as documented in planning (`createRedirectSession` `thankYouPageUrl` / `postFlowUrl`, `@wix/ecom` `orders.onOrderPaymentStatusUpdated` / `searchOrders` / `getOrder`, `@wix/astro` backend runtime `"astro:env/server"`, all 12 products with `Design code` `FREE_TEXT` max 20 chars).

## Approach

1. **Data & Helpers (`cart.ts`, `cart-core.ts`, `types.ts`, `customizer.ts`, `product-refs.ts`, `orders-core.ts`, `orders.ts`):**
   - Update `checkoutUrl()` callback URLs to `/thank-you` and `/cart`, add `productId` to `CartLine`, and add `changedColorsFromCode()` + `extractDesignCode()` helpers.
   - Add `src/wix/storefront/product-refs.ts` to batch-resolve `productId -> { slug, imageUrl, name }` via `productsV3.queryProducts()` (cached per request/session).
   - Add `src/wix/storefront/orders-core.ts` & `src/wix/storefront/orders.ts` (`fetchMemberOrders`, `fetchOrderById`) using the visitor/member session, formatting non-PII `OrderSummary` DTOs (`number`, `createdDate`, `paymentStatus`, `fulfillmentStatus`, totals, line items with `designCode`, color/size, changed-color dots, and `"Open in 3D"`/`slug`).
   - Add `.seed/ensure-design-code.mjs` (`wix-manage`) to idempotently verify/ensure all catalog products carry the optional `Design code` (`maxCharCount: 20`) modifier.
2. **Design System Icons & Styles (`Icon.tsx`, `Icon.astro`, `global.css`, `site.css`):**
   - Add `"tag"` and `"package"` icons (`lucide-react` `Tag`, `Package`).
   - Add cart, mobile sticky checkout bar, thank-you, and paginated past-orders layout classes in `src/styles/site.css` using tokens in `src/styles/global.css`.
3. **Pages & Views (`/cart`, `/thank-you`, `/account` Past Orders, `analytics.ts`):**
   - Build `CartView.tsx` + `src/pages/cart.astro` matching `wix-cart.png`: item cards (pastel tile, title link, colorway/size lines, `Design code` badge + changed-color dots + `"Edit design"` link, `QuantityStepper`, `Remove`), sticky `ORDER SUMMARY` (`Subtotal`, `Shipping: Calculated at checkout`, `Discount`, `Fees`, `Taxes`, `Total`, `CHECKOUT` button), `PROMO CODE` card (`Input`, `APPLY`, applied coupon tag with `×` remove, truthful Wix Checkout & Custom Design Code notes), empty/loading/error states, 4-card `YOU MIGHT ALSO LIKE` recommendations grid, and pinned mobile Checkout bar (`<= 767px`).
   - Build `ThankYouView.tsx` + `src/pages/thank-you.astro` (SSR `fetchOrderById(orderId)` with graceful `"We couldn't find that order."` fallback, purchased items with `Design code` badges, totals, `refresh()` to clear bag badge, CTA links).
   - Add `OrdersList.tsx` (`10` orders per page cursor pagination, order number, date, payment status badge, total, expandable/visible line items with `Design code` & thumbnails, loading/empty/error states) inside `AccountView.tsx` (`/account`).
   - Add non-PII events in `src/scripts/analytics.ts`: `cart_viewed`, `cart_coupon_applied`, `checkout_started`, `thank_you_viewed`, `account_orders_viewed` (no typed promo codes or PII).
4. **Paid-Order Backend Event (`posthog-order-paid`, `astro.config.mjs`, `.env.example`):**
   - Add `POSTHOG_PROJECT_TOKEN` (secret optional string) and `POSTHOG_HOST` (server string, default `"https://us.i.posthog.com"`) to `astro.config.mjs` `env.schema` and document in `.env.example`.
   - Generate extension via `npm run generate -- --params '{"extensionType":"EVENT","folder":"posthog-order-paid"}'` and handle `orders.onOrderPaymentStatusUpdated` for `PAID` transitions (`previousPaymentStatus !== "PAID"`), posting `order_paid` to PostHog HTTP capture (`$insert_id` deduplication, numeric revenue + currency + `design_codes_count`, zero PII).
   - Configure Wix env (`wix env set` / `wix env pull`) and prepare for user-approved `npm run release -- --version-type major`.

## Steps

- [x] 1. Update `src/wix/storefront/types.ts`, `cart-core.ts`, `cart.ts` (`checkoutUrl` -> `/thank-you` & `/cart`, `CartLine.productId`), `customizer.ts` (`changedColorsFromCode`), `product-refs.ts`, and `orders-core.ts` / `orders.ts` (check: `npx tsc --noEmit`).
- [x] 2. Add `tag` and `package` icons in `src/components/ui/react/Icon.tsx` & `src/components/ui/Icon.astro`, add cart/thank-you/orders styles in `src/styles/site.css`, and extend `src/scripts/analytics.ts` (check: `npx tsc --noEmit`).
- [x] 3. Build `src/components/storefront/CartView.tsx` + `src/pages/cart.astro` and `src/components/storefront/ThankYouView.tsx` + `src/pages/thank-you.astro` matching `wix-cart.png` and photo details (check: `npx tsc --noEmit` & live render check).
- [x] 4. Build `src/components/members/OrdersList.tsx` (10 orders/page, design codes, member-session reads, loading/empty/error states) and wire it into `src/components/members/AccountView.tsx` (check: `npx tsc --noEmit` & live `/account` order read check).
- [x] 5. Configure `astro.config.mjs` `env.schema`, `.env.example`, sync Wix env (`POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST`), scaffold `posthog-order-paid` `EVENT` via `npm run generate`, implement paid-order PostHog handler, and add `.seed/ensure-design-code.mjs` (check: `.seed/ensure-design-code.mjs`, `npx tsc --noEmit`, `npm run build` exit `0`).
- [x] 6. Verify all checks & live browser screenshots at `1440px` and `390px`, stop any temporary dev server cleanly, update `## Result` & `Status: done`, and report cleanly including release/payment dashboard instructions under `You need to` (check: all checks green).

## Files

- Create: `src/wix/storefront/product-refs.ts`
- Create: `src/wix/storefront/orders-core.ts`
- Create: `src/wix/storefront/orders.ts`
- Create: `src/components/storefront/CartView.tsx`
- Create: `src/pages/cart.astro`
- Create: `src/components/storefront/ThankYouView.tsx`
- Create: `src/pages/thank-you.astro`
- Create: `src/components/members/OrdersList.tsx`
- Create (generated + customized): `src/backend/events/posthog-order-paid/*`, `src/extensions.ts`
- Create: `.seed/ensure-design-code.mjs`
- Change: `src/wix/storefront/types.ts`, `src/wix/storefront/cart-core.ts`, `src/wix/storefront/cart.ts`, `src/wix/storefront/customizer.ts`, `src/components/ui/react/Icon.tsx`, `src/components/ui/Icon.astro`, `src/components/members/AccountView.tsx`, `src/scripts/analytics.ts`, `src/styles/site.css`, `astro.config.mjs`, `.env.example`, `prompts/README.md`

## Acceptance criteria

- WHEN a shopper opens `/cart` with customized (`KX...`) and standard items THE SITE SHALL match `wix-cart.png` structure, render `Design code` badges + changed-color dots + `"Edit design"` links, update totals via Wix Cart estimate (`Shipping: Calculated at checkout`), apply/remove promo codes, pin mobile Checkout bar at `390px`, and show `YOU MIGHT ALSO LIKE` recommendations.
- WHEN a shopper clicks `CHECKOUT` on `/cart` THE SITE SHALL start Wix Hosted Checkout with `postFlowUrl = <origin>/cart` and `thankYouPageUrl = <origin>/thank-you`.
- WHEN a shopper visits `/thank-you?orderId=<id>` (or invalid/missing ID) THE SITE SHALL display the order summary with design codes or `"We couldn't find that order."` and refresh the header bag count.
- WHEN a signed-in member views `/account` THE SITE SHALL render paginated Past Orders (`10` per page) using their own Wix session with loading, empty, and error/retry states (anonymous visitors receive no orders).
- WHEN an order transitions to `paymentStatus: "PAID"` on a released site THE SITE SHALL fire `posthog-order-paid` once (`$insert_id`) sending `order_paid` with numeric revenue, `currency`, and `design_codes_count` (zero PII) to PostHog.

## Verification

- `npx tsc --noEmit` (`0` errors) and `npm run build` (clean build including `posthog-order-paid` event extension).
- `node .seed/ensure-design-code.mjs --check` confirming `12 present, 0 changed`.
- Live browser verification at `1440×900` and `390×844` on `/cart`, `/thank-you`, and `/account` (plus cart quantity/promo/checkout URL check, `Design code` + `"Edit design"` link, mobile pinned Checkout bar, and order session permission check).
- Major release (`npm run release -- --version-type major`) & live webhook delivery confirmation remain gated on explicit user approval + payment setup in Wix Dashboard.

## Risks and open questions

- Live hosted checkout completion and paid-order webhook firing require a major release and a connected Wix payment method + premium plan on the dashboard.

## Result

Built `/cart` matching `wix-cart.png`, Wix Hosted Checkout redirects returning to `/thank-you?orderId=...` (and `/cart` on abandon), `Design code` badges + changed-color dots + `"Edit design"` links across customized cart and order lines, paginated `/account` Past Orders (`10` per page using the member's own session), client/server PostHog events (`order_paid` via `wix-app` backend event extension), and `.seed/ensure-design-code.mjs`.

- **What differed from the plan & lessons learned:**
  - `@wix/astro` compiles backend extensions (`src/extensions/backend/**`) in an isolated Vite server before Astro's virtual `"astro:env/server"` plugin runs, causing Rollup imports from `"astro:env/server"` inside `posthog-order-paid.ts` to fail at build time. The handler reads `(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env` (`POSTHOG_PROJECT_TOKEN` / `POSTHOG_HOST`, keeping `env.schema` in `astro.config.mjs` for worker env binding and strict TypeScript without adding `@types/node`).
  - Live coupon testing revealed Wix returns error code `INVALID_COUPON_CODE` inside JSON-serialized `err.message`; `cartErrorMessage()` in `cart-core.ts` now unwraps JSON error payloads and maps `INVALID_COUPON_CODE` to `"That code doesn't exist. Check it and try again."`.
  - Visual screenshot review at `1440px` and `390px` caught `Button` alignment on `CHECKOUT` (fixed with `centered` prop) and narrow mobile item header spacing (fixed with `flex-wrap`).
- **Verified:**
  - `npx tsc --noEmit` (`TSC_EXIT=0`) and `npm run build` (`BUILD_EXIT=0`, emitting `posthog-order-paid` backend bundle) after the final edit.
  - `node .seed/ensure-design-code.mjs --check`: `Design code check: 12 present, 0 changed (total 12)`.
  - Anonymous `orders.searchOrders` confirmed refused (`READ_ORDER_FORBIDDEN`).
  - Live browser verification at `1440×900` & `390×844`: 3D customizer -> `Add to Cart` (`KX1-00YK00` / `KX1-00Y000`) -> `/cart` item row (`Design code`, changed-color dots, `"Edit design"` restore link, `+` quantity update to `US$458.00`, `Shipping: Calculated at checkout`, `INVALID99` plain error, centered `CHECKOUT` on summary card & mobile bottom bar, zero horizontal overflow, clean `Remove` empty state) and `/thank-you?orderId=00000000-...` (`"WE COULDN'T FIND THAT ORDER"` fallback), plus `/account` unauthenticated member gate.
- **Not yet tested live (gated on Dashboard / release):**
  - Authenticated member Past Orders list with real placed orders, completed Wix Hosted Checkout payment (`/thank-you?orderId=<real>`), and live `posthog-order-paid` webhook delivery after `npm run release -- --version-type major` and Wix Dashboard payment provider + premium plan setup.
