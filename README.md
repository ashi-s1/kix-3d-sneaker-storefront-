# Kix — 3D Custom Sneaker Storefront

> **A full-stack headless e-commerce platform where shoppers browse, spin every shoe in 3D, customize individual parts in real time, and purchase their custom colorway with a deterministic design code.**

Built with **Astro 5**, **React 18**, **React Three Fiber / Three.js**, **Tailwind CSS v4**, **Wix Headless** (Stores, eCommerce, Members, CMS, Media), and **PostHog**.

---

## 📸 Screenshots

| Desktop 3D Product Viewer (`1440px`) | Mobile 3D View (`390px`) | Wix CMS `ProductModels` |
| --- | --- | --- |
| ![Desktop 3D Product Viewer](docs/screenshots/product-3d-desktop.png) | ![Mobile 3D View](docs/screenshots/product-3d-mobile.png) | ![Wix CMS ProductModels](docs/screenshots/cms-product-models.png) |

---

## ✨ Why This Project Stands Out

- **Real-Time 3D Sneaker Viewer & Part-by-Part Customizer:** Shoppers can toggle from product photography to an interactive WebGL 3D view powered by **React Three Fiber** and **Three.js** (lazy-loaded behind an `import.meta.env.SSR` guard so `three.js` stays out of the server bundle, with graceful fallback to photos when WebGL is unavailable).
- **Deterministic `KX...` Design Codes & Live URL Sync:** Every custom colorway generates a deterministic 16-color `KX...` design code, calculates real 3D geometry surface-area proportions for multi-color swatches, syncs live with `?design=` query parameters for instant sharing, and attaches directly to cart line items and orders.
- **Full-Stack Headless Commerce:** Powered by **Wix Stores**, **Wix eCommerce** (hosted checkout + `/thank-you` order confirmation), **Wix CMS** (`ProductModels` and member-owned `SavedDesigns` collections), and **Wix Media Manager** for `.glb` 3D assets.
- **Production Auth & Member Persistence:** Complete **Wix Members** authentication (`/sign-in`, `/sign-up`, Google OAuth, reCAPTCHA Enterprise, email verification, inline password recovery) plus an `/account` portal for profile editing, saved custom designs (with duplicate detection and 5-second undo delete), and paginated order history.
- **Design System & Dual-Runtime Primitives:** Custom design tokens in `src/styles/global.css` with paired Astro and React UI primitives (`src/components/ui/` and `src/components/ui/react/`) showcased on `/design-system`.
- **Observability & Analytics:** Typed **PostHog** event tracking (`src/scripts/analytics.ts`) with personal-data masking and backend paid-order event tracking via Wix App extensions (`src/extensions/backend/events/`).

---

## 🛠️ Tech Stack

| Layer | Technologies |
| --- | --- |
| **Framework & SSR** | Astro 5 (`@wix/astro`, `@wix/astro-wix-hosting-adapter`), TypeScript |
| **Interactive UI** | React 18 Islands (`@astrojs/react`), Tailwind CSS v4, Lucide Icons |
| **3D Graphics** | Three.js, `@react-three/fiber`, `@react-three/drei`, GLB models |
| **Headless Backend** | Wix Stores, Wix eCommerce, Wix Members, Wix Categories, Wix CMS, Wix Media |
| **Analytics** | PostHog (`posthog-js`) + Wix Backend Event Extensions |
| **Tooling** | Wix CLI (`wix dev`, `wix build`, `wix preview`, `wix release`) |

---

## 📁 Project Structure

```text
src/
├── components/
│   ├── auth/          # SignInForm, SignUpForm, RecaptchaWidget, VerificationCodePanel
│   ├── design-system/ # InteractivePreviews for /design-system
│   ├── members/       # AccountPage, MemberMenu, OrdersList, RequireAuth
│   ├── storefront/    # ExploreView, ProductDetailView, Sneaker3DCanvas, CustomizerPanel, CartView, ThankYouView
│   └── ui/            # Astro & React UI primitives (Button, ProductCard, Swatch, etc.)
├── data/              # Home layout data & mock DTOs
├── extensions/        # Wix backend event extensions
├── hooks/             # React hooks (useShop, useProductDetail, useCart, useMember, useUndoDelete)
├── layouts/           # Base Astro layout
├── pages/             # /, /explore, /products/[slug], /cart, /thank-you, /account, /sign-in, /sign-up, /design-system
├── scripts/           # Typed PostHog analytics wrapper
├── styles/            # global.css (design tokens & primitives) and site.css (page layouts)
└── wix/               # Headless data layer (catalog, cart, orders, customizer, product-models, saved-designs, auth)
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `>= 24.18.0` (required by the Wix CLI)
- A **Wix Headless** site configured in `wix.config.json`

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env.local` and configure your Wix & PostHog keys, or pull them via the Wix CLI:

```bash
npm run env -- pull
```

### Development

```bash
npm run dev          # Starts wix dev at http://localhost:4321
```

> **Note:** OAuth sign-in is configured for `http://localhost:4321`.

### Build & Preview

```bash
npx tsc --noEmit     # Type-check
npm run build        # Production build via wix build
npm run preview      # Shareable Wix preview deployment
```
