# 9 Real-User Stress Tests for Any AI-Coded App

AI-coded apps usually look great in a clean desktop browser on fast Wi-Fi. Before you ship, run these **9 real-user stress tests** to make sure your app doesn't break the moment real people use it.

---

## 1. Open It with a Bad Connection
- **The Test:** Throttle your browser DevTools to **Slow 3G** or toggle **Offline** mid-load.
- **What Breaks:** Endless blank screens, hanging spinners, or unhandled `fetch` crashes.
- **How to Pass:** Show skeleton loaders immediately, set explicit request timeouts, catch network failures cleanly, and display a clear offline/retry message.

## 2. Hit Back Halfway Through Sign-Up
- **The Test:** Start a multi-step sign-up or onboarding flow, press the browser/phone **Back** button halfway through, then go forward again.
- **What Breaks:** Lost form progress, broken step routing, or a half-created database account that blocks the user from finishing sign-up with *"Email already exists."*
- **How to Pass:** Keep multi-step progress in URL params or `sessionStorage`, handle partial onboarding cleanly, and allow users to resume incomplete sign-ups without errors.

## 3. Rotate Your Phone (Portrait ↔ Landscape)
- **The Test:** Open forms, modals, and dashboards on mobile and rotate between portrait and landscape.
- **What Breaks:** Cut-off modals that can't scroll, overlapping buttons, fixed-height containers hiding the "Submit" button behind the keyboard, or lost component state.
- **How to Pass:** Avoid rigid `100vh` / fixed pixel heights on scrollable containers (use `min-h-dvh` and `overflow-y-auto`), and test responsive breakpoints in both orientations.

## 4. Tap the Payment Button Twice
- **The Test:** Rapidly double-tap or double-click **Pay** / **Subscribe**.
- **What Breaks:** Two checkout sessions created, duplicate orders, or double charges.
- **How to Pass:** Disable the button immediately on the first click, show a loading label (*"Processing..."*), and enforce **Idempotency Keys** on your payment API.

## 5. Close the App Right After Saving Something
- **The Test:** Create or edit a record, click **Save**, and immediately close or hard-refresh the tab.
- **What Breaks:** If the app only updated local React state (or an optimistic UI update silently failed in the background), your saved changes vanish on reload.
- **How to Pass:** Confirm the database write actually succeeds (`200`/`201`) before showing *"Saved"*, and warn users or handle in-flight saves before tab close.

## 6. Crank Up the System Text Size
- **The Test:** Set browser/OS font size or zoom to **150%–200%**.
- **What Breaks:** Text overflows buttons, clips inside fixed-height cards, or overlaps adjacent icons.
- **How to Pass:** Use relative units (`rem`, `em`) instead of fixed `px` for typography and spacing, let containers grow with content (`min-height` instead of `height`), and allow text wrapping.

## 7. Switch Between Dark Mode and Light Mode
- **The Test:** Toggle OS/app appearance between Dark and Light mode across every screen (including modals, dropdowns, charts, and inputs).
- **What Breaks:** Invisible text (dark gray text on a dark background, or white text on a white input), harsh unstyled scrollbars, or illegible SVG icons.
- **How to Pass:** Use semantic theme tokens/CSS variables for backgrounds, borders, and text in both modes, and check contrast ratios on every component.

## 8. Type a Really Long Name
- **The Test:** Enter a 100-character name or a super long email address with no spaces (`aaaaaaaaaaaaaaaaaaaaaaaaaaaa@example.com`).
- **What Breaks:** Broken navbars, overflowing profile cards, horizontal page scrolling, or 500 database errors if the column is too short.
- **How to Pass:** Apply `truncate`, `line-clamp`, or `overflow-wrap: anywhere` (`break-words`) in CSS, and enforce clear `maxLength` validation on both frontend and backend.

## 9. Put a `<script>` in Your Username
- **The Test:** Set your username, bio, or comment to `<script>alert('XSS')</script>` or `<img src=x onerror=alert(1)>`.
- **What Breaks:** If the script executes or an alert pops up anywhere (profile, admin panel, emails), your app has a **Stored XSS** vulnerability.
- **How to Pass:** Never render user input as raw HTML (`dangerouslySetInnerHTML` / `innerHTML`), escape all output, sanitize any rich text with DOMPurify, and enforce a Content Security Policy (CSP).
