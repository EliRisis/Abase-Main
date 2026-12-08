# Baseline, November 2026

Taken before the QOL pass (`docs` created in Phase 0). Production build of commit 020c35e plus the Phase 0 dependency changes.

## Route table from `npm run build`

Next 16 with `--webpack` no longer prints a First Load JS column, so the sizes below are computed instead.

```
Route (app)
┌ ƒ /
├ ○ /_not-found
├ ƒ /admin
├ ƒ /admin/archetypes
├ ƒ /admin/exercises
├ ƒ /admin/needs
├ ƒ /admin/plans
├ ƒ /admin/plans/[id]
├ ƒ /admin/plans/new
├ ƒ /admin/positions
├ ƒ /admin/sports
├ ƒ /admin/workouts
├ ƒ /admin/workouts/[id]
├ ƒ /admin/workouts/new
├ ○ /apple-icon
├ ƒ /auth/callback
├ ○ /auth/error
├ ƒ /dashboard
├ ○ /icon
├ ƒ /icons/icon-192
├ ƒ /icons/icon-512
├ ƒ /icons/maskable-512
├ ƒ /log/[progressLogId]
├ ƒ /log/[progressLogId]/done
├ ○ /login
├ ○ /manifest.webmanifest
├ ƒ /metrics
├ ƒ /onboarding
├ ƒ /plans
├ ƒ /plans/[slug]
├ ƒ /profile
├ ƒ /program
├ ƒ /program/coach
├ ƒ /program/history
├ ƒ /program/history/[id]
├ ƒ /progress
├ ○ /signup
└ ƒ /today


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## First Load JS per route (computed)

Method: gzip size of every client chunk listed in the route's `page_client-reference-manifest.js`, plus the shared root
chunks and polyfills (`build-manifest.json`). This is an approximation of what Next used to print, good for before/after
comparison only. Re-run the same way for the Phase 6 comparison.

shared (all routes): 167.9 kB gzip
| Route | First Load JS (gzip) |
|---|---|
| /(auth)/signup | 307.1 kB |
| /(auth)/login | 304.7 kB |
| /(app)/program/coach | 298.9 kB |
| /admin/plans/[id] | 295.4 kB |
| /admin/plans/new | 293.2 kB |
| /(app)/program/history | 293.1 kB |
| /(app)/program/history/[id] | 292.9 kB |
| /(app)/program | 292.9 kB |
| /admin/workouts/new | 289.5 kB |
| /admin/workouts/[id] | 289.3 kB |
| /admin/positions | 284.7 kB |
| /admin/exercises | 284.2 kB |
| /admin/archetypes | 273.4 kB |
| /admin/sports | 271.2 kB |
| /(app)/plans/[slug] | 256.3 kB |
| /(app)/profile | 254.5 kB |
| /(app)/today | 253.8 kB |
| /(app)/plans | 252.0 kB |
| /onboarding | 248.8 kB |
| /admin/plans | 248.0 kB |
| /admin/workouts | 247.9 kB |
| /admin/needs | 244.8 kB |
| /(app)/metrics | 241.1 kB |
| /(app)/dashboard | 240.0 kB |
| /(app)/progress | 240.0 kB |
| /(app)/log/[progressLogId]/done | 239.8 kB |
| /(app)/log/[progressLogId] | 239.8 kB |
| /admin | 235.2 kB |
| /auth/error | 234.6 kB |
| / | 234.4 kB |
| /_global-error | 234.4 kB |
| /_not-found | 234.4 kB |

## Console errors and warnings (production build, `next start`)

Checked in the Claude built-in browser pane against `http://localhost:3100`, signed out.

| Route | Result |
|---|---|
| `/` | No app errors. Service worker registration error (see note). |
| `/login` | No app errors. Service worker registration error. |
| `/signup` | No app errors. Service worker registration error. |
| `/nope` (signed out) | Redirects to `/login?next=%2Fnope`. No 404 page is shown to signed-out visitors (see finding 2). |
| Protected routes signed out | Redirect to `/login?next=...`. Same as above. |

Not checked (needs a signed-in session, which the assistant does not create): `/onboarding`, `/dashboard`, `/today`,
`/program`, `/program/history`, `/program/history/[id]`, `/program/coach`, `/plans`, `/plans/[slug]`, `/progress`,
`/metrics`, `/profile`, `/log/[id]`, `/admin`, and 404 while signed in. Re-run these signed in and add the results here.

## Findings

1. **Service worker registers twice.** `@serwist/next` registers `/sw.js` by default, and `src/components/pwa-register.tsx`
   registers it again. Only the second has a `.catch`, so a failed registration surfaces as an uncaught promise error in the
   console. `/sw.js` itself returns 200 with the right content type. The built-in browser pane could not register it, which
   is most likely a limit of the pane, so confirm in Chrome (DevTools, Application, Service Workers).
2. **Signed-out visitors never see a 404.** `src/proxy.ts` treats every path that is not on its short allowlist as private and
   redirects it to login, so `/nope` shows the login page. Relevant to the custom 404 work in Phase 4.
3. **Unused dependencies removed in Phase 0:** `lucide-react` (no imports) and `omniroute` (no imports, missing from the lockfile).
4. **`public/sw.js` is a build output** and is no longer tracked.

## Earlier prompts not yet applied

Searched the code and migrations for the schema they add. None of these exist yet:

- `user_program_days.skipped_at` (audit-fixes Phase 2, rolling Day 1-N and Skip)
- `user_lift_maxes` table (audit-fixes Phase 4, real weights)
- `exercise_logs.reps_in_reserve` (audit-fixes Phase 5, effort tap)
- `exercises.form_cues` (exercise demo animations prompt)

## Phase 6 comparison (December 2026)

Both builds were made on the same machine: Phase 0 (305bdb2) in a scratch worktree, and the Phase 6 tree. Both ran under
`next start` with the same account signed in.

### Measured in the browser (what a visit downloads)

The gzip size of every JS chunk the route's HTML references, as script tags or in the streamed RSC payload. This counts
what the browser actually fetches on a first visit. Login and signup were measured signed out.

| Route | Phase 0 | Phase 6 | Change |
|---|---|---|---|
| /program | 296.5 kB | 235.2 kB | -20.7% |
| /signup | 280.9 kB | 215.3 kB | -23.4% |
| /program/coach | 280.5 kB | 221.7 kB | -21.0% |
| /login | 278.4 kB | 212.9 kB | -23.5% |
| /plans | 257.9 kB | 254.0 kB | -1.5% |
| /profile | 257.3 kB | 256.7 kB | -0.2% |
| /today | 256.6 kB | 236.0 kB | -8.0% |
| /plans/[slug] | 251.1 kB | 240.3 kB | -4.3% |
| /log/[id] | 250.9 kB | 226.9 kB | -9.6% |
| /metrics | 246.8 kB | 231.6 kB | -6.2% |
| /dashboard?view=module | 242.5 kB | 218.9 kB | -9.7% |
| /program/history | 242.5 kB | 216.3 kB | -10.8% |
| /progress | 242.5 kB | 216.3 kB | -10.8% |
| / | 204.4 kB | 207.9 kB | +1.7% |
| /auth/error | 201.5 kB | 205.0 kB | +1.7% |

The three largest Phase 0 routes (program, signup, coach) are all down more than 20%. About 200 kB of every route is
React, Next's runtime and the root layout, which no route-level change can move.

- `/plans` and `/profile` barely moved. Their sport and position pickers show icons inside the options, so they keep
  Radix Select and its popper.
- `/` and `/auth/error` grew 3.5 kB. That is the Phase 2 motion work and the Phase 4 404 links in the shared root chunks.

Admin routes need an admin account, so they are only in the manifest table below.

### Manifest method (`node scripts/first-load-js.mjs`, all routes)

This is the same method as the table above. It runs on a build output and needs no server. It over-counts, because a
route's client manifest also lists chunks from sibling segments that the page never loads. Use it to compare builds,
not as an absolute size.

| Route | Phase 0 | Phase 6 | Change |
|---|---|---|---|
| /(auth)/signup | 314.3 | 221.2 | -30% |
| /(auth)/login | 311.8 | 218.8 | -30% |
| /(app)/program/coach | 305.7 | 249.4 | -18% |
| /admin/plans/[id] | 303.4 | 275.3 | -9% |
| /admin/workouts/[id] | 300.3 | 273.6 | -9% |
| /admin/plans/new | 299.8 | 271.3 | -10% |
| /(app)/program/history | 299.8 | 238.5 | -20% |
| /(app)/program | 299.6 | 238.3 | -20% |
| /admin/workouts/new | 296.1 | 267.9 | -10% |
| /admin/positions | 291.2 | 261.5 | -10% |
| /admin/exercises | 290.7 | 260.8 | -10% |
| /admin/archetypes | 279.6 | 237.0 | -15% |
| /admin/sports | 277.3 | 234.7 | -15% |
| /(app)/today | 259.7 | 239.1 | -8% |
| /onboarding | 254.6 | 228.3 | -10% |
| /(app)/log/[progressLogId] | 253.9 | 230.0 | -9% |
| /admin | 240.7 | 214.6 | -11% |
| / | 239.9 | 213.8 | -11% |

### What changed

- **Login and signup no longer ship the Supabase browser client (about 70 kB).** Google sign-in now starts on the
  server, at `/auth/google`.
- **The 404 reads the session cookie instead of loading the Supabase client.** The root 404 is in every route's client
  manifest.
- **Zod is out of the browser.**
  - The program and coach forms dropped their duplicate client-side zod checks. The server actions run the same schemas
    and their message shows inline.
  - Admin forms now import `slugify` from `src/lib/slug.ts` rather than from the zod schema file.
- **Loaded on demand with `next/dynamic`:**
  - The account menu, from the first hover, focus or press.
  - The "Adjust program" and "New training block" forms.
  - `ConfirmDialog`.
  - The "Edit days" dialog.
- **Coach's three text-only selects are native `<select>` elements (`NativeSelect`).** Pickers whose options show
  icons keep Radix Select.
- **`react-hook-form` and `@hookform/resolvers` are removed.** Nothing imported them. No admin chunk appears on athlete routes.

### Source maps

`productionBrowserSourceMaps: false` is set in `next.config.ts`. After `npm run build`, `.next/static` and `public/` contain
no `.map` files.

### Console (production build, signed in, light and dark)

Every route listed above logged no errors and no warnings, in both themes, including the 404, login, signup and
`/auth/error`. The only entry is on a made-up URL, where Chrome logs the document's own 404 status. That is the intended
status for a missing page.

The signed-out pass was skipped so as not to sign the account out. Login, signup, the 404 and `/auth/error` run the same
client code either way.
