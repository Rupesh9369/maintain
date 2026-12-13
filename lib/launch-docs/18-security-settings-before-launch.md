# 18 Security Settings to Switch On Before Launch

A practical pre-launch security checklist covering authentication, storage, APIs, payments, repository hygiene, and team access control.

---

## 1. Require Email Confirmation for New Users
- Force new users to verify their email address before accessing protected features or creating data.
- **Why:** Prevents fake sign-ups, spam accounts, and impersonation using someone else's email address.

## 2. Enforce Strong Minimum Password Length & Rules
- Set a strong minimum password length (at least 8–12+ characters) and disallow trivial or default passwords.
- **Why:** Makes brute-force and credential-guessing attacks significantly harder.

## 3. Enable Leaked / Breached Password Protection
- Turn on leaked-password checks (such as Have I Been Pwned integration in your auth provider) to block passwords that have already appeared in known data breaches.
- **Why:** Users often reuse passwords across sites; blocking compromised passwords stops credential-stuffing attacks before they happen.

## 4. Add CAPTCHA on Sign-Up & Auth Endpoints
- Add a lightweight CAPTCHA (e.g., Cloudflare Turnstile, hCaptcha, or reCAPTCHA) to sign-up, login, and password-reset forms.
- **Why:** Stops automated bots from flooding your database with fake accounts or brute-forcing credentials.

## 5. Restrict Redirects to Safe, Same-Domain URLs Only
- Enforce an allowlist for all auth callbacks and redirect parameters so redirects only go to **your own domain** (or explicitly approved paths).
- **Why:** Prevents **Open Redirect** vulnerabilities where attackers trick users into clicking a trusted link on your domain that forwards them to a phishing site.

## 6. Configure Auto-Logout / Session Inactivity Timeouts
- Set reasonable session expiration times and automatic logout after a period of inactivity.
- **Why:** Limits the window of exposure if a user leaves a session open on a shared or unattended device, or if a session token is leaked.

## 7. Use Private Storage Buckets with Signed URLs
- Keep user uploads and sensitive files in **private** storage buckets rather than public buckets.
- Generate short-lived **signed URLs** on the server after verifying the user's permissions.
- **Why:** Prevents unauthorized users from guessing or sharing permanent public file URLs.

## 8. Cap the Size (and Type) of Every File Upload
- Enforce strict maximum file size limits and validate allowed MIME types/extensions on both client and server.
- **Why:** Protects your app from storage exhaustion, bandwidth spikes, and denial-of-service (DoS) attacks via oversized uploads.

## 9. Restrict Every API Key to Your Domain or App ID
- Lock down client-facing API keys (e.g., Maps, Analytics, Firebase, Supabase anon keys, AI/payment public keys) using HTTP referrer restrictions (your domain) or mobile App ID / bundle ID restrictions, and apply least-privilege scopes.
- **Why:** Even if a public key is inspected in browser DevTools, attackers cannot reuse it on their own sites or apps.

## 10. Enable Fraud Checks with Your Payment Partner
- Turn on built-in fraud protection tools (e.g., Stripe Radar, 3D Secure / SCA, CVC & postal code checks, and velocity limits) before accepting live payments.
- **Why:** Reduces chargebacks, stolen-card testing, and automated carding attacks at launch.

## 11. Enable Auth & Registration Event Logging
- Turn on logging for key security events: new user registrations, successful/failed logins, password resets, email changes, and permission updates.
- **Why:** Gives you an audit trail to investigate suspicious behavior, debug issues, and detect attacks early.

## 12. Turn On Secret Scanning in Your Repository
- Enable automated secret scanning and push protection (e.g., GitHub Secret Scanning) on all repositories.
- **Why:** Catches accidental commits of `.env` files, API keys, database URLs, or private tokens before they leak.

## 13. Protect Your `main` Branch
- Enable branch protection rules on `main`: require pull request reviews, require status/CI checks to pass, and block direct pushes and force pushes.
- **Why:** Prevents accidental or unauthorized changes from going straight to production.

## 14. Enable Alerts for Outdated & Vulnerable Packages
- Turn on automated dependency alerts (e.g., GitHub Dependabot, `npm audit`, or Snyk) for known CVEs and outdated packages.
- **Why:** Third-party dependencies are a common attack vector; early alerts let you patch critical vulnerabilities quickly.

## 15. Give Every Teammate Their Own Login (No Shared Accounts)
- Ensure every team member has an individual account with Multi-Factor Authentication (MFA) and only the permissions they actually need (least privilege). Never share root or admin credentials.
- **Why:** Shared logins destroy accountability and make it impossible to revoke one person's access cleanly.

## 16. Revoke Access Immediately When Someone Leaves
- Maintain an offboarding checklist to immediately revoke dashboard, Git, cloud, database, and API access whenever a teammate or contractor leaves.
- **Why:** Lingering access from former team members is one of the easiest ways internal breaches happen.

## 17. Set Alerts for Sign-Up Spikes & Unusual Activity
- Configure monitoring alerts for sudden spikes in new sign-ups, failed logins, API errors, or unusual traffic patterns.
- **Why:** Helps you spot bot attacks, abuse, or runaway loops within minutes instead of days later.

## 18. Maintain a Master Inventory of Every Key and Where It Lives
- Keep a single, up-to-date list documenting every API key, secret, and credential: what it is for, which environment/service it lives in (Vercel, `.env`, GitHub Actions, Supabase, etc.), who owns it, and when it was last rotated.
- **Why:** When a key needs to be rotated or an incident happens, you won't miss hidden keys scattered across different platforms.
