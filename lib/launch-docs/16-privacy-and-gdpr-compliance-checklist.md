# 16-Point Privacy & Data Compliance Checklist (GDPR, CCPA & Beyond)

If your app collects emails, analytics, payments, or user profiles, privacy regulations like **GDPR**, **CCPA/CPRA**, and **ePrivacy** apply from day one. Follow these **16 rules** to collect and process user data legally without dark patterns or compliance gaps.

---

## Consent & Tracking Controls

### 1. Block Every Tracker Until They Say Yes
- **What to do:** Do **not** fire non-essential analytics, ad pixels (Meta, Google Ads, TikTok), or session-replay scripts on page load. Keep them completely blocked until the user actively clicks "Accept."
- **Why:** Loading tracking cookies before consent is one of the most common and heavily fined GDPR/ePrivacy violations.

### 2. Make Rejecting as Easy as Accepting
- **What to do:** Put a clear **"Reject All"** button right next to **"Accept All"** on the first layer of your cookie banner, with equal visual weight (no hiding "Reject" three clicks deep in settings).
- **Why:** Regulators explicitly ban "dark patterns" that make declining harder than accepting.

### 3. Never Pre-Tick a Box
- **What to do:** Leave all optional consent checkboxes (cookies, newsletters, promotional updates) **unchecked** by default.
- **Why:** Pre-ticked boxes do not count as valid, freely given, unambiguous consent under GDPR.

### 4. Keep Marketing Consent Separate
- **What to do:** Use a separate, optional opt-in checkbox for marketing emails—never bundle marketing consent into *"By signing up, you agree to our Terms & Privacy Policy."*
- **Why:** Consent must be granular and unbundled; users must be able to use your app without being forced onto a marketing list.

### 5. Record Who Agreed and When
- **What to do:** Store a tamper-evident **consent log** in your database recording: `user_id` (or anonymous consent ID), exact **timestamp**, **policy/banner version**, and **which categories** were accepted or rejected.
- **Why:** If a regulator or user asks for proof of consent, you must be able to prove *who* agreed, *when*, and *to what*.

---

## Data Collection & User Rights

### 6. Write a Clear, Accurate Privacy Policy
- **What to do:** Publish a plain-English Privacy Policy linked in your footer and sign-up flow detailing: what data you collect, why you collect it, legal basis, third-party processors, retention periods, user rights, and your contact email.
- **Why:** Transparency is legally mandatory, and app stores/payment processors require it before approval.

### 7. Collect Only What You Need (Data Minimization)
- **What to do:** Audit every form field and database column—if you don't actively need a user's phone number, birth date, gender, or full address, don't ask for it.
- **Why:** Minimizing collected data reduces legal scope, lowers breach impact, and improves sign-up conversion.

### 8. Get a Parent's Okay Before Collecting Kids' Data
- **What to do:** Add an age gate or minimum-age verification on sign-up. If your app serves users under 13 (U.S. COPPA) or 13–16 (EU GDPR), obtain **verifiable parental consent** before collecting any personal data.
- **Why:** Children's data carries the strictest enforcement and highest statutory fines.

### 9. Let Users Download Their Data (Data Portability)
- **What to do:** Provide a self-serve **"Export My Data"** button (or fast support workflow) that outputs the user's personal data in a clean, machine-readable format like **JSON** or **CSV**.
- **Why:** Users have a legal right to receive a copy of their data and move it elsewhere.

### 10. Delete It All When They Ask (Right to Erasure)
- **What to do:** Build a working **"Delete Account"** flow that removes the user's record and cascades deletions across related tables, file storage buckets, vector stores, and third-party services (or anonymizes records required for tax/accounting).
- **Why:** Leaving orphaned user data in backups, logs, or third-party tools violates the "Right to Be Forgotten."

### 11. Auto-Delete Old Data (Retention Schedules)
- **What to do:** Set automated cron/lifecycle jobs to purge expired sessions, old logs, inactive accounts, and temporary uploads after a defined retention window (e.g., 30–90 days for logs).
- **Why:** You cannot legally keep personal data "just in case" forever once its purpose has ended.

---

## Vendors, Transfers & Security

### 12. List Your Subprocessors
- **What to do:** Maintain an up-to-date list of every third-party service that touches user data (e.g., Vercel, AWS, Supabase, Stripe, Resend, PostHog, OpenAI) and share it in or alongside your Privacy Policy.
- **Why:** Users and enterprise customers have the right to know which external companies process their data.

### 13. Sign Data Processing Agreements (DPAs) with Every Vendor
- **What to do:** Review and execute the **DPA** (Data Processing Addendum/Agreement) offered by every cloud, database, email, analytics, and AI vendor you use (most SaaS vendors have a self-serve DPA link in their legal/billing settings).
- **Why:** Legally, you are responsible for ensuring your vendors process data under binding privacy terms.

### 14. Use Approved Terms When Data Leaves the EU
- **What to do:** When transferring EU/UK user data to servers in the U.S. or other countries, ensure your DPAs include **Standard Contractual Clauses (SCCs)** or that the vendor is certified under the **EU–U.S. Data Privacy Framework (DPF)**.
- **Why:** Cross-border data transfers without an approved legal mechanism are invalid under GDPR.

### 15. Encrypt Data in Transit and at Rest
- **What to do:** Enforce **HTTPS/TLS** for all connections and verify **encryption at rest** (e.g., AES-256) on your database, storage buckets, and backups. Encrypt extra-sensitive fields at the application layer where needed.
- **Why:** Strong encryption protects user data if traffic is intercepted or physical storage is compromised, and can reduce breach notification obligations.

### 16. Report Breaches Within 72 Hours
- **What to do:** Prepare a simple **Incident Response Runbook** before launch: how to contain a breach, assess which users/data were affected, notify the relevant data protection authority **within 72 hours**, and notify affected users promptly when required.
- **Why:** Trying to figure out breach laws and contact channels *during* an active incident leads to missed deadlines and compounded fines.

---

## Reusable Privacy Audit Prompt (Copy-Paste)
> *"Audit my app against these 16 privacy and compliance requirements: (1) block all non-essential trackers until consent, (2) equal-prominence Reject All vs. Accept All banner, (3) zero pre-ticked consent boxes, (4) accurate Privacy Policy, (5) data minimization across forms/DB, (6) separate marketing opt-in, (7) timestamped consent audit logs, (8) age-gate / parental consent for minors, (9) JSON/CSV user data export, (10) cascading account/data deletion, (11) automated retention/purge jobs, (12) subprocessor list, (13) vendor DPAs, (14) EU cross-border transfer safeguards (SCCs/DPF), (15) encryption in transit and at rest, and (16) 72-hour breach response readiness. Report every gap in my codebase and fix what can be implemented in code."*
