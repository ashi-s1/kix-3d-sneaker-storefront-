# 04 · Wix Members Authentication, Header Menu & Account Page

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Help me build a Wix Headless Site. if you dont have the Wix plugin, install it first, Then fetch and follow these instructions exactly:https://wix.com/headless/skills.md. Start with Wix Memebers or the sign in and create account pages we built, with email and password,Google email verification and forgot password plus an account menu in the header and a simple account page.

## Goal

Connect Kix's existing `/sign-in` and `/sign-up` (`/create-account`) pages to real Wix Members authentication on our Astro 5 + `@wix/astro` site (`adcfe38a-0508-40cc-a1a9-2c68ee7c023e`), supporting email/password sign-in and sign-up (with Google reCAPTCHA Enterprise), email verification code entry, owner-approval status, Continue with Google OAuth, inline Forgot Password recovery, a live session-aware account menu in `SiteHeader`, and an authenticated `/account` page where members can view their profile, edit their first/last name, and sign out.

## Out of scope

- Upgrading Astro 5 → 7 or `@wix/astro` 2.75.5 → 3.x (handled separately if future verticals need Astro 7).
- Orders history, saved 3D sneaker designs, or wishlist data on `/account` (Wix Stores/CMS plans come later).
- Seeding fake or demo member accounts (members self-register at runtime; only the Wix Members Area app is installed).
- Releasing live (`npm run release`) without separate user confirmation.

## Decisions

- Decision: Keep Astro 5 (`5.18.2`) and `@wix/astro` (`2.75.5`) and add `@wix/members` + `@wix/identity` because `@wix/astro@2.75.5` already ships `/api/auth/login`, `/signup`, `/verify-email`, `/logout`, `/callback`, and `/logout-callback`.
- Decision: Install the Wix Members Area app (`14cc59bc-f0b7-15b8-e1c7-89ce41d0e0c9`) via `seed-members.mjs` (or Wix App Installer API) with zero fake members seeded, because `getCurrentMember()` and `updateMember()` return null/fail without it.
- Decision: Render a visible Google reCAPTCHA Enterprise widget on `/sign-up` (and support reCAPTCHA fallback on `/sign-in` if Wix challenges) using Wix's official `captchaVisibleSiteKey` / `captchaInvisibleSiteKey` from `@wix/sdk` `OAuthStrategy`, loading `https://www.google.com/recaptcha/enterprise.js?render=explicit` directly in a lightweight React component (`RecaptchaWidget.tsx`) with zero extra npm reCAPTCHA package needed.
- Decision: Implement Forgot Password as an inline recovery panel inside `/sign-in` posting to a narrow server route `POST /api/auth/forgot-password` that calls elevated `recovery.sendRecoveryEmail` (`@wix/identity`), because `@wix/astro@2.75.5` does not ship `/api/auth/reset-password` and `OAuthStrategy` redirects back to `/sign-in` after reset.
- Decision: Persist `First name` and `Last name` captured on `/sign-up` via `sessionStorage` (`kix_pending_profile`) across the OAuth redirect and call `members.updateMember` on `/account` once authenticated, because `/api/auth/signup` accepts email and password only (`PROFILE_ON_SIGNUP === false`).
- Decision: Allowlist `${origin}/sign-in` on the site's OAuth app (`ca93b388-3cb1-4936-b940-5c202146fa64`) `allowedRedirectUris` so password recovery redirects back cleanly on both `http://localhost:4321` and the live Wix host.

## Context

- `AGENTS.md` (Docs first, `@wix/astro` auth & `updateMember` rules, signup policy probe rule, reCAPTCHA finding, 1440px/390px verification).
- `prompts/03-auth-pages.md` (existing `/sign-in`, `/sign-up`, `/create-account` UI, tokens, and validation).
- `node_modules/@wix/agent-skills/skills/wix-headless-kit/SKILL.md` and `node_modules/@wix/agent-skills/skills/wix-headless-templates/members/` (`INSTRUCTIONS.md`, `seed/SEED.md`, `app/wix/members/*`, `app/hooks/members/useMember.ts`).
- `node_modules/@wix/astro/build/dependencies/astro-auth/` (verified built-in routes: `login`, `signup`, `verify-email`, `logout`, `callback`, `logout-callback`; no `reset-password` route).
- `node_modules/@wix/sdk/build/auth/oauth2/OAuthStrategy.js` (verified `captchaVisibleSiteKey`, `captchaInvisibleSiteKey`, and `recovery.sendRecoveryEmail` signature).
- Wix Docs via `wix_mcp`: `Add Custom Login with the Astro Integration`, `Add reCAPTCHA to a Custom Login Page (JS SDK)`, `Send Recovery Email` (`@wix/identity`), `Update Member` (`@wix/members`).
- Site probe results before planning:
  - `read-site.mjs`: `Wix Members Area` app `installed: false` on `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`.
  - `POST /api/auth/signup`: `422 {"errorCode":"missingCaptchaToken","loginState":"FAILURE"}` (reCAPTCHA required by default).
  - `Get OAuth App`: `http://localhost:4321/api/auth/callback` and `logout-callback` allowlisted; `/sign-in` not yet in `allowedRedirectUris`.

## Approach

### 1. Dependencies, Wix Site App & OAuth Redirect URI

- Add `@wix/members` (`^1.0.511`) and `@wix/identity` (for `recovery.sendRecoveryEmail`) to `package.json` via `npm install --ignore-scripts --no-audit --no-fund` (respecting user approval).
- Install **Wix Members Area** (`14cc59bc-f0b7-15b8-e1c7-89ce41d0e0c9`) on site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e` via `seed-members.mjs` (or `ExecuteWixAPI`) and confirm `read-site.mjs` reports `installed: true`.
- Update OAuth app `ca93b388-3cb1-4936-b940-5c202146fa64` `allowedRedirectUris` via `ExecuteWixAPI` (`PATCH /oauth-app/v1/oauth-apps/...` with `mask.paths: ["allowedRedirectUris"]`) to include `http://localhost:4321/sign-in` and `https://headless-uqwjmicjlaz-sweetpoison23r-140e.wix-site-host.com/sign-in` alongside the existing `/api/auth/callback` and `/api/auth/logout-callback` URIs.

### 2. Wix Members Data Layer & Recovery Endpoint (`src/wix/`, `src/hooks/members/`, `src/pages/api/auth/`)

- Deploy/add the `wix-headless-templates/members` data layer files into `src/wix/` and `src/hooks/members/`:
  - `src/wix/config.ts` (`WIX_CLIENT_ID = null` for ambient `@wix/astro` auth)
  - `src/wix/sdk.ts`, `src/wix/media.ts`
  - `src/wix/members/types.ts`, `client.ts`, `auth-core.ts`, `auth.ts`, `members-core.ts`, `members.ts`, `member-store.ts`
  - `src/hooks/members/useMember.ts`
- Extend `auth.ts`, `member-store.ts`, and `useMember.ts` cleanly:
  - Support optional `captchaTokens?: { recaptchaToken?: string; invisibleRecaptchaToken?: string }` passed as top-level `recaptchaToken` / `invisibleRecaptchaToken` JSON fields to `/api/auth/login` and `/api/auth/signup`.
  - Export `WIX_CAPTCHA_KEYS` (`visible` / `invisible` site keys matching `@wix/sdk` `OAuthStrategy`) for `RecaptchaWidget`.
  - Export `requestPasswordReset(email: string, returnPath?: string)` calling `POST /api/auth/forgot-password`.
  - Export `updateMemberProfile(profile: { firstName: string; lastName: string })` in `members.ts` calling `POST /api/members/profile` and refreshing the store in `member-store.ts` / `useMember.ts`.
- Create `src/pages/api/members/profile.ts`:
  - `POST` JSON `{ firstName, lastName }`: reads the caller's own session via `members.getCurrentMember()` (returning `401` if unauthenticated), validates non-empty trimmed strings, and updates only the caller's own member record via `auth.elevate(members.updateMember)(current._id, { contact: { firstName, lastName }, profile: { nickname: [firstName, lastName].filter(Boolean).join(" ") } })` (because `MEMBERS.MEMBER_UPDATE` / `SCOPE.DC-MEMBERS.MANAGE-MEMBERS` requires elevation).
- In `src/wix/members/member-store.ts`:
  - In `refreshMember()`, if `member` is present and `sessionStorage` holds `kix_pending_profile` (saved by `SignUpForm` before signup/verification redirect) matching `member.loginEmail` (or when `firstName`/`lastName` are blank), automatically call `updateMemberProfile` once, clear `kix_pending_profile`, and re-read `fetchCurrentMember()` so names appear immediately on `/account` and in `MemberMenu` regardless of landing route.
- Create `src/pages/api/auth/forgot-password.ts`:
  - `POST` JSON `{ email, returnPath }` (validates email format, restricts `returnPath` to same-origin relative path defaulting to `/sign-in`, reads `clientId` from `import.meta.env.WIX_CLIENT_ID` / `wix.config.json`, calls `auth.elevate(recovery.sendRecoveryEmail)(email, { redirect: { url, clientId } })` inside `try/catch`).
  - Always returns `200 { ok: true }` on valid email syntax (even if no account exists, avoiding user enumeration) and `400` on invalid email.

### 3. Auth UI & reCAPTCHA (`src/components/auth/`, `src/pages/`)

- Create `src/components/auth/RecaptchaWidget.tsx`:
  - Loads Google reCAPTCHA Enterprise script (`https://www.google.com/recaptcha/enterprise.js?render=explicit`) once, renders explicit widget (`normal` checkbox or `invisible`) with Wix's site key, exposes `reset()` and `executeAsync()` via ref, and displays inline validation error using `--color-primary` (`#E10600`) when missing.
- Create `src/components/auth/VerificationCodePanel.tsx`:
  - Shared inline email verification code step used by both `SignInForm` and `SignUpForm` when `loginState === "EMAIL_VERIFICATION_REQUIRED"`, calling `verifyEmail(code)` (`POST /api/auth/verify-email`) with loading, inline error, and back-to-form reset.
- Update `src/components/auth/SignInForm.tsx`:
  - Wire `useMember()` (`login`, `verifyEmail`, `loggedIn`, `loading`, `member`, `logout`).
  - Show a clean signed-in state card if `loggedIn` is already true (avoiding `ALREADY_LOGGED_IN` errors).
  - Support `?returnTo=` (validated same-origin relative path, defaulting to `/account`).
  - Wire `Continue with Google` button to navigate to `/api/auth/login?idp=google&returnToUrl=${encodeURIComponent(returnTo)}`.
  - Wire `Forgot password?` button to toggle an inline recovery mode inside `.auth-card` (pre-filled email input, `SEND RESET LINK` button calling `/api/auth/forgot-password`, inline success/error `AlertBanner`, `Back to sign in`).
  - Handle `EMAIL_VERIFICATION_REQUIRED`, `OWNER_APPROVAL_REQUIRED`, `resetPassword`, `invalidCredentials`, and CAPTCHA challenge states (`SILENT_CAPTCHA_REQUIRED` / `USER_CAPTCHA_REQUIRED` / `missingCaptchaToken`) cleanly.
- Update `src/components/auth/SignUpForm.tsx`:
  - Wire `useMember()` (`register`, `verifyEmail`, `loggedIn`, `loading`, `member`, `logout`).
  - Render `<RecaptchaWidget />` above `CREATE ACCOUNT`, validate token on submit, pass `recaptchaToken` to `register()`, and reset the widget on any failure.
  - Store `{ firstName, lastName, email }` in `sessionStorage` (`kix_pending_profile`) before navigating to `result.redirectUrl` so `/account` saves the member's name on return.
  - Wire `Continue with Google` to `/api/auth/login?idp=google&returnToUrl=/account`.
  - Handle `EMAIL_VERIFICATION_REQUIRED` via `VerificationCodePanel`, `OWNER_APPROVAL_REQUIRED`, `emailAlreadyExists`, and `invalidCaptchaToken` / `missingCaptchaToken`.
- Update `src/pages/sign-in.astro` and `src/pages/sign-up.astro` to mount `SignInForm` and `SignUpForm` with `client:only="react"` (avoiding logged-out flash while session settles).

### 4. Header Account Menu & Account Page (`src/components/ui/`, `src/components/members/`, `src/pages/account.astro`)

- Create `src/components/members/MemberMenu.tsx`:
  - Consumes `useMember()`.
  - `loading`: compact pill skeleton (`h-8 w-20 animate-pulse`) in `--color-surface` so there is zero flash of `Sign In`.
  - `!loggedIn`: user icon + `Sign In` link to `/sign-in` (preserving existing header look and `aria-label="Account"`).
  - `loggedIn`: button with member photo or 1-letter initial badge + `displayName` + chevron-down toggling an accessible dropdown menu (`My Account` → `/account`, `Sign Out` → `logout("/")`). Closes on Escape or outside click.
- Update `src/components/ui/react/SiteHeader.tsx` and `src/components/ui/SiteHeader.astro`:
  - Mount `MemberMenu` inside `.home-header-actions` (replacing the static `/sign-in` user icon link) and reflect auth state in the mobile drawer (`Sign In` when signed out; `My Account` + `Sign Out` when signed in).
  - Ensure `SiteHeader.astro` uses `client:only="react"` or keeps static nav SSR while `MemberMenu` reads client session cleanly (since `SiteHeader` itself is a single React island `SiteHeader.tsx`, switching `SiteHeader.astro` to `client:only="react"` or keeping SSR header shell + `MemberMenu client:only="react"` keeps nav instant in SSR without flashing `Sign In`). Let's check: keeping `SiteHeader` SSR for nav links + mounting `MemberMenu` as `client:only="react"` inside an Astro slot, OR rendering `loading` skeleton during SSR in `SiteHeader`! Even simpler: in `SiteHeader.tsx`, `useMember()` starts with `loading: true` on SSR (since `member-store.ts` `EMPTY.loading === true`), so SSR renders the skeleton automatically with `client:load`, and hydrates immediately on the client without flashing `Sign In`!
- Create `src/components/members/RequireAuth.tsx` and `src/components/members/AccountView.tsx` and `src/components/members/AccountPage.tsx`:
  - `RequireAuth`: waits for `loading` (renders skeleton card), shows a Kix-styled "Member Access Required" card with `Sign In` (`/sign-in?returnTo=/account`) and `Create Account` (`/sign-up?returnTo=/account`) when `!loggedIn`, or renders `children` when `loggedIn`.
  - `AccountView`: displays member avatar/initials, `displayName`, `loginEmail`, `Member since {memberSince}`, honest fallback notice if `member === null`, inline editable `First name` + `Last name` form (`updateProfile`) using `Input` + `Button` + `AlertBanner`, auto-applies `kix_pending_profile` from `sessionStorage` once after signup, and `Sign Out` button (`logout("/")`).
- Create `src/pages/account.astro`:
  - Uses `Layout`, `SiteHeader`, `SiteFooter`, and `<AccountPage client:only="react" />` in a clean Kix container matching our `@theme` tokens (`--color-background`, `--color-surface-card`, `--radius-xl`).

## Steps

- [x] 1. Install `@wix/members` and `@wix/identity` in `package.json`, install the Wix Members Area app (`14cc59bc-f0b7-15b8-e1c7-89ce41d0e0c9`) on site `adcfe38a-0508-40cc-a1a9-2c68ee7c023e`, and add `/sign-in` to the OAuth app's `allowedRedirectUris`. (check: `read-site.mjs` reports `installed: true` and `Get OAuth App` confirms `/sign-in` redirect URIs)
- [x] 2. Add the Wix Members data layer (`src/wix/config.ts`, `sdk.ts`, `media.ts`, `src/wix/members/*`), `src/hooks/members/useMember.ts`, `src/pages/api/auth/forgot-password.ts`, and `src/pages/api/members/profile.ts` with pending-profile sync and `captchaTokens` support. (check: `npx tsc --noEmit` passes)
- [x] 3. Add `RecaptchaWidget.tsx`, `VerificationCodePanel.tsx`, and wire `SignInForm.tsx` and `SignUpForm.tsx` (plus `sign-in.astro` / `sign-up.astro`) to real Wix auth, Google login, email verification, inline Forgot Password, and pending profile persistence. (check: `npx tsc --noEmit` passes)
- [x] 4. Build `MemberMenu.tsx`, wire it into `SiteHeader.tsx`, and build `RequireAuth.tsx`, `AccountView.tsx`, `AccountPage.tsx`, and `src/pages/account.astro`. (check: `npx tsc --noEmit` and `npm run build` pass)
- [x] 5. Verify on `http://localhost:4321` at `1440px` and `390px`: sign-in validation + auth error/reset/verification states, sign-up + reCAPTCHA widget rendering, Google login redirect initiation to Wix/Google, `/account` visitor gate, header `MemberMenu` skeleton → signed-out/signed-in rendering, and zero horizontal overflow. (check: screenshots + `tsc --noEmit` + `npm run build` pass)

## Files

- Create: `src/wix/config.ts`, `src/wix/sdk.ts`, `src/wix/media.ts`
- Create: `src/wix/members/types.ts`, `src/wix/members/client.ts`, `src/wix/members/auth-core.ts`, `src/wix/members/auth.ts`, `src/wix/members/members-core.ts`, `src/wix/members/members.ts`, `src/wix/members/member-store.ts`
- Create: `src/hooks/members/useMember.ts`
- Create: `src/pages/api/auth/forgot-password.ts`, `src/pages/api/members/profile.ts`
- Create: `src/components/auth/RecaptchaWidget.tsx`, `src/components/auth/VerificationCodePanel.tsx`
- Create: `src/components/members/MemberMenu.tsx`, `src/components/members/RequireAuth.tsx`, `src/components/members/AccountView.tsx`, `src/components/members/AccountPage.tsx`
- Create: `src/pages/account.astro`
- Change: `package.json`, `package-lock.json`
- Change: `src/components/auth/SignInForm.tsx`, `src/components/auth/SignUpForm.tsx`
- Change: `src/pages/sign-in.astro`, `src/pages/sign-up.astro`
- Change: `src/components/ui/react/SiteHeader.tsx`, `src/styles/global.css`, `src/styles/site.css`

## Acceptance criteria

- WHEN a shopper submits valid credentials on `/sign-in` THE SITE SHALL post to `/api/auth/login`, handle `SUCCESS` (`redirectUrl`), `EMAIL_VERIFICATION_REQUIRED` (inline code entry via `/api/auth/verify-email`), `OWNER_APPROVAL_REQUIRED`, and `FAILURE` states cleanly.
- WHEN a shopper clicks `Forgot password?` on `/sign-in` and submits an email THE SITE SHALL call `/api/auth/forgot-password` (Send Recovery Email) and display a clear confirmation notice without leaving the page.
- WHEN a shopper submits `/sign-up` THE SITE SHALL require the Google reCAPTCHA Enterprise widget token, post to `/api/auth/signup`, handle email verification / approval / failure states, and persist `First name` and `Last name` via `members.updateMember` once signed in on `/account`.
- WHEN a shopper clicks `Continue with Google` on `/sign-in` or `/sign-up` THE SITE SHALL redirect via `/api/auth/login?idp=google&returnToUrl=...` to Google/Wix OAuth and return to the site session.
- WHEN any page renders `SiteHeader` THE SITE SHALL display a loading skeleton while the session resolves, `Sign In` when signed out, and the member's avatar/initial + `displayName` dropdown (`My Account`, `Sign Out`) when signed in.
- WHEN an unauthenticated visitor opens `/account` THE SITE SHALL show a member-only gate prompting sign-in; WHEN an authenticated member opens `/account` THE SITE SHALL show their real Wix profile, allow editing first/last name via `updateMember`, and allow signing out via `/api/auth/logout`.
- WHEN `npx tsc --noEmit` and `npm run build` run THE SITE SHALL exit 0 with zero errors, and `/sign-in`, `/sign-up`, `/account`, and `/` shall render with zero horizontal overflow at `1440px` and `390px`.

## Verification

- Run `npx tsc --noEmit` and `npm run build` and capture output.
- Run `node node_modules/@wix/agent-skills/skills/wix-headless-templates/members/seed/read-site.mjs` to confirm Wix Members Area app `installed: true`.
- Open `/`, `/sign-in`, `/sign-up`, and `/account` on `http://localhost:4321` at `1440px` and `390px`, verify Google reCAPTCHA Enterprise widget loads, Forgot Password sends `/api/auth/forgot-password` 200 response, `/api/auth/login?idp=google` redirects to Wix/Google OAuth, `/account` gate works, and capture screenshots.
- Note any interactive end-to-end member signup/Google OAuth completion that requires human inbox / Google account sign-in in **Test it yourself** and **You need to** (e.g., enabling Google login in Wix Dashboard if not yet toggled on).

## Risks and open questions

- **Google social login dashboard toggle:** `GET /api/auth/login?idp=google` requires Google to be enabled under **Settings → Member signup / Social login** in the Wix Dashboard; if disabled on the site, Wix's OAuth screen will reject Google login until toggled on by the site owner.
- **reCAPTCHA on localhost:** Google reCAPTCHA Enterprise works on `localhost` with Wix's site keys, though automated headless browsers may receive a challenge rather than instant checkbox pass; manual verification in a normal browser should also be listed in **Test it yourself**.
- **No credits or money spent:** Installing Wix Members Area app and configuring OAuth redirect URIs are free.

## Result

- **What shipped:** Installed `@wix/members` (`^1.0.511`) and `@wix/identity`, installed the **Wix Members Area** app (`14cc59bc-f0b7-15b8-e1c7-89ce41d0e0c9`) on `adcfe38a-0508-40cc-a1a9-2c68ee7c023e` (zero fake members), and allowlisted `/sign-in` on OAuth app `ca93b388-3cb1-4936-b940-5c202146fa64`. Deployed `src/wix/` + `src/hooks/members/useMember.ts`, added `POST /api/auth/forgot-password` (elevated `recovery.sendRecoveryEmail`) and `POST /api/members/profile` (session-verified + elevated `members.updateMember`), wired `/sign-in` & `/sign-up` (reCAPTCHA Enterprise, email verification code step, inline Forgot Password, Google OAuth, post-signup `sessionStorage` profile name sync), added `MemberMenu` to `SiteHeader`, and built `/account` behind `RequireAuth`.
- **What differed from the initial draft:** Added a validated `POST /api/members/profile` endpoint instead of calling `members.updateMember` directly from the browser (since `updateMember` carries `SCOPE.DC-MEMBERS.MANAGE-MEMBERS`), and moved `kix_pending_profile` syncing into `member-store.ts` (`refreshMember`) so names save regardless of which route the OAuth callback returns to. Loaded Google reCAPTCHA Enterprise directly in `RecaptchaWidget.tsx` without adding `react-google-recaptcha-enterprise`.
- **Verification & lessons:** `npx tsc --noEmit` and `npm run build` passed (exit 0). `read-site.mjs` confirmed `installed: true`. Headless Edge CDP verified `/`, `/sign-in`, `/sign-up`, and `/account` at `1440px` and `390px` with zero horizontal overflow, reCAPTCHA Enterprise widget rendering, Forgot Password submission (`200` + info banner), `POST /api/members/profile` `401` guard, `POST /api/auth/forgot-password` `400` validation, and `/api/auth/login?idp=google` `302` redirect. Note: `msedge.exe --headless=new --remote-debugging-port` on Windows requires `--user-data-dir` when Edge is already running.
- **One-pass prompt:** "Wire Kix's `/sign-in` and `/sign-up` pages to Wix Members on Astro 5 + `@wix/astro` (`@wix/members`, `@wix/identity`, Wix Members Area app), with Google reCAPTCHA Enterprise using Wix's site keys, email verification, Google OAuth, inline Forgot Password via `sendRecoveryEmail`, session-verified `updateMember` post-signup name sync, header `MemberMenu`, and `/account` page."
