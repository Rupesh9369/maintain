# 20 Things to Do Before Your App Goes Viral

Going viral is great—until your database locks up, your free tier hits a wall, or a surprise cloud bill wipes out your launch. Here are **20 essential scaling, cost, and reliability steps** to put in place before traffic spikes.

---

## Cost & Quota Protection

### 1. Set a Spending Limit on Your Hosting & Cloud Accounts
- **What to do:** Enable hard spending caps or auto-pause/budget alerts on Vercel, Netlify, AWS, GCP, Supabase, and AI providers.
- **Why:** A viral spike or bot attack can rack up thousands of dollars in serverless compute or bandwidth overnight if billing is uncapped.

### 2. Block Floods of Fake Traffic
- **What to do:** Put a WAF/CDN (like Cloudflare) in front of your app with bot protection, DDoS mitigation, and rate limiting on expensive routes.
- **Why:** Viral launches attract scrapers and botnets that can overwhelm your origin server before real users even load the page.

### 3. Know Where Every Free Plan Stops
- **What to do:** List every service you use (database, auth, storage, hosting, email, analytics, AI) and document its exact free-tier ceiling (e.g., max MAUs, DB size, bandwidth, edge requests, daily emails).
- **Why:** Hitting a silent free-tier cap (like 500MB DB or 100 emails/day) will break sign-ups right in the middle of launch day.

---

## Database & Backend Performance

### 4. Pool Your Database Connections
- **What to do:** Use a connection pooler (e.g., PgBouncer, Supabase Supavisor, Neon pooled URL, or Prisma Accelerate), especially in serverless environments.
- **Why:** Serverless functions spin up hundreds of instances under load; without pooling, they exhaust Postgres's `max_connections` and crash the database.

### 5. Put Your Server Next to Your Database
- **What to do:** Deploy your backend/serverless functions in the **exact same cloud region** as your database (e.g., both in `us-east-1` or `eu-central-1`).
- **Why:** Cross-region round trips add 50–150ms *per query*. If a page runs 10 queries, co-locating can cut load time by over a second.

### 6. Add an Index to Every Column You Search
- **What to do:** Add database indexes to columns frequently used in `WHERE`, `ORDER BY`, `JOIN`, and search/filter queries (e.g., `user_id`, `slug`, `email`, `created_at`).
- **Why:** Unindexed queries do full table scans—fast with 100 rows, catastrophic at 100,000 rows.

### 7. Load Lists One Page at a Time (Pagination)
- **What to do:** Paginate every feed, table, and API list endpoint (using cursor or offset pagination with a max page size like `20–50`).
- **Why:** Fetching an entire table in one request slows down the DB, bloats JSON payloads, and freezes the browser.

### 8. One Query per Page, Not One per Row (Fix `N+1` Queries)
- **What to do:** Never query the database inside a `for` / `.map()` loop. Use SQL `JOIN`s, `WHERE id IN (...)`, or ORM eager loading (`include` / `with`) to fetch related data in a single query.
- **Why:** Rendering 50 items with 1 extra query each turns 1 page load into 51 database round trips.

### 9. Cache Pages That Look the Same for Everyone
- **What to do:** Add CDN/Edge caching (`Cache-Control: s-maxage=...`), Static Site Generation (SSG), or Incremental Static Regeneration (ISR) on landing pages, blogs, docs, and public profiles.
- **Why:** Cached pages are served directly from the CDN in milliseconds without touching your database or backend compute.

---

## Media & Async Workloads

### 10. Shrink and Compress Every Image
- **What to do:** Convert images to **WebP** or **AVIF**, resize them to match display dimensions, and strip unnecessary metadata.
- **Why:** Uncompressed PNGs destroy mobile load times and burn through your hosting bandwidth limits.

### 11. Upload Files Straight to Storage
- **What to do:** Use **presigned upload URLs** so the user's browser uploads files directly to S3 / R2 / Supabase Storage, instead of streaming files through your Node/Next.js API server.
- **Why:** Proxying uploads through your app server hits serverless payload limits (often 4.5MB), ties up memory, and doubles bandwidth usage.

### 12. Move Slow Work to a Background Queue
- **What to do:** Offload slow tasks (sending emails, generating PDFs, resizing media, running long AI workflows, syncing webhooks) to a job queue (e.g., Inngest, Trigger.dev, BullMQ, SQS).
- **Why:** Keeps HTTP responses fast, prevents serverless timeouts, and gives you automatic retries if a step fails.

---

## AI, Email & SMS Readiness

### 13. Raise Your AI Limits Before Launch
- **What to do:** Check your OpenAI/Anthropic/Gemini rate limits (Requests Per Minute and Tokens Per Minute) and fund/upgrade your usage tier *before* launch day.
- **Why:** Entry-level AI tiers have tight RPM/TPM caps; a sudden wave of users will trigger `429 Rate Limit` errors for everyone.

### 14. Send Sign-Up Emails Through Your Own Provider
- **What to do:** Configure a dedicated transactional email provider (e.g., Resend, Postmark, AWS SES) with verified DNS records (SPF, DKIM, DMARC) instead of relying on your auth platform's default shared SMTP.
- **Why:** Default auth emails (like Supabase's built-in mailer) are heavily rate-limited (often just a few emails per hour) and land in spam.

### 15. Check Your Email Plan's Daily Limit
- **What to do:** Verify your email provider's daily and hourly sending limits and upgrade before launch if needed.
- **Why:** If 500 people sign up in an hour and your plan caps at 100 emails/day, 400 users will never receive their verification or magic-link email.

### 16. Block Texts to Countries You Don't Serve
- **What to do:** In Twilio (or your SMS/OTP provider), disable SMS delivery to countries you don't actively support.
- **Why:** **SMS pumping / toll fraud** bots target open phone-verification forms to send thousands of texts to high-cost international numbers, draining your balance in minutes.

---

## Testing, Monitoring & Recovery

### 17. Know How Many People Can Be Live at Once
- **What to do:** Calculate your real concurrency bottleneck (DB connections, WebSocket limits, serverless concurrency, third-party API RPM) so you know your safe simultaneous-user ceiling.
- **Why:** Knowing whether your app breaks at 100 or 10,000 concurrent users lets you fix bottlenecks before launch.

### 18. Load Test at 10 Times Your Peak
- **What to do:** Run synthetic load tests (using `k6`, Artillery, or Locust) against staging at **10×** your expected peak traffic—especially on sign-up, homepage, search, and checkout flows.
- **Why:** Load testing reveals connection leaks, slow queries, and rate-limit misconfigurations safely before real users hit them.

### 19. Get an Alert on Your Phone When It's Down
- **What to do:** Set up external uptime monitoring (Better Stack, UptimeRobot, Checkly) and error/latency alerts (Sentry) wired to SMS, Slack, or push notifications on your phone.
- **Why:** You should know your site is down within 60 seconds—not hours later from an angry post on social media.

### 20. Set Up a One-Click Rollback
- **What to do:** Ensure your hosting platform supports instant one-click deployment rollbacks (Vercel, Railway, Fly.io, etc.), and write **backward-compatible database migrations** (never drop a column that the previous version still reads).
- **Why:** When a bad deploy slips through during a traffic spike, you need to revert in seconds without breaking the database.

---

## Reusable Pre-Viral Audit Prompt (Copy-Paste)
> *"Audit my app against these 20 pre-viral scaling and reliability checks: (1) hosting spend limits, (2) bot/fake traffic blocking, (3) free-tier limit audit, (4) DB connection pooling, (5) server & DB in the same region, (6) DB indexes on searched/filtered columns, (7) pagination on all lists, (8) eliminating N+1 queries, (9) caching public pages, (10) image compression/modern formats, (11) direct-to-storage presigned uploads, (12) background queues for slow work, (13) AI rate-limit tiers, (14) dedicated transactional email provider, (15) email daily limits, (16) SMS country geo-blocking, (17) concurrent user capacity, (18) 10x load testing plan, (19) phone uptime/error alerts, and (20) one-click rollback readiness. Report what's missing and fix what can be fixed in code."*
