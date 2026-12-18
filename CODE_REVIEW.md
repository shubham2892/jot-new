# JotApp — Full Code Review: Features & Potential Bugs

## Project Overview

**JotApp** is a local-first, offline-capable note-taking PWA built with React 19, TypeScript, Vite, TipTap (rich text editor), Dexie.js (IndexedDB), and optional cloud sync via Supabase. It supports Stripe-based Pro subscriptions, image attachments, PWA offline mode, and a public "Journey" blog page.

---

## Complete Feature List

### Core Features

1. **Rich Text Editor** — TipTap-based WYSIWYG editor with markdown-style formatting (bold, italic, underline, headings, lists, code blocks, blockquotes, highlights)
2. **Note Management** — Create, read, update, soft-delete notes stored in IndexedDB via Dexie.js
3. **Note Pinning** — Pin important notes to the top of the list
4. **Command Palette** — Cmd/Ctrl+K to search, switch, and manage notes
5. **Slash Menu** — Type `/` in editor to insert headings, lists, code blocks, images, etc.
6. **Selection Toolbar** — Floating bubble menu for formatting selected text
7. **Image Support** — Paste/upload images, compressed and stored locally with custom `yellowpad://` protocol
8. **Word Count** — Real-time word count in status bar
9. **Auto-save** — Debounced local persistence on every keystroke
10. **Blank Note Cleanup** — Automatically discards empty notes on startup and when creating new ones

### Cloud & Sync Features

11. **Authentication** — Email/password and Google OAuth via Supabase Auth
12. **Cloud Sync** — Bidirectional sync with Supabase (pull then push, incremental via `lastPulledAt`)
13. **Conflict Resolution** — Version-based optimistic concurrency with last-write-wins fallback
14. **Image Sync** — Upload/download images to Supabase Storage, cleanup orphaned images on note deletion
15. **Offline-first** — Works fully offline; syncs when online and authenticated

### Subscription & Payments

16. **Stripe Integration** — Pro subscription via Stripe Checkout
17. **Paywall Modal** — Prompts free users to upgrade for cloud sync
18. **Subscription Management** — Cancel subscription (at period end) via settings
19. **Checkout Verification** — Verifies payment completion and activates Pro status

### UI & UX

20. **Dark/Light Theme** — Toggle with system preference detection and localStorage persistence
21. **PWA Support** — Installable with service worker, offline caching, custom icons
22. **Settings Screen** — Password change, bulk note deletion, subscription management
23. **Keyboard Shortcuts** — Cmd/Ctrl+K (command palette), standard editor shortcuts
24. **Homepage** — Marketing landing page with feature showcase
25. **Journey/Blog Page** — Public blog powered by `journey_posts` table, populated via webhook

### Infrastructure

26. **Error Tracking** — Sentry integration with browser tracing and session replay
27. **Analytics** — Mixpanel event tracking
28. **Firebase Hosting** — Deployed with security headers (CSP, HSTS, X-Frame-Options)
29. **CI/CD** — GitHub Actions for type-check, lint, test; auto-deploy on merge to main
30. **Persistent Storage** — Requests `navigator.storage.persist()` to prevent IndexedDB eviction

---

## Potential Bugs Found

### 🔴 Critical (Security / Data Loss)

#### 1. No Authentication on `create-checkout` Endpoint
- **File:** `supabase/functions/create-checkout/index.ts`
- **Issue:** Any unauthenticated client can create Stripe checkout sessions for ANY user ID. The function accepts `userId` from the request body without verifying the caller's identity. Note: Supabase's built-in "Verify JWT" toggle is **not sufficient** — it only checks that the JWT is validly signed, which the public anon key satisfies. It does not verify the caller is an authenticated user or that they match the `userId` in the request.
- **Recommended Solution:** Add in-function authorization logic. Extract the caller's Bearer token from the `Authorization` header, create a Supabase client with that token, and call `supabase.auth.getUser()` to get the real authenticated user. Then verify `user.id === userId` from the request body. Return `401` if unauthenticated or `403` if IDs don't match. Example:
  ```typescript
  const token = req.headers.get('Authorization')?.replace('Bearer ', '')
  const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  })
  const { data: { user }, error } = await supabaseClient.auth.getUser()
  if (!user) return new Response('Unauthorized', { status: 401 })
  if (user.id !== userId) return new Response('Forbidden', { status: 403 })
  ```

#### 2. No Authentication on `verify-checkout` Endpoint
- **File:** `supabase/functions/verify-checkout/index.ts`
- **Issue:** Any client can call this with a valid Stripe `sessionId` and upgrade the corresponding user to Pro without authentication. This is especially dangerous because the `sessionId` is exposed in the URL redirect (`?session_id={CHECKOUT_SESSION_ID}`), making it guessable/observable. The built-in "Verify JWT" toggle does not help here — the public anon key passes that check.
- **Recommended Solution:** Same pattern as above — add in-function auth. Extract the caller's Bearer token, verify the real user via `supabase.auth.getUser()`, then confirm `user.id === session.metadata.userId` (the userId stored in the Stripe session). Return `401` if unauthenticated or `403` if the authenticated user doesn't match the session's intended user.

#### 3. Hardcoded Webhook Secret Exposed in Repository [Don't fix for now]
- **Files:** `opal-prompt.md`, `seed.cjs`
- **Issue:** The webhook authorization token is committed to the repository in plain text. Anyone with repo access can post unauthorized content to the Journey blog.
- **Recommended Solution:** Immediately revoke the current token. Replace all hardcoded references with `process.env.OPAL_WEBHOOK_SECRET` (in `seed.cjs`) and document the variable in `.env.example`. Remove the actual token from `opal-prompt.md` and use a placeholder like `<YOUR_OPAL_WEBHOOK_SECRET>`.

#### 4. Sentry Sending PII to External Service [Don't fix for now]
- **File:** `src/main.tsx:14`
- **Issue:** `sendDefaultPii: true` sends Personally Identifiable Information (IP address, user agent, cookies) to Sentry's servers. For a note-taking app handling private content, this is a privacy concern.
- **Recommended Solution:** Set `sendDefaultPii: false`. If user identification is needed for error triage, use Sentry's `setUser()` with only a hashed/anonymous user ID.

#### 5. `past_due` Subscriptions Incorrectly Marked Non-Pro
- **File:** `supabase/functions/stripe-webhook/index.ts:84`
- **Issue:** `isPro = subscription.status === 'active'` only checks for `active` status. A `past_due` subscription means the payment failed but the subscription is still valid (Stripe retries payment). Marking these users as non-Pro prematurely revokes access.
- **Recommended Solution:** Change to `isPro = ['active', 'past_due', 'trialing'].includes(subscription.status)` to cover all valid subscription states.

---

### 🟡 High (Race Conditions / Data Integrity)

#### 6. Version Bumped Before Push Confirmation
- **File:** `src/db/sync.ts:186-197`
- **Issue:** The local note version is incremented in IndexedDB *before* the push RPC call. If the push fails (network error, server error), the version is already bumped. On retry, the version is bumped again, leading to indefinite inflation.
- **Recommended Solution:** Capture the current version, send it with the push RPC, and only update the local version *after* a successful server response. Use the server-returned version if available.

#### 7. Race Condition on Rapid Note Switching
- **File:** `src/App.tsx:78-86`
- **Issue:** When the user switches notes rapidly, multiple async `getNote()` calls race. A slower fetch for note A can resolve *after* the user has already switched to note B, overwriting the editor with stale content.
- **Recommended Solution:** Use an `AbortController` or a monotonically increasing request ID. In the useEffect, create a `let cancelled = false` flag, set it to `true` in the cleanup function, and check `if (!cancelled)` before calling `setEditorContent()`.

#### 8. Race Condition in `handleNewNote`
- **File:** `src/App.tsx:103-118`
- **Issue:** The `isCreatingNoteRef` guard is reset in the `finally` block, but async operations (`discardIfEmpty`, `createNote`) may not have fully completed. A fast double-click can bypass the guard.
- **Recommended Solution:** Keep `isCreatingNoteRef.current = true` until all async operations (including state updates) are confirmed complete. Alternatively, disable the "New Note" button in the UI while `isCreatingNoteRef.current` is true.

#### 9. Stripe Checkout Verification — No Timeout or Error Feedback
- **File:** `src/App.tsx:302-320`
- **Issue:** If `verifyCheckoutAndRefreshProfile` fails silently or hangs, the user sees a loading screen indefinitely with no way to recover.
- **Recommended Solution:** Add a timeout (e.g., 15 seconds) that shows an error message and a "Retry" button. Wrap the call in try-catch and display errors to the user. Also clear the `setTimeout` in the useEffect cleanup to prevent stale updates on unmount.

#### 10. State Updates After Component Unmount in useSync
- **File:** `src/hooks/useSync.ts:66-72`
- **Issue:** If the component unmounts while `syncFn()` is executing, state updates (`setStatus`, `setLastSyncedAt`) fire on an unmounted component.
- **Recommended Solution:** Add a `mountedRef` boolean ref. Set it to `true` on mount and `false` on cleanup. Check `if (mountedRef.current)` before every state update in the sync callback.

#### 11. Stale userId in Sync Closure
- **File:** `src/hooks/useSync.ts:30-107`
- **Issue:** If `userId` changes during an in-flight sync (e.g., user signs out and signs in as a different user), the old sync's results update state for the new user.
- **Recommended Solution:** Capture `userId` at the start of each sync call. Before updating state, verify `userId === currentUserIdRef.current`. If they differ, discard the results.

#### 12. Conflicted Notes Not Cleaned from Tracking Set
- **File:** `src/db/sync.ts:212-237`
- **Issue:** When a server conflict is detected, the note is left in `locallyModifiedNoteIds`. On the next sync cycle, it's re-pushed with potentially stale local data instead of being re-fetched from the database.
- **Recommended Solution:** Remove conflicted note IDs from `locallyModifiedNoteIds` after conflict detection. On the next sync cycle, re-query these notes from Dexie to get the latest local state before pushing.

#### 13. Image Associated with Wrong Note on Note Switch
- **File:** `src/lib/imageHandler.ts:77-99`
- **Issue:** `getNoteId()` is called once at the start. If the user switches notes between the paste event and the async `saveImage()` call, the image is saved under the wrong note.
- **Recommended Solution:** Re-validate `noteId` immediately before calling `saveImage()`. Alternatively, pass `noteId` as a parameter captured at paste time and verify it still matches the active note before saving.

#### 14. No Error Handling in Auth Handlers
- **File:** `src/App.tsx:251-265`
- **Issue:** `handleSignIn` and `handleSignUp` call async Supabase auth methods without try-catch. If they throw (network error, invalid credentials), the promise rejection is unhandled.
- **Recommended Solution:** Wrap in try-catch. Set an error state variable and display the error message in the AuthScreen UI. Clear the error on subsequent attempts.

---

### 🟠 Medium (Memory Leaks / Logic Errors)

#### 15. Blob URL Memory Leak in Image Handler
- **File:** `src/lib/imageHandler.ts:91-104`
- **Issue:** `URL.createObjectURL(file)` creates a blob URL for preview. If `compressImage()` throws an error, the preview URL is never revoked, leaking memory.
- **Recommended Solution:** Wrap the image processing in try-finally. In the `finally` block, call `URL.revokeObjectURL(previewUrl)` for any URLs created during the operation.

#### 16. Blob URL Leak in `resolveImageUrls`
- **File:** `src/db/images.ts:150`
- **Issue:** Multiple blob URLs are created in a loop via `URL.createObjectURL()`. The caller must explicitly call `revokeImageUrls()`, but there's no guarantee (component unmount, async error).
- **Recommended Solution:** Return a cleanup function alongside the resolved URLs. In consuming React components, call the cleanup in a `useEffect` return. Consider using a `WeakRef`-based cache or `FinalizationRegistry` for automatic cleanup.

#### 17. Unbounded `itemRefs` Map in CommandPalette
- **File:** `src/components/CommandPalette.tsx:72, 312-323`
- **Issue:** The `itemRefs` Map accumulates DOM element references for every search result ever rendered. Old references are never removed, causing unbounded memory growth.
- **Recommended Solution:** Clear the `itemRefs` Map whenever the search query changes or the palette closes. Alternatively, use a callback ref pattern that removes entries when elements unmount.

#### 18. Session Key Removal May Fail on Sign Out
- **File:** `src/hooks/useAuth.ts:296-301`
- **Issue:** During sign out, the code constructs a localStorage key by parsing `VITE_SUPABASE_URL` with `new URL()`. If the env var is undefined or malformed, `new URL()` throws, and the catch block silently ignores it — leaving the session in localStorage.
- **Recommended Solution:** Compute and store the localStorage key name during initialization (when `VITE_SUPABASE_URL` is known to be valid). Reference the stored key during sign out. Alternatively, iterate all localStorage keys matching the Supabase auth pattern `sb-*-auth-token`.

#### 19. setTimeout Not Cleared on Unmount
- **File:** `src/App.tsx:314-315`
- **Issue:** A `setTimeout` is used in the checkout verification flow but is never cleared if the component unmounts before it fires, causing a stale state update.
- **Recommended Solution:** Store the timeout ID in a ref: `const timeoutRef = useRef<number>()`. Assign `timeoutRef.current = setTimeout(...)`. In the useEffect cleanup, call `clearTimeout(timeoutRef.current)`.

#### 20. Missing Null Check in `handleSelectNote`
- **File:** `src/App.tsx:159-167`
- **Issue:** `getNote(noteId)` could return `null` (e.g., note was deleted in another tab). The code accesses `note.content` without checking, which would throw a runtime error.
- **Recommended Solution:** Add `if (!note) return;` after the `getNote` call. Optionally show a toast/notification that the note was not found.

#### 21. Global `locallyModifiedNoteIds` Set Never Expires
- **File:** `src/hooks/useNotes.ts:15`
- **Issue:** This module-level `Set` tracks dirty notes but is never cleared on tab crash or session end. If a tab crashes mid-sync, dirty IDs persist forever and are re-pushed on reload.
- **Recommended Solution:** Use `sessionStorage` instead of a global Set (auto-cleared on tab close). Alternatively, add a TTL per entry and prune expired entries before each sync.

#### 22. Non-null Assertion on Canvas Context
- **File:** `src/lib/imageCompression.ts:34`
- **Issue:** `canvas.getContext('2d')!` uses a non-null assertion. In rare cases (e.g., browser resource exhaustion, certain security contexts), `getContext` returns `null`, causing a crash.
- **Recommended Solution:** Replace with `const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Failed to create canvas 2D context');`.

#### 23. Silent Error Swallowing in PaywallModal
- **File:** `src/components/PaywallModal.tsx:14-21`
- **Issue:** The upgrade handler catches errors but doesn't display them. The button disables on click and stays disabled after failure, leaving the user with no feedback.
- **Recommended Solution:** Add an `error` state. In the catch block, set `setError(err.message)`. Display the error below the button. Re-enable the button after failure so the user can retry.

#### 24. Success Message Never Auto-Dismisses in Settings
- **File:** `src/components/SettingsScreen.tsx:59`
- **Issue:** After a successful password change, the success message is set but never cleared. It persists indefinitely, even if the user navigates away and returns.
- **Recommended Solution:** Add `setTimeout(() => setSuccessMessage(''), 5000)` after setting the success message. Clear the timeout on unmount.

#### 25. Fragile Regex for Image ID Extraction in Editor
- **File:** `src/components/Editor.tsx:134-144`
- **Issue:** Image IDs are extracted from HTML content using a regex pattern. If IDs contain special characters or the HTML structure varies slightly, the regex fails silently, causing images to not be persisted.
- **Recommended Solution:** Use `DOMParser` to parse the HTML string into a DOM tree, then query `img[src^="yellowpad://"]` elements to extract IDs reliably. Example: `new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img[src^="yellowpad://"]')`.

#### 26. Double Profile Fetch on Auth State Change
- **File:** `src/hooks/useAuth.ts:58-73, 111-126`
- **Issue:** `fetchProfile` is called both in the `getSession().then()` callback and in `onAuthStateChange`. The `INITIAL_SESSION` event filter may not prevent both from firing, causing duplicate profile API calls.
- **Recommended Solution:** Use a `profileFetchedRef` boolean ref. Set it to `true` after the first successful fetch. Skip subsequent fetches if already `true`. Reset on sign-out.

---

### 🟢 Low (Code Quality / Minor)

#### 27. 100% Sentry Trace Sampling in Production
- **File:** `src/main.tsx:21-22`
- **Issue:** `tracesSampleRate: 1.0` means every single transaction is traced, causing excessive bandwidth usage and Sentry costs in production.
- **Recommended Solution:** Reduce to `tracesSampleRate: 0.1` (10%) for production. Use environment-based configuration: `tracesSampleRate: import.meta.env.DEV ? 1.0 : 0.1`.

#### 28. Duplicate localStorage Write in useTheme
- **File:** `src/hooks/useTheme.ts:29-31`
- **Issue:** `localStorage.setItem(STORAGE_KEY, theme)` is called twice in the same useEffect — a copy-paste error.
- **Recommended Solution:** Remove the duplicate line.

#### 29. `log.warn()` Used for Informational Messages
- **File:** `src/db/sync.ts` (multiple lines)
- **Issue:** Messages like "sync() ENTER" and "Status -> syncing" are logged at WARN level. This clutters warning-level logs and makes it harder to spot real issues.
- **Recommended Solution:** Change `log.warn()` to `log.info()` or `log.debug()` for non-error status messages. Reserve `log.warn()` for unexpected-but-recoverable situations.

#### 30. Deprecated `navigator.platform` Usage
- **File:** `src/components/Toolbar.tsx`
- **Issue:** `navigator.platform` is deprecated and may be removed in future browsers. Used to detect macOS for keyboard shortcut hints (⌘ vs Ctrl).
- **Recommended Solution:** Use `navigator.userAgentData?.platform` with a fallback: `const isMac = navigator.userAgentData?.platform === 'macOS' || /Mac/.test(navigator.userAgent);`.

#### 31. Wrong Clone URL in README
- **File:** `README.md:16`
- **Issue:** The git clone command references `the-yellow-pad` instead of the actual repository name, likely a copy-paste leftover.
- **Recommended Solution:** Update to the correct repository URL.

#### 32. CI Pipeline Missing Build Step
- **File:** `.github/workflows/ci.yml`
- **Issue:** The CI workflow runs type-check, lint, and tests but doesn't run `vite build`. Build-time errors (e.g., missing imports, Vite plugin issues) can slip through.
- **Recommended Solution:** Add `- run: pnpm run build` after the lint step (or in parallel).

#### 33. Timeout Leak in Custom Fetch Wrapper
- **File:** `src/lib/supabase.ts:28-50`
- **Issue:** `fetchWithTimeout` creates a 15-second `setTimeout` for each request. If the caller's `AbortController` fires first, the timeout lingers until it expires, wasting resources.
- **Recommended Solution:** Listen for the caller's abort signal and clear the timeout: `signal?.addEventListener('abort', () => clearTimeout(timeoutId))`.

#### 34. No Debouncing on Concurrent Auth Attempts
- **File:** `src/hooks/useAuth.ts:212-241`
- **Issue:** No guard prevents double-clicking the sign-in/sign-up button from triggering two concurrent auth requests.
- **Recommended Solution:** Add an `isAuthenticating` ref or state. Set it `true` before the auth call, `false` after. Return early at the top of each handler if already authenticating. Also disable the button in the UI when loading.

---

## Bug Summary by Category

| Category                | Count | Severity Range      |
|-------------------------|-------|---------------------|
| Security (Auth/Secrets) | 5     | 🔴 Critical         |
| Race Conditions         | 9     | 🟡 High             |
| Memory Leaks            | 5     | 🟠 Medium           |
| Error Handling          | 6     | 🟡–🟠 High–Medium   |
| Logic Errors            | 4     | 🟠 Medium           |
| Code Quality            | 5     | 🟢 Low              |
| **Total**               | **34**|                     |

---

## Recommended Fix Priority

### Immediate (Security) — Fix Before Next Deploy
1. Add JWT authentication to `create-checkout` and `verify-checkout` Supabase functions
2. Remove hardcoded webhook secret from `opal-prompt.md` and `seed.cjs`; use environment variables
3. Set `sendDefaultPii: false` in Sentry configuration
4. Fix Stripe webhook to treat `past_due` and `trialing` as valid Pro statuses

### High Priority (Data Integrity) — Fix This Sprint
5. Add AbortController / cancellation flag to `App.tsx` note-switching effect
6. Fix version bump timing in `sync.ts` — only bump after successful push
7. Add try-catch with error display to `handleSignIn` / `handleSignUp`
8. Remove conflicted notes from `locallyModifiedNoteIds` after conflict detection
9. Add null check in `handleSelectNote` before accessing note properties
10. Fix stale userId closure in `useSync.ts`

### Medium Priority (UX / Stability) — Fix Next Sprint
11. Fix blob URL memory leaks in `imageHandler.ts` and `images.ts`
12. Add error display and retry to `PaywallModal.tsx` upgrade flow
13. Add auto-dismiss for success/error messages in `SettingsScreen.tsx`
14. Clean up `itemRefs` Map in `CommandPalette.tsx` on query change
15. Add timeout and error feedback to Stripe checkout verification flow
16. Clear `setTimeout` on component unmount in `App.tsx`
17. Replace fragile regex with DOMParser in `Editor.tsx`

### Low Priority (Code Quality) — Fix When Convenient
18. Reduce Sentry `tracesSampleRate` to 10% in production
19. Remove duplicate localStorage write in `useTheme.ts`
20. Change `log.warn()` to `log.info()` for informational messages in `sync.ts`
21. Replace deprecated `navigator.platform` in `Toolbar.tsx`
22. Fix clone URL in `README.md`
23. Add `pnpm run build` step to CI pipeline
24. Fix timeout leak in `supabase.ts` custom fetch wrapper
25. Add auth request debouncing in `useAuth.ts`
