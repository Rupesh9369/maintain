# 6 Day-One Legal & Compliance Traps (Before Your First Sale)

Many founders assume legal compliance only matters once a product makes money. In reality, privacy, copyright, consumer protection, and anti-spam laws apply **from day one**—even with zero revenue or a simple landing page/waitlist.

---

## 1. Google Fonts (GDPR & IP Address Leaks)
- **The Risk:** Loading Google Fonts directly from Google's CDN (`fonts.googleapis.com`) automatically transmits your visitor's IP address to Google's servers without prior consent. Under European privacy law (GDPR), an IP address is personal data—a German court famously fined a website operator **€100** (plus legal fees) for this exact violation.
- **The Fix:**
  - **Self-host your font files** (`.woff2`) directly on your own server or CDN.
  - Use tools like Fontsource (`@fontsource/*`) or Next.js `next/font` (which downloads and self-hosts fonts at build time) so zero third-party requests are made at runtime.

---

## 2. Analytics & Session Replay (Wiretapping Laws)
- **The Risk:** Session-replay tools or aggressive analytics scripts that record keystrokes, form inputs, mouse movements, or screen contents can be treated under wiretapping laws (such as California's CIPA) as **illegal wiretapping**—carrying statutory penalties of up to **$5,000 per violation**.
- **The Fix:**
  - Disable keystroke and form-input recording by default.
  - Mask all sensitive fields (passwords, emails, payment fields, personal text inputs) in any session-replay tool.
  - Use privacy-friendly analytics (e.g., Plausible, Umami, Fathom, or cookieless server-side analytics) and obtain explicit consent before loading invasive tracking scripts where required.

---

## 3. Sign-Up Forms (Children's Privacy / COPPA)
- **The Risk:** If your app allows users to create accounts without asking for their age or confirming they meet the minimum age requirement, allowing children under 13 (or 16 in some jurisdictions) onto your platform can trigger **COPPA** (Children's Online Privacy Protection Act) violations—with penalties exceeding **$53,000 per violation**.
- **The Fix:**
  - Add an **age gate** or minimum-age confirmation (e.g., "I confirm I am at least 13/18 years old" or date-of-birth verification) on sign-up forms.
  - Block sign-ups from underage users unless you have a compliant parental-consent workflow.
  - State your minimum age requirement clearly in your Terms of Service and Privacy Policy.

---

## 4. User-Uploaded Profile Pictures & Content (DMCA Safe Harbor)
- **The Risk:** If users can upload profile pictures, avatars, or any media, someone will eventually upload copyrighted material they don't own. Without **DMCA Safe Harbor** protection, you can be held directly liable for statutory copyright damages of up to **$150,000 per infringed work**.
- **The Fix:**
  - Register a **Designated DMCA Agent** with the U.S. Copyright Office (costs roughly **$6** and takes a few minutes).
  - Publish a clear DMCA takedown contact/policy on your site and respond promptly to valid takedown notices.

---

## 5. Stripe & Subscription Checkouts (Auto-Renewal Laws)
- **The Risk:** Under Auto-Renewal Laws (ARLs), if you sell a recurring subscription without clearly and conspicuously stating the renewal terms **right next to the buy/subscribe button** (e.g., *"Renews every month at $X until canceled"*), regulators can treat the recurring charge as unauthorized—forcing full refunds and potential penalties.
- **The Fix:**
  - Place clear auto-renewal disclosure text immediately adjacent to the checkout/subscribe button: billing frequency, exact price, and how to cancel.
  - Send clear post-purchase confirmation emails and make cancellation easy and self-serve.

---

## 6. Launch & Waitlist Emails (CAN-SPAM)
- **The Risk:** Sending launch updates or marketing emails to a waitlist without a working **unsubscribe link** and a **valid physical postal address** violates anti-spam laws (like CAN-SPAM), which carry civil penalties of over **$53,000 per non-compliant email**.
- **The Fix:**
  - Include a clear, working **one-click unsubscribe link** in every marketing or waitlist email.
  - Include a **real physical mailing address** (such as a business address, P.O. Box, or registered virtual mailbox) in the email footer.
  - Only email people who explicitly opted in to hear from you.
