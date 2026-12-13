# AI App Security & Performance Playbook (4 Core Pillars)

Basic security checks alone aren't enough—modern attackers use automated bots and advanced techniques. Based on hard-earned production lessons across fintech, government, gaming, and Web3, these **4 core pillars** will keep your AI-built app both **secure** and **fast**.

---

## 1. Whatever Your AI Can Read, It Can Also Leak (API Keys & `.env` Hygiene)
To you, it's an API key. To an attacker, it's **your bank account**.

- **How Keys Leak:**
  - Pasting live API keys directly into AI chat prompts.
  - AI coding assistants placing keys in frontend/browser code (`NEXT_PUBLIC_`, `VITE_`, or client `fetch` headers).
  - Committing `.env` files to GitHub (automated bots scan public GitHub commits **24/7** and steal keys within seconds).
- **What You Must Do:**
  - Never paste real production keys into chat; use placeholder names (`YOUR_API_KEY`) and store real values only in your hosting provider's secret manager.
  - Keep all secret keys strictly on the backend server.
  - Set **hard spending limits and budget alerts** on every API key (OpenAI, Anthropic, AWS, Vercel, Twilio, etc.).
  - If a key is ever exposed—even for 10 seconds—**revoke and rotate it immediately** (deleting it in a new commit is not enough).

**Structured Prompt:**
> *"Audit my entire project for any exposed API keys, tokens, or secrets in frontend code, client bundles, `.env` files, or Git-tracked files. Move all third-party API calls to server-side endpoints, verify `.gitignore` excludes all `.env*` files, and list any keys that should be rotated."*

---

## 2. Structured Hacker Code Review (Find, Prove, Then Patch)
Don't just tell your AI *"hack my app"*—it will give generic advice. Force it into a **structured red-team workflow** where it must *prove* every vulnerability before fixing it.

- **3-Step Workflow:**
  1. **Find:** Act as an attacker reviewing auth, authorization (IDOR/RLS), payments, input validation, file uploads, and rate limits.
  2. **Prove:** For each issue, provide the exact file path, line number, and a concrete exploit scenario showing *how* it can be abused.
  3. **Patch:** Apply the minimal, clean fix and verify it doesn't break existing functionality.

**Structured Prompt:**
> *"Review my codebase as an offensive security engineer. Check authentication, authorization (IDOR/RLS), payment/webhook verification, input validation, file uploads, SSRF/XSS, and rate limiting. For every vulnerability you find: (1) cite the exact file and line, (2) show a concrete proof/exploit scenario of how an attacker abuses it, and (3) write and apply the fix."*

---

## 3. Beware Hidden Instructions in Random Repos, Packages & Plugins (Supply Chain & Prompt Injection)
When building with AI, it's tempting to grab random GitHub repos, npm/Python packages, or plugins off the internet and feed them straight to your agent.

- **The Risk:** Third-party repos, READMEs, code comments, or plugins can contain **hidden instructions (indirect prompt injection)** or malicious install scripts. You won't notice them, but they can manipulate your AI into:
  - Creating a hidden backdoor or admin access
  - Reading your `.env` / secrets and exfiltrating them to an external URL
  - Installing compromised dependencies
- **What You Must Do:**
  - Only install well-vetted, actively maintained packages and trusted plugins.
  - Inspect `package.json` (`postinstall` scripts), external network calls, and unfamiliar code before running or feeding it to your AI.

**Structured Prompt:**
> *"Audit all third-party packages, plugins, `postinstall` scripts, and recently imported external code in this repository for suspicious network calls, obfuscated code, unexpected environment-variable reads, or hidden prompt-injection instructions. Report anything unusual before we run or deploy it."*

---

## 4. Bonus: Stop Secret Battery Drain & V1/V2 Code Bloat
Two hidden AI habits quietly make your app slow, expensive, and fragile:

### A. Infinite Polling vs. Real-Time Events
- **The Problem:** AI agents frequently build live updates using `setInterval` polling every few seconds forever. It feels smooth when you're the only tester—but with **1,000+ real users**, continuous polling drains phone batteries, drops frame rates, makes the UI laggy, and explodes your backend/API bill.
- **The Fix:** Replace continuous polling with **event-driven real-time subscriptions** (WebSockets, Server-Sent Events, Supabase Realtime, or Convex) so updates are pushed only when data changes.

### B. Leaving Broken V1 Code Under V2
- **The Problem:** When you ask your AI to change a feature, it often avoids deleting the old broken V1 code and instead builds V2 right on top of it. Future prompts then get confused between V1 and V2, causing the AI to go in circles and break working features.
- **The Fix:** Explicitly instruct your AI to **replace old implementations cleanly and delete dead V1 code**, never leaving unused fallbacks behind.

**Structured Prompt:**
> *"Audit the codebase for (1) any `setInterval` or continuous polling loops that should be replaced with event-driven subscriptions or on-demand fetching, and (2) any dead V1 code, duplicate functions, or unused fallback branches left behind from earlier edits. Refactor to event-driven updates and remove dead code cleanly."*
