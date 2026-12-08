# 03 · Sign In & Create Account Pages

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Build the sign in and create account pages from the two attached designs using our design system components, include field validation, loading/error states, the password visibility toggle and the Continue with Google button, and make both pages work on phone. Don't connect real sign in yet.

## Goal

Ship Kix's `/sign-in` and `/sign-up` (plus `/create-account` redirect) authentication pages matching the two split-screen reference designs—header, editorial sneaker panel, and centered form card—using our `src/components/ui/` primitives with client-side field validation, password visibility toggles, loading and inline error states, and the official Google `G` button, responsive at both 1440px desktop and 390px phone without connecting real Wix Members auth yet.

## Out of scope

- Calling `@wix/astro` `/api/auth/*` endpoints, `updateMember`, or Send Recovery Email (real authentication will be wired in its own plan).
- Building `/terms`, `/privacy`, or a dedicated forgot-password page (clicking `Forgot password?`, `Terms of Service`, or `Privacy Policy` shows a clear inline status notice for now).
- Releasing live (`npm run release`) without separate user confirmation.

## Decisions

- Decision: Expose `/sign-in` and `/sign-up` (plus a `/create-account` 302 redirect to `/sign-up`) with subtle cross-links below each form because `SiteHeader`, `SiteFooter`, and `wix-sign-up.png` align on `/sign-in` + `/sign-up` while shoppers may also visit `/create-account`.
- Decision: Reuse existing studio Unsplash photos (`YxFXHNNVDko.jpg` for Sign In and `PcI3V1VbbrU.jpg` for Create Account) from `public/images/unsplash/` because they match the editorial sneaker aesthetic with recorded credits and require no new downloads.
- Decision: Simulate an async loading state (~600ms disabled button with loading text) followed by an inline error banner explaining that real sign-in is not connected yet (including when clicking `Continue with Google`), because the user asked not to connect real auth yet while still exercising loading and error UI states.
- Decision: On 390px phone screens, stack a compact editorial header band (display headline + subtitle, hiding the tall shoe image) above the form card so the form stays immediately reachable above the fold with zero horizontal overflow.
- Decision: Use the official 4-color Google `G` inline SVG on the `Continue with Google` button because `AGENTS.md` explicitly allows it as the one third-party brand mark required by Google's sign-in guidelines.
- Decision: Add `label`, `error`, `name`, `id`, `autoComplete`, `disabled`, and `onBlur` props to `Input`, `loading` and `display` props to `Button`, and create `Checkbox`, `AlertBanner`, and `GoogleIcon` primitives in `src/components/ui/` rather than writing page-specific input/button styles.

## Context

- `AGENTS.md` (Brand Google `G` exception, `src/components/ui/` composition rule, `global.css` vs `site.css` split, Tailwind preflight underline/button gotchas, 1440px/390px verification).
- `kix-assets/prompt-assets/wix-sign-in.png` & `kix-assets/prompt-assets/wix-sign-up.png` (attached reference designs).
- `src/styles/global.css`, `src/styles/site.css`, `src/components/ui/SiteHeader.astro`, `src/components/ui/react/Input.tsx`, `src/components/ui/react/Button.tsx`, `src/components/ui/react/Icon.tsx`.

## Approach

### 1. Design Tokens & Layout CSS (`src/styles/global.css` & `src/styles/site.css`)

- Proposed tokens in `src/styles/global.css` `@theme`:
  - `--color-auth-editorial: #EDE7DF` (warm stone editorial split panel)
  - `--color-auth-canvas: #FAF8F5` (soft off-white canvas behind the auth card)
  - `--color-error-border: #FCA5A5` (border for error alert banners)
- Primitive styles in `src/styles/global.css` `@layer components`:
  - `.kix-field-label` (`12px` medium `#111111`), `.kix-input--error` (`border-color: var(--color-primary)`), `.kix-field-error` (`11px` `#E10600`).
  - `.kix-btn--display` (`font-family: var(--font-display); text-transform: uppercase; letter-spacing: 0.04em; font-size: 15px`).
  - `.kix-checkbox-row`, `.kix-checkbox` (16x16 rounded-xs custom checkbox matching the solid `#111111` checked state with white check icon and `#D1D5DB` unchecked border).
  - `.kix-alert` & `.kix-alert--error` / `.kix-alert--info` (compact banner with icon + message).
  - `.kix-divider-or` (`OR` divider with hairline `--color-border` lines).
- Layout grids in `src/styles/site.css`:
  - `.auth-shell`: full-height flex column (`SiteHeader` + `.auth-split`).
  - `.auth-split`: 2-column grid (`1.08fr 0.92fr`) on desktop (`min-height: calc(100vh - 64px)`).
  - `.auth-editorial`: warm `#EDE7DF` column with top-left headline + subtitle and bottom editorial shoe visual (`hidden` shoe image under `max-width: 768px` so phone shows compact headline + subtitle stacked cleanly above `.auth-panel`).
  - `.auth-panel`: centered `#FAF8F5` container (`padding: 40px 24px` desktop, `20px 16px 36px` mobile).
  - `.auth-card`: `#FFFFFF`, `max-width: 440px`, `width: 100%`, `border-radius: var(--radius-xl)`, `padding: 36px 32px` (`24px 20px` on phone), `border: 1px solid var(--color-border-subtle)`.

### 2. UI Primitives & Auth Islands (`src/components/ui/` & `src/components/auth/`)

- Extend `src/components/ui/react/Input.tsx` and `Input.astro`: add optional `label`, `error`, `id`, `name`, `autoComplete`, `disabled`, `onBlur`; keep existing `variant="password"` eye visibility toggle (`eye` / `eye-off`).
- Extend `src/components/ui/react/Button.tsx` and `Button.astro`: add optional `loading?: boolean` (shows `"..."`/spinner icon + disables button), `display?: boolean` (applies `.kix-btn--display`), and `leftElement?: React.ReactNode` (for Google `G` SVG).
- Create `src/components/ui/react/Checkbox.tsx` & `Checkbox.astro`: accessible `<input type="checkbox">` with custom visual box, label slot/children, and optional inline error text.
- Create `src/components/ui/react/AlertBanner.tsx`: `error` and `info` banner variants using `Icon`.
- Create `src/components/ui/react/GoogleIcon.tsx`: official multi-color Google `G` SVG (`18px × 18px`).
- Create `src/components/auth/AuthSplitLayout.astro`: shared Astro layout wrapping `Layout`, `SiteHeader`, and the 2-column split panel.
- Create `src/components/auth/SignInForm.tsx` (`client:load`):
  - Fields: Email (`email` required & format validated), Password (`variant="password"`, required, min 6 chars), `Remember me` `Checkbox`, `Forgot password?` underlined button/link (shows inline info banner).
  - Submit button: `SIGN IN` (`display`, `primary`, `centered`, `loading` state).
  - `OR` divider + `Continue with Google` (`secondary`, `centered`, `GoogleIcon`, `loading` state).
  - Bottom switch link: `Don't have an account? Create account` → `/sign-up`.
- Create `src/components/auth/SignUpForm.tsx` (`client:load`):
  - Fields: `First name` & `Last name` (2-col on desktop, 1-col on `<480px`), `Email address`, `Password` (`variant="password"`, min 8 chars), `Confirm password` (`variant="password"`, must match `Password`), Terms `Checkbox` (`I agree to the Terms of Service and Privacy Policy.` with `.kix-link-underline` triggers).
  - Submit button: `CREATE ACCOUNT` (`display`, `primary`, `centered`, `loading` state).
  - `OR` divider + `Continue with Google` (`secondary`, `centered`, `GoogleIcon`, `loading` state).
  - Bottom switch link: `Already have an account? Sign in` → `/sign-in`.

### 3. Pages

- `src/pages/sign-in.astro`: renders `AuthSplitLayout` with `"SNEAKERS MOVE CULTURE FORWARD"`, `"Same passion. A more personal experience."`, `/images/unsplash/YxFXHNNVDko.jpg`, and `<SignInForm client:load />`.
- `src/pages/sign-up.astro`: renders `AuthSplitLayout` with `"JOIN A BIGGER SNEAKER CULTURE"`, `"Create an account to track orders, save your favorites, and get early access to new releases."`, `/images/unsplash/PcI3V1VbbrU.jpg`, and `<SignUpForm client:load />`.
- `src/pages/create-account.astro`: redirects `302` to `/sign-up`.

## Steps

- [x] 1. Add auth tokens, primitive styles (`Input` label/error, `Checkbox`, `AlertBanner`, `Button` loading/display), and `.auth-*` split-layout CSS to `src/styles/global.css` and `src/styles/site.css`. (check: `tsc --noEmit` passes)
- [x] 2. Update `Input` and `Button` primitives and add `Checkbox`, `AlertBanner`, and `GoogleIcon` in `src/components/ui/`. (check: `tsc --noEmit` passes and `/design-system` still renders cleanly)
- [x] 3. Build `src/components/auth/AuthSplitLayout.astro`, `SignInForm.tsx`, and `SignUpForm.tsx` with field validation, password visibility toggles, loading states, error banners, and `Continue with Google`. (check: `tsc --noEmit` passes)
- [x] 4. Create `src/pages/sign-in.astro`, `src/pages/sign-up.astro`, and `src/pages/create-account.astro`. (check: `tsc --noEmit` and `astro build` pass)
- [x] 5. Start the local dev server on port 4321 and verify `/sign-in` and `/sign-up` at `1440px` and `390px` (validation errors, password eye toggle, loading → inline error banner, Google button, zero horizontal overflow, screenshots). (check: all interactive states & layouts verified with zero overflow)

## Files

- Create: `src/components/ui/react/Checkbox.tsx` & `src/components/ui/Checkbox.astro`
- Create: `src/components/ui/react/AlertBanner.tsx`
- Create: `src/components/ui/react/GoogleIcon.tsx`
- Create: `src/components/auth/AuthSplitLayout.astro`
- Create: `src/components/auth/SignInForm.tsx`
- Create: `src/components/auth/SignUpForm.tsx`
- Create: `src/pages/sign-in.astro`
- Create: `src/pages/sign-up.astro`
- Create: `src/pages/create-account.astro`
- Change: `src/styles/global.css`
- Change: `src/styles/site.css`
- Change: `src/components/ui/react/Input.tsx` & `src/components/ui/Input.astro`
- Change: `src/components/ui/react/Button.tsx` & `src/components/ui/Button.astro`

## Acceptance criteria

- WHEN `/sign-in` or `/sign-up` is loaded at `1440px` THE SITE SHALL render the top `SiteHeader`, left warm editorial sneaker panel, and right centered auth card matching the two reference designs with Kix branding.
- WHEN `/sign-in` or `/sign-up` is loaded at `390px` THE SITE SHALL stack the compact editorial headline above the form card with zero horizontal overflow and all fields readable and usable.
- WHEN required/invalid fields are blurred or submitted THE SITE SHALL display inline field error messages and red `#E10600` borders without calling any Wix auth backend.
- WHEN a password eye icon is clicked THE SITE SHALL toggle that password input between masked (`type="password"`) and visible (`type="text"`).
- WHEN a valid form or `Continue with Google` is submitted THE SITE SHALL show a ~600ms loading state and then render a clear inline error/demo banner explaining real sign-in is not connected yet.
- WHEN `tsc --noEmit` and `astro build` run THE SITE SHALL exit 0 with zero errors.

## Verification

- Run `tsc --noEmit` and `astro build` (or `npm run build`) and capture full output.
- Open `/sign-in` and `/sign-up` on `http://localhost:4321` at `1440px` and `390px`, exercise validation errors, password toggles, loading + error banner states, and capture screenshots (falling back to local browser instructions if `webview_browser` times out).

## Risks and open questions

- No real Wix Members authentication is wired yet; `Forgot password?`, `Terms of Service`, `Privacy Policy`, and `Continue with Google` display simulated inline notices/error banners until the auth integration plan.
- Previous `webview_browser` run hit `BROWSER_TOOL_TIMEOUT`; if the webview host remains unresponsive, we will verify HTTP responses/build directly and note visual inspection in **You need to**.

## Result

- **What matched the plan:** Built `/sign-in`, `/sign-up`, and `/create-account` (`302` → `/sign-up`) using `AuthSplitLayout.astro`, React islands (`SignInForm.tsx`, `SignUpForm.tsx`), shared `validation.ts`, and `src/components/ui/` primitives (`Input`, `Button`, `Checkbox`, `AlertBanner`, `GoogleIcon`, `Icon`).
- **What differed:** None in app scope. Because the `browser` subagent (`webview_browser`) was blocked without an open Hub window, browser verification ran via headless Microsoft Edge over CDP (`1440x900` and `390x844`) instead. Also note `validation.ts` was added as a shared validation helper under `src/components/auth/`.
- **Verification & lessons:** `tsc --noEmit` and `astro build` passed with exit code 0. Headless Edge CDP verified empty/invalid field errors, blur validation, password visibility toggles (`password` ↔ `text`), `Forgot password?` and `Terms of Service` inline notices, ~600ms loading → error banners on submit and `Continue with Google`, `/create-account` `302` redirect, `/design-system` regression, and zero horizontal overflow at `1440px` and `390px`. Note: in Vite dev mode, Astro `<astro-island>` hydration can lag slightly behind `document.readyState === 'complete'`, so automated checks should wait for `astro-island:not([ssr])`. Both `/sign-up` and `/design-system` log Wix's existing site-level widget error (`AppId 196175ca-0c1e-41ec-9f9a-ceafda45b2bd ... Client 404`) unrelated to auth UI.
