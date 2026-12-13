# 5 Security Habits Every AI App Builder Needs

Even with the cleanest code, one careless habit around accounts, diffs, screenshots, or dependencies can cost you your entire app. Build these **5 habits** into every project you ship.

---

## 1. Turn On Two-Factor Authentication (2FA) on Everything
- **Where:** GitHub, Supabase, Stripe, your domain registrar (Cloudflare, Namecheap, etc.), hosting provider (Vercel/AWS), and your primary email.
- **Why:** If an attacker breaks into your domain registrar, GitHub, or Stripe account, **the app is theirs**—no amount of clean application code can save you.
- **Best Practice:** Use an authenticator app (TOTP) or hardware key (passkey/YubiKey) rather than SMS 2FA wherever possible, and store backup recovery codes safely offline.

---

## 2. Read What the AI Changed Before You Hit "Accept"
- **Where:** Every code diff—especially anything touching **login/auth**, **payments/webhooks**, **API routes**, **database schemas/RLS**, or **file uploads**.
- **Why:** Blindly clicking *Accept All* on AI edits is how subtle backdoors, removed auth checks, or client-side price trust slip into production. One bad line in auth or payments can ruin your launch.
- **Best Practice:** Review the diff line by line for security-critical files, and ask the AI to explain *why* each security or permission change is safe.

---

## 3. Get Hacked on Purpose Before Launch (Automated AI Pentesting)
- **What to do:** Before every major launch, run your staging app through an automated security/penetration-testing workflow where AI agents probe your app like real attackers and give you concrete reproduction steps and fix prompts.
- **Tool Mentioned:** **Stix** (an open-source tool on GitHub that uses AI agents to test apps for vulnerabilities and generate remediation prompts). You can also pair this with tools like OWASP ZAP, Burp Suite, or structured red-team code reviews.
- **Why:** Finding a vulnerability yourself in staging is free; having a stranger find it on launch day is expensive.

---

## 4. Blur Your Keys Before Posting Your Screen
- **Where:** Tweets, YouTube tutorials, Loom recordings, Discord help screenshots, and blog posts.
- **Why:** If `.env`, a terminal log, or an API dashboard key appears on screen—even for a few frames—automated scrapers and viewers can extract it and drain your credits or access your database.
- **Best Practice:** Always blur/mask `.env` files and dashboards, use a separate demo workspace when recording, and **revoke/rotate** any key immediately if it ever slips into a screenshot.

---

## 5. Update Your Packages Regularly
- **What to do:** Keep your dependencies up to date and run `npm audit` (or `pnpm audit`, `pip-audit`, Dependabot) before every launch.
- **Why:** Old packages have **publicly documented vulnerabilities (CVEs)** that attackers scan for automatically across the entire internet.
- **Best Practice:** Patch high/critical vulnerabilities promptly, remove unused packages, and avoid installing unvetted libraries blindly.
