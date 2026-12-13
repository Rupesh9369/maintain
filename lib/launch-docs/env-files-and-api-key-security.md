# `.env` Files & Why Your API Keys Are Still Exposed

Many developers—especially when moving fast—assume that putting an API key inside a `.env` file automatically keeps it secret. **That is only true if the key stays strictly on your backend server.**

---

## Why `.env` Does Not Protect Frontend Keys
If your frontend code (browser JavaScript/TypeScript or a mobile app) calls a third-party paid API like OpenAI directly, the API key **must be shipped to the user's device** for the request to work.

1. **In a Web App:**
   - Build tools bundle environment variables into the client JavaScript (especially anything prefixed with `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_`, etc.).
   - Anyone can open **Browser DevTools → Network tab**, inspect the outgoing API request, and copy your `Authorization: Bearer ...` key in seconds.
2. **In a Mobile App:**
   - Anyone can download the `.apk` or `.ipa` package, inspect or decompile the bundle, and extract hardcoded or `.env`-injected keys.

**What happens next:** Attackers take your leaked key and run their own AI workloads, scraping, or spam bots on your account—and **you get stuck with the bill**.

---

## The Fix: Proxy Through Your Own Server

### 1. Keep Secret Keys Strictly Server-Side
- **Never** call paid third-party APIs (OpenAI, Anthropic, Stripe secret keys, Resend, etc.) directly from the browser or mobile client.
- Instead:
  - **Client (Browser/App)** → sends a request to **Your Backend API** (`/api/chat`, serverless function, Edge Function, etc.).
  - **Your Backend API** → reads the secret key from server-side environment variables, calls OpenAI/third-party API, and returns only the safe response to the client.

### 2. Add Per-User Limits & Authentication
Even with the key hidden on your server, an unauthenticated or unlimited endpoint can still be abused to drain your API credits:
- **Require authentication** before allowing access to expensive endpoints.
- **Add rate limiting** (e.g., max requests per minute/hour per user or IP).
- **Add usage quotas** (e.g., daily token or credit caps per user/plan) and set hard spending limits on your provider dashboard.

---

## Quick Verification Checklist
- [ ] Zero secret keys use public prefixes (`NEXT_PUBLIC_`, `VITE_`, `REACT_APP_`, `EXPO_PUBLIC_`).
- [ ] All third-party AI/payment/email API calls happen on the server, never in browser `fetch()` calls.
- [ ] Network tab in DevTools shows requests going only to your own backend, with no third-party secret keys in headers or payloads.
- [ ] Server endpoints enforce authentication, rate limits, and per-user usage caps.
