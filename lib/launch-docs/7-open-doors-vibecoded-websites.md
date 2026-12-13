# 7 Open Doors in Vibe-Coded Websites

When an AI builds a website quickly, it focuses on making the UI work—not on locking the doors. These **7 common misconfigurations** are the first things anyone checks on a newly launched vibe-coded site.

---

## 1. An API Key Right There in the Browser Code
- **The Open Door:** Calling OpenAI, Stripe secret keys, or third-party APIs directly from frontend JavaScript, or prefixing private keys with `NEXT_PUBLIC_` / `VITE_`.
- **How It's Exploited:** Anyone opens **DevTools → Network** or **Sources**, copies your key in 5 seconds, and uses it on your bill.
- **How to Lock It:** Move all third-party API calls to your backend server/API routes and keep secret keys strictly in server-side environment variables.
- **Quick Test:** Search your built frontend bundle and DevTools Network tab for any secret key prefixes (`sk-`, `pk_live_` vs `sk_live_`, service-role keys).

## 2. Your `.env` File Sitting on the Live Site
- **The Open Door:** Deploying your project folder directly (e.g., via FTP, misconfigured static hosting, or Docker/Nginx) so `https://yourdomain.com/.env` is publicly downloadable.
- **How It's Exploited:** Bots automatically scan `/.env` and `/.git/config` on every new domain, instantly harvesting database passwords, JWT secrets, and API keys.
- **How to Lock It:** Never place `.env` inside `public/` or web-served directories, add `.env*` to `.gitignore`, block dotfiles at the web-server/CDN level, and manage production secrets through your hosting provider's dashboard.
- **Quick Test:** Visit `https://yourdomain.com/.env` in an incognito browser—it must return `404` or `403`, never file contents.

## 3. A Login That's Only Checked in the Browser
- **The Open Door:** Checking `if (!user) router.push('/login')` in React/JavaScript, while the underlying `/api/*` endpoints don't verify a session token or cookie on the server.
- **How It's Exploited:** Attackers ignore your UI and send direct `curl` or Postman requests to your API endpoints—getting full access without ever logging in.
- **How to Lock It:** Verify the user's session/JWT **on the server** at the start of every protected API route and server action.
- **Quick Test:** Copy an API request from DevTools, strip the `Cookie` / `Authorization` header, and replay it with `curl`—it must return `401 Unauthorized`.

## 4. Changing the Number in the Address Shows Someone Else's Invoice (IDOR)
- **The Open Door:** Fetching `/invoices/1042` or `/api/orders?id=1042` by ID without checking whether the signed-in user actually owns record `1042`.
- **How It's Exploited:** A logged-in user simply changes `1042` to `1043`, `1044`, etc., and downloads every customer's invoices, receipts, and personal details.
- **How to Lock It:** Always filter by both record ID **and** the authenticated user's ID (`WHERE id = :id AND user_id = :currentUserId`) or enforce database Row-Level Security.
- **Quick Test:** Log in as User A and request User B's invoice/order ID—the server must return `403 Forbidden` or `404 Not Found`.

## 5. No Row-Level Security (RLS) So the Whole Database Answers
- **The Open Door:** Using a client-connected database (like Supabase or Firebase) with RLS disabled or left on permissive "allow all" rules.
- **How It's Exploited:** Using the public project URL and anon key from your page source, anyone can run `select('*')` from the browser console and dump every table in your database.
- **How to Lock It:** Enable **Row-Level Security (RLS)** on every single table in production and write explicit policies (`auth.uid() = user_id`) for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
- **Quick Test:** Run a query from an unauthenticated client or a different user's token against every table—ensure only permitted rows are returned.

## 6. An Admin Page That's Hidden, Not Locked
- **The Open Door:** Hiding the "Admin" button in the navigation bar for normal users, while `/admin` and `/api/admin/*` have no server-side role check.
- **How It's Exploited:** Guessing `/admin`, `/dashboard/admin`, or inspecting your client-side router file reveals the URL, giving anyone full admin access.
- **How to Lock It:** Enforce `user.role === "admin"` (verified from a trusted server session/database, never a client cookie or `localStorage`) on every admin page and API endpoint.
- **Quick Test:** Sign in as a standard user and navigate directly to `/admin` and call `/api/admin/*`—both must reject you with `403 Forbidden`.

## 7. No HTTPS, So Passwords Travel in Plain Text
- **The Open Door:** Serving the site or API over plain `http://` without SSL/TLS or without redirecting `http://` to `https://`.
- **How It's Exploited:** Anyone on the same public Wi-Fi or network path can sniff login passwords, session cookies, and user data in plain text.
- **How to Lock It:** Enable SSL/TLS everywhere, force `http://` → `https://` redirects, enable **HSTS** (`Strict-Transport-Security`), and mark session cookies with `Secure`, `HttpOnly`, and `SameSite`.
- **Quick Test:** Open `http://yourdomain.com`—it must immediately redirect to `https://yourdomain.com` with a valid certificate.
