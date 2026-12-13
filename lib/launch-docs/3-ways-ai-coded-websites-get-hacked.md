# 3 Ways AI-Coded Websites Get Hacked (And the Prompts to Prevent Them)

Most AI-coded websites don't get hacked through complex zero-day exploits—they get compromised through **three simple mistakes** that take seconds to find. Here is what attackers look for first, how to fix each one, and the exact prompt to give your AI coding assistant.

---

## 1. Exposed API Keys in Frontend Code
- **How the Hack Works:** An attacker right-clicks, opens **Inspect / DevTools**, and checks your JavaScript bundle or Network requests. Many AI-coded apps accidentally place secret keys (OpenAI, Anthropic, Stripe secret keys, etc.) in client-side code or prefix them with `NEXT_PUBLIC_` / `VITE_`. Anyone can copy the key and run requests on **your** bill.
- **How to Prevent It:** Keep all secret keys strictly on the backend server. Have your frontend call your own `/api/*` endpoint, and let your server attach the secret key.
- **Prompt to Use:**
  > *"Audit my entire codebase for any API keys, secret tokens, or credentials exposed in frontend/client code or prefixed with `NEXT_PUBLIC_` / `VITE_` / `REACT_APP_`. Move all third-party API calls (OpenAI, Stripe, email, etc.) to server-side API routes so secret keys never ship to the browser."*

---

## 2. An Open Database (Missing Row-Level Security)
- **How the Hack Works:** If your app uses Supabase (or another client-connected database) and **Row-Level Security (RLS)** is turned off, your database is an open fridge. Anyone who copies your public project URL and `anon` key from your page source can query every table and read every user's emails, orders, and private data.
- **How to Prevent It:** Enable **RLS** on every single table in your database and create explicit policies so authenticated users can only read and write rows where `user_id = auth.uid()`.
- **Prompt to Use:**
  > *"Check every database table and migration in my project to verify that Row-Level Security (RLS) is enabled on 100% of tables. Write strict `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies so users can only access rows they own (`auth.uid() = user_id`), and make sure no table has a permissive `true` policy on private data."*

---

## 3. Changing One Number in the URL (IDOR)
- **How the Hack Works:** A signed-in user visits `/order/101`, changes the URL to `/order/102`, and suddenly sees another customer's order, address, or invoice. The app checked *whether the user was logged in*, **not** whether that specific record actually belonged to them.
- **How to Prevent It:** On every server route, server action, and database query that fetches or modifies a record by ID, verify ownership (`WHERE id = :id AND user_id = :currentUserId`) and return `403` or `404` if it doesn't match.
- **Prompt to Use:**
  > *"Audit every API route, server action, and dynamic page (like `/order/[id]`, `/invoice/[id]`, `/profile/[id]`) for Insecure Direct Object Reference (IDOR). Ensure every query checks both the requested record ID and the authenticated user's ownership (`user_id === session.user.id`), returning `403` or `404` for unauthorized access."*
