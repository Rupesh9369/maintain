# 20-Point Production Reliability & Engineering Checklist

A concise, practical checklist for hardening any web or SaaS application before production release—covering traffic limits, UX resilience, data integrity, performance, observability, and disaster recovery.

---

## Traffic, Quotas & Cost Controls

### 1. Add Rate Limiting
- **What to do:** Limit requests per IP, user, or session on all public and authenticated endpoints—especially login, sign-up, password reset, search, and AI routes.
- **Why:** Protects against brute-force attacks, scraping, and accidental client loops.

### 2. Set API Limits
- **What to do:** Enforce per-user/per-plan quotas (requests per minute/day, token limits, max items created) and configure hard RPM/TPM limits on third-party APIs.
- **Why:** Prevents a single power user or script from starving resources for everyone else.

### 3. Set Spending Caps
- **What to do:** Configure hard billing caps and budget alerts across your hosting, database, storage, and AI providers.
- **Why:** Guarantees a traffic spike or bug cannot generate an unexpected four- or five-figure bill.

---

## Error Resilience & UX States

### 4. Add Error Handling
- **What to do:** Wrap async operations in `try/catch`, add React Error Boundaries, and return consistent, structured error responses (`4xx`/`5xx`) without leaking stack traces.
- **Why:** Prevents unhandled exceptions from crashing the UI into a blank screen or leaving requests hanging.

### 5. Add Loading States
- **What to do:** Show skeleton loaders, spinners, or disabled button states during every async fetch or mutation.
- **Why:** Gives users immediate feedback and stops them from clicking repeatedly while waiting.

### 6. Add Empty States
- **What to do:** Design clear empty states for lists, tables, search results, and dashboards when zero items exist (e.g., *"No projects yet — create your first one"*).
- **Why:** Eliminates confusion and guides new users toward their first action instead of showing a broken-looking blank area.

### 7. Handle Failed Requests
- **What to do:** Gracefully handle non-2xx responses and offline/network errors with clear user-facing messages and a **Retry** button.
- **Why:** Real users hit flaky Wi-Fi and temporary glitches; apps should recover cleanly instead of failing silently.

### 8. Handle API Timeouts
- **What to do:** Set explicit timeouts on both server-side outbound HTTP calls and client-side `fetch` (`AbortController`), plus graceful timeout UI messages.
- **Why:** Prevents hung third-party services from exhausting server threads or trapping users in infinite loading spinners.

---

## Data & Payment Integrity

### 9. Prevent Duplicate Submissions
- **What to do:** Disable submit buttons while requests are in flight, debounce rapid triggers, and use idempotency keys or unique constraints on `POST` endpoints.
- **Why:** Stops double-clicks or network retries from creating duplicate records, posts, or emails.

### 10. Prevent Duplicate Payments
- **What to do:** Pass unique **Idempotency Keys** to payment APIs (e.g., Stripe `idempotencyKey`), lock checkout buttons on submit, and verify order state before charging or fulfilling.
- **Why:** Ensures a user is never charged twice for the same order—even if they refresh or tap Pay twice on a slow connection.

---

## Database & Performance Optimization

### 11. Optimize Database Queries
- **What to do:** Select only needed columns (avoid `SELECT *`), eliminate `N+1` query loops using `JOIN`s or batching, and inspect slow queries with `EXPLAIN ANALYZE`.
- **Why:** Keeps response times fast and reduces database CPU/memory load under traffic.

### 12. Add Database Indexes
- **What to do:** Create indexes on all foreign keys and columns used in `WHERE`, `ORDER BY`, `GROUP BY`, and search filters.
- **Why:** Turns slow full-table scans into millisecond lookups as your data grows.

### 13. Paginate Large Results
- **What to do:** Enforce cursor-based or offset pagination with a strict maximum `limit` on every list query and API endpoint.
- **Why:** Prevents massive payloads from timing out APIs or crashing browser tabs.

### 14. Compress Files
- **What to do:** Enable Gzip/Brotli compression for HTTP text responses (HTML, CSS, JS, JSON) and compress/convert uploaded media to modern formats (WebP/AVIF).
- **Why:** Cuts bandwidth usage and speeds up page loads across mobile and slow connections.

### 15. Limit Upload Sizes
- **What to do:** Enforce strict file size limits and allowed file types/MIME checks on both the client and server/storage layer.
- **Why:** Protects server memory, prevents storage abuse, and blocks malicious oversized uploads.

### 16. Cache Repeated Requests
- **What to do:** Cache frequently read, rarely changing data using HTTP `Cache-Control` headers, CDN caching, or Redis/in-memory caching.
- **Why:** Reduces redundant database and API calls, lowering latency and infrastructure cost.

---

## Observability, Testing & Recovery

### 17. Add Uptime Monitoring
- **What to do:** Monitor your homepage, API health-check endpoint (`/api/health`), and key user flows from external regions with instant SMS/Slack/email alerts.
- **Why:** Alerts you within seconds if your site goes down or SSL expires.

### 18. Add Error Logging
- **What to do:** Integrate centralized error tracking (e.g., Sentry, Logtail, Axiom) with structured server logs—scrubbing out all passwords, tokens, and PII.
- **Why:** Lets you diagnose and fix production bugs quickly with full context instead of guessing.

### 19. Test Simultaneous Users
- **What to do:** Run concurrency and load tests (e.g., `k6`, Artillery) simulating many users signing in, querying, and submitting at the exact same time.
- **Why:** Surfaces race conditions, DB connection-pool exhaustion, and lock contention before real users hit them.

### 20. Test Backup Recovery
- **What to do:** Enable automated daily database backups (and point-in-time recovery if supported), and **actually practice restoring** a backup into a staging database.
- **Why:** An untested backup isn't a backup—verifying the restore process ensures you can recover cleanly from accidental data loss or corruption.
