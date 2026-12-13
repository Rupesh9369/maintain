# 9 Costly Legal, Security & AI Mistakes (And How to Prevent Them)

Even a small app or side project can trigger massive statutory fines, breach liabilities, or runaway cloud bills if basic legal, security, and AI guardrails are missing. Here are **9 high-cost mistakes** and how to eliminate them during your pre-launch audit.

---

## 1. Up to $2,500 per Download/Violation for Missing a Privacy Policy
- **The Risk:** Under laws like **CalOPPA** (California Online Privacy Protection Act) and app-store rules, collecting any personal data (even an email, IP address, or analytics cookie) without a conspicuous, accurate Privacy Policy can carry penalties of up to **$2,500 per violation** (and get your app rejected/removed from Apple App Store or Google Play).
- **How to Fix:** Publish a clear, accurate Privacy Policy explaining what data you collect, why, who you share it with (e.g., Stripe, OpenAI, analytics), and how users can request deletion—linked in your footer and sign-up flow.

## 2. $15,400+ for Leaving Your API Key in the Frontend
- **The Risk:** Shipping an OpenAI, Anthropic, Google Cloud, or SMS API key in browser JavaScript or mobile app code lets anyone extract it from DevTools and run their own workloads on your account—easily running up five-figure bills overnight.
- **How to Fix:** Keep all secret keys strictly on the backend server, proxy third-party calls through authenticated server endpoints, and enforce per-user quotas plus hard provider spending limits.

## 3. $500+ for Every Text You Send Without Consent (TCPA)
- **The Risk:** Under the U.S. **TCPA** (Telephone Consumer Protection Act), sending marketing or automated SMS messages without prior express consent carries statutory damages of **$500 per text** (up to **$1,500** for willful violations).
- **How to Fix:** Never send promotional texts without explicit, documented opt-in consent, clearly state message frequency, and honor `STOP` opt-out replies immediately.

## 4. Up to $799 per User for Skipping Row-Level Security (RLS)
- **The Risk:** If missing RLS lets someone query other users' unencrypted personal data, laws like **CCPA** allow statutory damages of **$100 to $750+ (up to ~$799 inflation-adjusted) per affected consumer per incident**—even before proving actual financial loss.
- **How to Fix:** Enable **Row-Level Security (RLS)** on every database table, verify ownership on all server endpoints, and test cross-user access with a second test account before launch.

## 5. $150,000+ for Collecting Data from Kids Under 13 (COPPA)
- **The Risk:** Collecting personal information from children under 13 without **verifiable parental consent** violates **COPPA**, triggering massive FTC enforcement fines (tens of thousands per violation, easily reaching **$150,000+**).
- **How to Fix:** Add an age gate / minimum-age check on sign-up, block underage registrations unless you have a compliant parental-consent flow, and state age eligibility clearly in your Terms.

## 6. Millions Lost to Fake Texts When Login Codes Lack Rate Limits (SMS Pumping)
- **The Risk:** Attackers abuse unthrottled SMS OTP / login-code forms to trigger automated texts to premium international numbers they control (**SMS toll fraud / pumping**), costing businesses tens of thousands—or collectively **$60M+ industry-wide**—in fake SMS charges.
- **How to Fix:** Rate-limit OTP/login-code requests per IP, phone number, and device; add CAPTCHA before sending SMS; and **geo-block SMS delivery** to countries you don't serve.

## 7. $104,500+ for a "Free" Static Site with No Spending Limits
- **The Risk:** Hosting platforms on pay-as-you-go or auto-scaling plans can charge huge bandwidth or serverless overage fees if your site goes viral or gets hit by a DDoS/bot flood (famously seen in six-figure Netlify/Vercel bandwidth horror stories).
- **How to Fix:** Set hard **spending caps / spend management** alerts, put Cloudflare (or another caching CDN/WAF) in front of your site, and avoid serving large unoptimized videos/images directly from metered serverless bandwidth.

## 8. $5,000 per Person in Illinois for Scanning Faces Without Consent (BIPA)
- **The Risk:** Under the Illinois **Biometric Information Privacy Act (BIPA)**, capturing or storing face geometry, voiceprints, or fingerprints without prior written informed consent and a public retention/destruction schedule carries **$1,000 (negligent) to $5,000 (reckless/intentional) per violation**.
- **How to Fix:** Avoid collecting biometric identifiers unless strictly necessary; if you use facial recognition, face-scan verification, or voiceprinting, implement explicit written consent flows and compliant retention policies (or use a compliant third-party KYC vendor).

## 9. $812+ Because Your Chatbot Made Up a Refund Policy
- **The Risk:** In a landmark legal ruling (the Air Canada chatbot case), a company was held legally responsible for **honoring a discount/refund policy that its AI support chatbot hallucinated**, proving you cannot disclaim responsibility by blaming "the AI."
- **How to Fix:** Ground customer-facing chatbots strictly in verified policy documents (RAG with strict citations), forbid the bot from inventing pricing/refund exceptions, add a clear human escalation path, and review transcripts regularly.

---

## Quick Pre-Launch Audit Prompt (Copy-Paste)
> *"Run a security and compliance assessment on my app against these 9 risks: (1) missing/inaccurate Privacy Policy, (2) API keys exposed in frontend code, (3) SMS sent without explicit opt-in consent, (4) missing Row-Level Security (RLS) or cross-user data leaks, (5) missing age-gate/COPPA checks on sign-up, (6) unthrottled SMS login/OTP endpoints vulnerable to toll fraud, (7) missing hosting/CDN spending caps, (8) unconsented biometric/face/voice scanning, and (9) AI chatbots hallucinating refund/pricing policies. Report every gap and how to fix it."*
