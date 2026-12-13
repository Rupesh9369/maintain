# 22 Pre-Launch Checks to Avoid Shipping a Broken or Insecure App

A complete security, reliability, and performance checklist to run before deploying any web app to production—covering secrets, authorization, payments, performance, error handling, and verification.

---

## Security & Data Protection

### 1. Keep API Keys on the Server, Not in the Browser
- **What to do:** Store all private API keys (AI providers, payment secrets, email services, databases) strictly in server-side environment variables and call third-party APIs only from your backend.
- **Why:** Anything sent to the browser can be read in DevTools and abused at your expense.

### 2. Let a Signed-In User See Only Their Own Data
- **What to do:** Enforce authorization checks on every server endpoint and database query (e.g., `WHERE user_id = current_user.id` or Row-Level Security / RLS policies), never relying only on hiding buttons in the UI.
- **Why:** Prevents IDOR (Insecure Direct Object Reference) attacks where users change an ID in the URL or API request to read or modify someone else's data.

### 3. Never Trust the Price the Browser Sends
- **What to do:** Always look up product prices, discounts, and totals on the server from your database or payment provider (e.g., Stripe Price IDs) when creating a checkout session.
- **Why:** Anyone can tamper with a hidden form field or JSON payload in the browser and send `$0.01` instead of `$99.00`.

### 4. Turn Off Debug Mode Before Going Live
- **What to do:** Ensure `NODE_ENV=production`, `DEBUG=false`, and framework dev tools/verbose inspectors are disabled in production.
- **Why:** Debug modes often expose internal config, environment info, and slower unoptimized code paths.

### 5. Validate Every Form on the Server
- **What to do:** Validate types, lengths, formats, and business rules on the backend (using a schema validator like Zod, Joi, or Pydantic), even if you already validate on the frontend.
- **Why:** Client-side validation is only for UX; attackers can bypass it completely by sending direct `curl` or API requests.

### 6. Hide `.env` and Secret Files from the Web
- **What to do:** Ensure `.env`, `.git`, backup files, and config files are outside your public web root and explicitly blocked by your web server/hosting rules, and listed in `.gitignore`.
- **Why:** Exposing `/.env` or `/.git/config` publicly leaks your entire infrastructure's credentials in one request.

### 7. Hash Passwords; Don't Store Them in Plain Text
- **What to do:** Always hash passwords using a slow, salted adaptive hashing algorithm (such as **Argon2id**, **bcrypt**, or **scrypt**) or delegate auth to a trusted provider. Never store plain-text or fast-hashed (MD5/SHA1) passwords.
- **Why:** If your database is ever leaked, properly hashed passwords protect your users from immediate account compromise across other services.

### 8. Serve the Whole App Over HTTPS
- **What to do:** Enforce HTTPS across all pages, APIs, and assets, with automatic HTTP → HTTPS redirects and HSTS headers enabled.
- **Why:** Encrypts data in transit (tokens, passwords, cookies, user data) and prevents man-in-the-middle tampering.

### 9. Rate Limit Sign-In and Password Reset
- **What to do:** Apply strict rate limiting (per IP and per account/email) on `/login`, `/signup`, `/forgot-password`, and OTP verification endpoints.
- **Why:** Stops brute-force password guessing, credential stuffing, and email-bombing abuse.

### 10. Lock CORS to Your Own Site
- **What to do:** Configure Cross-Origin Resource Sharing (CORS) to allow requests only from your exact production domain(s), never `*` on authenticated or sensitive endpoints.
- **Why:** Prevents untrusted third-party websites from making unauthorized cross-origin requests to your API using a visitor's browser.

### 11. Set Timeouts on External API Calls
- **What to do:** Configure explicit request timeouts (e.g., 5–15 seconds) and sensible retry/fallback behavior on every outbound HTTP/SDK call.
- **Why:** If a third-party service hangs, missing timeouts will tie up your server threads/connections and take down your whole app.

### 12. Never Log Tokens or Passwords
- **What to do:** Scrub or omit `password`, `authorization`, `cookie`, `apiKey`, and session/JWT tokens from application logs, error trackers (like Sentry), and analytics.
- **Why:** Log files are often less restricted than databases; leaking credentials into logs creates a silent breach vector.

---

## Performance & User Experience

### 13. Show a Skeleton Screen While Content Loads
- **What to do:** Display structured skeleton placeholders (or meaningful loading states) while async data is fetching instead of a blank screen or jarring layout jump.
- **Why:** Improves perceived speed, prevents Cumulative Layout Shift (CLS), and reassures users the app is working.

### 14. Serve Images in a Modern Format, Not Huge PNGs
- **What to do:** Convert heavy PNG/JPEG images to **WebP** or **AVIF**, resize them to the dimensions actually rendered, and compress them.
- **Why:** Dramatically reduces page weight, speeds up Largest Contentful Paint (LCP), and lowers bandwidth costs.

### 15. Paginate Long Lists
- **What to do:** Use cursor-based or page-based pagination (or infinite scroll with bounded page sizes, e.g., 20–50 items) on tables, feeds, and API endpoints.
- **Why:** Loading thousands of rows at once slows down database queries, bloats memory, and freezes the browser UI.

### 16. Move Slow Work Off the Request
- **What to do:** Offload heavy or slow tasks (sending bulk emails, video/image processing, PDF generation, large AI jobs, webhooks) to background queues/workers instead of blocking the HTTP response.
- **Why:** Keeps your UI snappy and prevents request timeouts.

### 17. Lazy Load Images Below the Fold
- **What to do:** Add `loading="lazy"` (or framework image lazy-loading) to images that are not immediately visible in the initial viewport, while keeping above-the-fold hero images eager/prioritized.
- **Why:** Avoids wasting bandwidth and slowing down initial page load for off-screen images.

---

## Production Hygiene & Hardening

### 18. Strip Test Accounts and Debug Flags
- **What to do:** Remove seeded test/demo admin accounts, hardcoded bypass tokens, mock payment flags, and dev-only feature flags before launch.
- **Why:** Leftover test credentials (e.g., `admin@test.com / 123456`) are one of the most common ways newly launched apps get breached.

### 19. Hide Stack Traces on Error Pages
- **What to do:** Return generic, user-friendly error messages (e.g., *"Something went wrong"*) to clients in production while logging detailed stack traces privately on the server.
- **Why:** Stack traces reveal file paths, library versions, SQL queries, and internal architecture to attackers.

### 20. Cap Upload Size and File Type
- **What to do:** Enforce strict maximum file size limits and allowlist specific safe MIME types/extensions on the server before storing uploads.
- **Why:** Prevents storage exhaustion, server crashes, and malicious file uploads (like executable scripts or SVG XSS).

### 21. Turn Off Directory Listing
- **What to do:** Disable auto-indexing / directory browsing on your web server, static file host, and storage buckets.
- **Why:** Prevents visitors from browsing raw folder contents and discovering unlinked files or backups.

---

## Final Step

### 22. Test Every Check & Report What's Still Open
- **What to do:** Audit the codebase and live staging environment against items **1–21**, verify each with automated tests or manual checks, and produce a concise status report listing:
  - What is **verified and passing**
  - What was **fixed**
  - What is **still open / needs manual action** (e.g., DNS, dashboard settings, third-party keys)

---

## Reusable Audit Prompt (Copy-Paste)
You can paste this directly into your AI coding assistant before launching:

> *"I don't want to ship a broken app, so please audit and fix these 22 things across the codebase: (1) Keep API keys on the server, not in the browser. (2) Let a signed-in user see only their own data. (3) Never trust the price the browser sends. (4) Turn off debug mode before going live. (5) Validate every form on the server. (6) Hide `.env` and secret files from the web. (7) Hash passwords; don't store them in plain text. (8) Serve the whole app over HTTPS. (9) Rate limit sign-in and password reset. (10) Lock CORS to your own site. (11) Set timeouts on external API calls. (12) Never log tokens or passwords. (13) Show a skeleton screen while content loads. (14) Serve images in a modern format, not huge PNGs. (15) Paginate long lists. (16) Move slow work off the request. (17) Lazy load images below the fold. (18) Strip test accounts and debug flags. (19) Hide stack traces on error pages. (20) Cap upload size and file type. (21) Turn off directory listing. (22) Test those checks, then give me a short report of what's still open."*
