# 10 "Denial of Wallet" Attacks That Drain Your AI & Cloud Bill

Even if an attacker never steals a single password, they can bankrupt a vibe-coded app overnight by triggering uncapped AI calls, third-party APIs, database queries, and bandwidth. Here are **10 cost-explosion attacks** and how to stop each one.

---

## 1. Switching Your AI to the Most Expensive Model
- **The Attack:** Inspecting the `/api/chat` request and changing `model: "gpt-4o-mini"` to the most expensive reasoning or flagship model available on your provider account.
- **Why It Happens:** The frontend sends the `model` name in the request body, and the backend passes it straight to OpenAI/Anthropic without checking.
- **How to Fix:** **Never** let the client choose the raw model string. Hardcode or map tier-approved models strictly on the server (e.g., `plan === "pro" ? "model-a" : "model-b"`).

## 2. Reloading Your Map a Million Times
- **The Attack:** Opening your page with a Google Maps or Mapbox embed and refreshing it thousands of times via a script (each map load costs money).
- **Why It Happens:** No domain/HTTP referrer restrictions on the map API key, no rate limiting, and loading interactive maps eagerly even when not needed.
- **How to Fix:** Lock your Maps API key to your exact domain, use static map images or click-to-load where possible, lazy-load maps below the fold, and set daily quota caps in Google Cloud / Mapbox.

## 3. Asking Your Chatbot to "Say Hi Forever"
- **The Attack:** Prompting the chatbot to repeat a word 10,000 times or write a 50,000-word essay on every request to burn expensive output tokens.
- **Why It Happens:** Calling the LLM without `max_tokens` (or `max_output_tokens`) and without capping conversation history length.
- **How to Fix:** Always set a sensible `max_tokens` limit on the server, truncate/summarize old conversation history, and enforce per-user daily/monthly token budgets.

## 4. Holding Refresh on a Homepage That Fetches Every Post
- **The Attack:** Holding `F5` or running a simple `curl` loop on your homepage, triggering massive uncached database reads or `N+1` queries on every single page load.
- **Why It Happens:** Fetching all rows without pagination, caching, or rate limiting on SSR/API routes.
- **How to Fix:** Paginate queries (`LIMIT 20`), add CDN/edge or Redis caching (`Cache-Control`, ISR) for public pages, and rate-limit aggressive traffic at the WAF/CDN level.

## 5. Telling Your AI to "Keep Searching Until It's 100% Sure"
- **The Attack:** Giving an AI agent a prompt that causes it to loop indefinitely—calling web search, RAG, or external tools dozens or hundreds of times for a single user query.
- **Why It Happens:** Running an agentic tool-calling loop (`while (!done)`) with no iteration cap or timeout.
- **How to Fix:** Always enforce a hard `maxSteps` / `maxIterations` limit (e.g., max 5–10 tool calls per turn), a per-request timeout, and a per-run cost/token ceiling.

## 6. Putting Your Images on Another Website with 1M Visitors (Hotlinking)
- **The Attack:** Embedding `<img src="https://yourapp.com/assets/hero.png">` or user-uploaded media URLs on a high-traffic external site so **your** CDN/storage pays for all their egress bandwidth.
- **Why It Happens:** Serving public assets without hotlink protection or signed/expiring URLs.
- **How to Fix:** Enable **Hotlink Protection** (block or check `Referer` headers on Cloudflare/CDN for user uploads and heavy media) or use signed URLs for private/user-generated content.

## 7. Talking to Your AI Voice for 8 Hours Straight
- **The Attack:** Leaving a real-time voice or TTS/STT WebSocket session open for hours, streaming continuous audio or silence on your per-minute voice API bill.
- **Why It Happens:** Real-time voice APIs charge per minute of active audio/connection, and the app has no session timeout or silence detection.
- **How to Fix:** Enforce a strict **max session duration** (e.g., 10–15 minutes), auto-disconnect on silence/inactivity, and track/cap voice minutes per user account.

## 8. Typing an Address One Letter at a Time (Un-Debounced Autocomplete)
- **The Attack:** Typing `"1600 Pennsylvania Avenue"` slowly—or scripting keystrokes—so each character fires a paid Google Places / Address Autocomplete API call (25+ billable calls for one address).
- **Why It Happens:** Calling the autocomplete API directly inside `onChange` with no debounce, no minimum character count, and no Places Session Token.
- **How to Fix:** **Debounce** input by `300–500ms`, require at least `3–4` characters before querying, use **Session Tokens** (so Google bills per completed search instead of per keystroke), and cache common results.

## 9. Hooking Your Chatbot Up to a 50,000-Person Discord Server
- **The Attack:** Copying your public `/api/chat` endpoint and wiring a Discord/Telegram bot to forward messages from 50,000 users directly to your backend.
- **Why It Happens:** The AI endpoint has no authentication, no CORS enforcement (which only blocks browsers, not server-to-server bots!), and no per-user rate limit.
- **How to Fix:** Require authenticated user sessions on all AI endpoints, enforce strict per-user rate limits and quotas, and verify CAPTCHA/human checks for any public/anonymous trial endpoints.

## 10. Uploading One Photo That Your App Resizes Forever
- **The Attack:** Uploading a **decompression bomb** (a tiny 50KB compressed PNG that expands to 50,000×50,000 pixels in memory) or hitting a dynamic image-resizing endpoint (`/resize?w=101`, `/resize?w=102`, ...) with thousands of arbitrary dimensions.
- **Why It Happens:** Image processors decode the full pixel dimensions into RAM without checking resolution limits, and unauthenticated resize endpoints generate and store infinite variants.
- **How to Fix:** Reject images exceeding safe pixel dimensions (e.g., max `4096×4096` pixels) and file size limits *before* decoding, allowlist only fixed preset widths (e.g., `320, 640, 1280`), and sign/restrict image transformation URLs.

---

## Reusable Billing-Protection Audit Prompt (Copy-Paste)
> *"Audit my app for Denial-of-Wallet / billing-explosion risks across these 10 scenarios: (1) client-controlled AI `model` parameters, (2) uncapped Map/Places API loads, (3) missing `max_tokens` and history caps on AI chat, (4) uncached homepage/DB queries vulnerable to refresh loops, (5) unbounded AI agent/tool-calling loops, (6) image/asset hotlinking, (7) uncapped AI voice/audio session durations, (8) un-debounced address/search autocomplete, (9) unauthenticated AI endpoints abusable by external bots, and (10) image decompression bombs or arbitrary dynamic resize widths. Show me what is unprotected and fix each one."*
