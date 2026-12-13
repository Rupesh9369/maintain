# 9 Real-World Failure Scenarios to Test on Your App

Apps rarely fail in clean, local `localhost` conditions—they fail on flaky networks, during third-party outages, and when users tap things at the worst possible moment. Test these **9 real-world edge cases** before shipping.

---

## 1. The Hotel Wi-Fi Blocks Your API
- **What Happens:** Corporate networks, airport Wi-Fi, or hotel captive portals intercept traffic and return an HTML login page (or `403`/`Connection Reset`) instead of your API's JSON response.
- **What Breaks:** Calling `response.json()` blindly throws a `SyntaxError` and crashes the app.
- **How to Fix & Test:**
  - Check `response.ok` and `Content-Type: application/json` before parsing JSON.
  - Use standard HTTPS (`443`) on clean, reputable domains.
  - Show a clear *"Network blocked or offline—check your Wi-Fi connection"* message with a **Retry** button.

## 2. Your API Takes 30 Seconds to Answer
- **What Happens:** A cold start, heavy query, or congested mobile network makes an API call hang for 30+ seconds.
- **What Breaks:** Users see an infinite spinner, tap the button 5 more times, or the browser/server silently times out.
- **How to Fix & Test:**
  - Set explicit request timeouts (`AbortController` on the client, timeout configs on server/SDKs).
  - Show immediate loading feedback (skeletons/progress states) and disable duplicate submissions while pending.
  - Cancel stale in-flight requests when the user navigates away or changes filters.
  - Test using browser DevTools **Network Throttling (Slow 3G)**.

## 3. Your AI Provider Goes Down
- **What Happens:** OpenAI, Anthropic, Gemini, or another critical third-party API returns `502`/`503`/`429` or experiences an outage.
- **What Breaks:** Your entire app becomes unusable or shows raw technical errors.
- **How to Fix & Test:**
  - Add fallback logic (e.g., switch to a backup model/provider or serve cached/non-AI fallback content).
  - Use retries with exponential backoff for transient `429`/`5xx` errors, and a circuit breaker if the provider is completely down.
  - Display a calm, helpful message (*"AI assistant is temporarily busy—please try again in a moment"*).

## 4. The Same Request Hits Twice
- **What Happens:** A user double-clicks "Pay" or "Submit", or a flaky mobile connection automatically retries a `POST` request.
- **What Breaks:** Double charges, duplicate orders, duplicate database records, or two identical emails sent.
- **How to Fix & Test:**
  - Disable submit buttons immediately on click while a request is in flight.
  - Use **Idempotency Keys** on payment and mutation endpoints so repeated requests with the same key return the original result without executing twice.
  - Enforce database unique constraints where duplicates must never happen.

## 5. My Login Expires Mid-Session
- **What Happens:** A user spends 20 minutes filling out a long form or editing content, and their JWT/session expires right before they click "Save".
- **What Breaks:** The API returns `401 Unauthorized`, the app redirects to `/login`, and all their unsaved work is wiped out.
- **How to Fix & Test:**
  - Implement automatic silent token refresh (using refresh tokens) before or on `401` responses.
  - Draft/save unsaved form state locally (`localStorage` / `sessionStorage`) or open an inline re-authentication modal so the user never loses their work.

## 6. The Image Never Loads
- **What Happens:** An avatar, product photo, or CDN image fails to load due to a broken URL, slow network, or ad blocker.
- **What Breaks:** Ugly broken-image icons, collapsed cards, or layout jumps (CLS).
- **How to Fix & Test:**
  - Always reserve explicit `width` / `height` (or `aspect-ratio`) on image containers.
  - Provide meaningful `alt` text and an `onError` fallback image/initials avatar.
  - Test by blocking image URLs in DevTools Network panel.

## 7. Your Server Says Error and the App Shows Nothing
- **What Happens:** An API returns `500 Internal Server Error` or unexpected `null`/empty data, and the UI crashes into a blank white screen.
- **What Breaks:** Users are stuck on an empty page with no idea what happened and no way to recover.
- **How to Fix & Test:**
  - Wrap components in **Error Boundaries** (React) and handle non-2xx responses in every data-fetching hook.
  - Render a clean fallback error state (*"Something went wrong"*) with a **Try Again** or **Go Home** button.
  - Never assume `data.items` exists—use safe optional chaining and defaults.

## 8. I Open a Push Notification on Something You Deleted
- **What Happens:** A user taps a push notification, email link, or bookmark pointing to `/posts/123` or `/orders/456`, but that item was already deleted.
- **What Breaks:** The app crashes with a `TypeError: Cannot read properties of null` or hangs on an endless loading spinner.
- **How to Fix & Test:**
  - Handle `404 Not Found` cleanly on every detail page and deep link.
  - Show a clear *"This item is no longer available"* screen with a button back to the main feed/dashboard.

## 9. I Lose Signal Right After Paying
- **What Happens:** The user completes payment on Stripe/Apple Pay/UPI, and their phone drops signal before the `/checkout/success` redirect finishes loading.
- **What Breaks:** The user was charged, but the app never received the client-side confirmation, so their account isn't upgraded or their order isn't created.
- **How to Fix & Test:**
  - **Never** rely on the client redirect to fulfill a purchase—always fulfill orders/subscriptions on the server via **payment webhooks** (`checkout.session.completed`, `payment_intent.succeeded`).
  - When the user regains signal and reopens the app, automatically re-fetch their account/order status from the server (or reconcile by checkout session ID) so their purchase appears immediately.

---

## Reusable Edge-Case Audit Prompt (Copy-Paste)
> *"Audit my app against these 9 real-world failure scenarios: (1) Wi-Fi/captive portal blocking the API or returning HTML instead of JSON, (2) 30-second API latency and missing timeouts, (3) AI/third-party provider outage, (4) duplicate/double-submitted requests without idempotency, (5) auth session expiring mid-form without saving state, (6) broken/failed image loads, (7) server 500 errors causing a blank screen, (8) deep links/push notifications pointing to deleted records, and (9) losing signal right after payment. Tell me what breaks today and fix each gap."*
