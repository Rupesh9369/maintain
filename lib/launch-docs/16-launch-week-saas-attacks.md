# 16 Launch-Week SaaS Attacks (And How to Stop Them)

The week you launch a SaaS app, automated bots and opportunistic users will probe for easy loopholes. Here are **16 real-world attacks** people try right after launch—and how to close each one before going live.

---

## 1. Logging In as `test@test.com`
- **The Attack:** Trying default or seeded test credentials (`test@test.com`, `admin@example.com`, `demo@app.com`).
- **Why It Happens:** Seed scripts or demo accounts created during development are accidentally left active in the production database.
- **How to Fix:** Remove all test/seed accounts from production, use separate databases for dev/staging/prod, and ensure no hardcoded bypasses exist.

## 2. Setting Password to `"password"`
- **The Attack:** Registering with `"password"`, `"123456"`, or a leaked password from past data breaches.
- **Why It Happens:** No minimum length, complexity, or breached-password checks are enforced on sign-up.
- **How to Fix:** Require a strong minimum length (8–12+ characters), block common/trivial passwords, and enable leaked-password protection (e.g., Have I Been Pwned check).

## 3. Reading Your Entire Database with a Key in Page Source
- **The Attack:** Viewing page source or DevTools to grab a database key (like a Firebase config or Supabase key) and querying every user's rows directly.
- **Why It Happens:** Putting a privileged/admin/service-role key in frontend code, or leaving Row-Level Security (RLS) disabled on tables accessible via a public anon key.
- **How to Fix:** Never expose service-role/admin database keys in client code, and enable strict **Row-Level Security (RLS)** on every table so users can only read/write their own rows.

## 4. Listing Everyone's Uploads
- **The Attack:** Hitting your storage bucket URL directly or guessing file paths to list and download other users' private uploads.
- **Why It Happens:** Storage buckets are set to public listing/read access instead of private per-user access.
- **How to Fix:** Set storage buckets to **private**, disable directory/bucket listing, and serve sensitive files only through short-lived **signed URLs** after checking ownership on the server.

## 5. Flipping `isPro: true` in the Browser
- **The Attack:** Editing `localStorage`, cookies, React/Redux state, or an API request body to set `isPro: true` or `plan: "pro"`.
- **Why It Happens:** Trusting client-side state or letting a user-editable profile endpoint update subscription/entitlement fields.
- **How to Fix:** Store and verify subscription status strictly on the server (updated only by verified payment webhooks), and never allow clients to modify `isPro`, `plan`, or `credits` fields.

## 6. Turning Off JavaScript to Walk Past Your Paywall
- **The Attack:** Disabling JavaScript in the browser (or fetching the page with `curl`) to read paid content that was only hidden by a frontend modal or JS check.
- **Why It Happens:** Rendering full paid data in the initial HTML/API response and relying on a client-side overlay to block it.
- **How to Fix:** Gate paid content and APIs **on the server**—do not send paid data in the HTML or JSON response unless the server confirms an active subscription.

## 7. Reading Your System Prompt in the Network Tab
- **The Attack:** Opening DevTools → Network to inspect the JSON payload sent to your AI endpoint and copying your proprietary system prompt or internal instructions.
- **Why It Happens:** Constructing the `messages: [{ role: "system", content: "..." }]` array on the frontend and sending it to your backend or directly to OpenAI.
- **How to Fix:** Keep all system prompts, rubrics, and tool definitions strictly on the backend server; accept only the user's message/input from the client.

## 8. Calling Your AI 10,000 Times on Your Bill
- **The Attack:** Writing a simple loop to hit your AI endpoint thousands of times, draining your OpenAI/Anthropic credits overnight.
- **Why It Happens:** Missing authentication, missing rate limits, and no per-user usage/token caps.
- **How to Fix:** Require login on AI endpoints, enforce per-user and per-IP rate limits, set daily/monthly credit quotas per plan, and configure hard spending caps on your AI provider account.

## 9. Signing Up with `+1` Emails for Free Trials Forever
- **The Attack:** Registering with `alex+1@gmail.com`, `alex+2@gmail.com`, `alex+3@gmail.com` (or Gmail dot tricks) to claim unlimited free trials.
- **Why It Happens:** Treating raw email strings as unique identities without normalizing them or checking trial eligibility.
- **How to Fix:** Normalize email addresses (strip `+tag` aliases and dots for Gmail/Googlemail when checking trial eligibility), require a payment method or phone/device verification for trials if needed, or limit free-tier abuse by IP/fingerprint.

## 10. Making 10,000 Accounts with One Script
- **The Attack:** Running an automated script against `/api/signup` to flood your database with 10,000 fake accounts.
- **Why It Happens:** No CAPTCHA, no rate limiting, and no email verification on registration.
- **How to Fix:** Add CAPTCHA (e.g., Cloudflare Turnstile) on sign-up, rate-limit registrations per IP, require email confirmation, and alert on sudden sign-up spikes.

## 11. Sending 500 Password Reset Requests to Someone Else's Inbox
- **The Attack:** Spamming `/api/forgot-password` with a target user's email address to flood their inbox and burn your email-sending quota.
- **Why It Happens:** Password-reset endpoints have no cooldown or rate limit per email/IP.
- **How to Fix:** Rate limit password-reset requests per target email (e.g., max 1 request per 60 seconds, 3–5 per hour) and per IP, plus add CAPTCHA if abused.

## 12. Uploading a 2GB Profile Picture
- **The Attack:** Uploading a massive 2GB file (or non-image executable) to exhaust your disk/storage, bandwidth, or server memory.
- **Why It Happens:** Checking file size only in the browser (`input` validation) or having no server/bucket upload size limit.
- **How to Fix:** Enforce strict max file size limits (e.g., 2–5 MB for avatars) and MIME/magic-byte validation at the server, reverse proxy, and storage presigned-URL policy level.

## 13. Finding a Key You Deleted in Git History
- **The Attack:** Cloning your public repo (or checking old commits) and running `git log -p` or a secret scanner to recover an API key you committed and "deleted" later.
- **Why It Happens:** Deleting a key in a new commit does **not** remove it from Git history.
- **How to Fix:** **Immediately rotate/revoke** any key that was ever committed to Git, remove it from `.env` tracking, enable GitHub Secret Scanning, and scrub history with `git filter-repo` if necessary.

## 14. Finding Your Staging Site on Google
- **The Attack:** Searching `site:yourdomain.com` or `staging.yourdomain.com` on Google and finding your unlaunched staging environment, test data, or admin tools.
- **Why It Happens:** Deploying staging to a public URL without authentication or search-engine blocking.
- **How to Fix:** Put staging/preview environments behind **Basic Auth, VPN, or SSO/login**, and return `X-Robots-Tag: noindex, nofollow` (plus `Disallow: /` in `robots.txt` on staging).

## 15. Using a Coupon, Refunding It, and Keeping the Plan
- **The Attack:** Buying a plan (or redeeming a promo), requesting a refund or chargeback, and continuing to use Pro features because the app never downgraded the account.
- **Why It Happens:** Handling `checkout.session.completed` to upgrade the user, but forgetting to listen for refund/cancellation/dispute events.
- **How to Fix:** Listen to `charge.refunded`, `charge.dispute.created`, and `customer.subscription.deleted` webhooks to automatically revoke Pro access and entitlements.

## 16. Sending Your Payment Webhook Myself
- **The Attack:** Sending a forged `POST /api/webhooks/stripe` request pretending to be Stripe with `{ "type": "checkout.session.completed", "userId": "..." }` to unlock Pro for free.
- **Why It Happens:** Accepting webhook JSON without verifying the cryptographic signature header.
- **How to Fix:** Always verify the `Stripe-Signature` (or equivalent provider signature) using your webhook signing secret against the **raw request body** before trusting any event.

---

## Reusable SaaS Launch-Week Audit Prompt (Copy-Paste)
> *"Audit my SaaS backend and frontend against these 16 launch-week attacks: (1) logging in as `test@test.com`, (2) weak passwords like `password`, (3) exposed DB keys or missing RLS in page source, (4) listing everyone's uploads, (5) flipping `isPro: true` in the browser, (6) bypassing the paywall with JS disabled, (7) reading the AI system prompt in the network tab, (8) calling AI 10,000 times without rate limits/quotas, (9) `+1` email alias abuse for infinite free trials, (10) scripted 10,000 account creation, (11) flooding 500 password resets to one inbox, (12) uploading a 2GB profile picture, (13) secrets left in Git history, (14) staging site indexed by Google, (15) keeping Pro after a refund/dispute, and (16) spoofing payment webhooks. Report which ones are vulnerable and fix them."*
