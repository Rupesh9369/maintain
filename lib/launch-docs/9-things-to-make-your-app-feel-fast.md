# 9 Things That Make Your App Feel Disgustingly Fast

Users don't just judge speed by raw server benchmarks—they judge **perceived speed** and **responsiveness**. These **9 techniques** (from foundational to niche) make an app feel instant.

---

## 1. Use Skeleton Loaders Instead of Spinners
- **How it works:** Show the approximate layout and shape of the incoming content (cards, text lines, avatars) while data is loading instead of a generic spinning circle.
- **Why it feels faster:** Spinners force users to stare at an empty box and notice the wait. Skeletons give immediate visual structure and make the transition to real content feel seamless.

## 2. Use Optimistic Updates & Cached-First Rendering
- **How it works:**
  - **Optimistic UI:** When a user taps *Like*, *Bookmark*, or *Send*, update the UI **immediately** as if it succeeded, then sync with the server in the background (rolling back cleanly only if the request fails).
  - **Stale-While-Revalidate:** Open the app/page showing cached data from the last visit immediately, then silently fetch fresh data in the background.
- **Why it feels faster:** Zero waiting for a network round-trip on common interactions and instant app startup.

## 3. Add Blur Placeholders to Images
- **How it works:** Render a tiny, blurred preview (`blurDataURL` / LQIP or ThumbHash) inside the image's reserved container while the full-resolution image downloads.
- **Why it feels faster:** Something meaningful is already on screen from frame one, so images fade in smoothly instead of popping out of nowhere.

## 4. Debounce Search & Cancel Old Requests
- **How it works:** Wait `200–350ms` after the user stops typing before firing a search request, and pass an `AbortController` signal to cancel any previous in-flight request whenever a new query is sent.
- **Why it feels faster & cleaner:** Prevents wasted API calls on every keystroke and guarantees an older, slower response never overwrites newer search results.

## 5. Virtualize Long Lists
- **How it works:** Use list virtualization (e.g., TanStack Virtual, `react-window`) so the DOM only renders the ~15–20 rows currently visible in the viewport (plus a small buffer) instead of all 1,000+ items.
- **Why it feels faster:** A 10,000-row table or feed scrolls at a locked 60–120 FPS with minimal memory and instant initial render.

## 6. Serve Modern Image Formats at the Right Size
- **How it works:** Serve **AVIF** or **WebP** instead of raw PNG/JPEG, and use responsive `srcset` / `sizes` (or a CDN image optimizer) so a mobile phone downloads a `400px` image instead of a `2400px` desktop photo.
- **Why it feels faster:** Cuts image payload sizes by 60–90% on mobile connections.

## 7. Prefetch on Hover or `touchstart`
- **How it works:** Start fetching the next route's JavaScript bundle and data as soon as the user hovers over a link (`onMouseEnter` / `onPointerEnter`) or begins touching it (`onTouchStart`)—before they even finish clicking.
- **Why it feels faster:** Humans take ~100–300ms between hovering/touching and completing a click, giving your app a huge head start so the next screen opens almost instantly.

## 8. Preload Fonts & Match Fallback Metrics
- **How it works:** Preload critical `.woff2` font files (`<link rel="preload" as="font" crossorigin>`) and configure fallback font metrics (`size-adjust`, `ascent-override`, `descent-override`, or `next/font`) so the system fallback font has the exact same width and line height as your custom font.
- **Why it feels faster:** Text renders immediately *and* never shifts or reflows when the custom web font finishes loading.

## 9. Trigger Safe Actions on `pointerdown` Instead of `click`
- **How it works:** `click` only fires after the user presses *and releases* the mouse button or finger—adding roughly **80–150ms** of dead delay. For non-destructive, non-scrollable UI controls (like dropdown triggers, tabs, toggles, or navigation menus), firing on `onPointerDown` makes the UI react the instant the finger or mouse touches it.
- **Caveat:** Keep `click` for destructive actions (e.g., *Delete*, *Pay*) and items inside scrollable lists so users can still scroll or drag away without accidentally triggering an action.
