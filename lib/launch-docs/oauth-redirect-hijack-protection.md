# OAuth Redirect Hijacking: How Vibe-Coded Apps Get Taken Over

If your app lets users sign in with Google, GitHub, or another OAuth provider, a misconfigured **redirect URL** can hand full admin control of your application directly to an attacker—without them ever needing to guess your password.

---

## How the Attack Works
1. **The Setup:** During rapid or AI-assisted development ("vibe coding"), an OAuth login flow is wired up so Google checks the user's identity and redirects them back to your app's callback URL. Often, the allowed redirect URLs are left overly broad (e.g., wildcards, unvalidated `redirect_to` query parameters, or leftover dev URLs).
2. **The Trap:** An attacker crafts a login link that looks like your real Google Sign-In link, except the post-login redirect points to a URL they control (or exploits an open redirect on your domain).
3. **The Phish:** You (the founder) or a user click the link. Google asks for your login as usual—nothing looks suspicious because it *is* the real Google login page.
4. **The Hijack:** Once Google finishes verifying you, your app fails to strictly validate the destination address and forwards your login token/session directly to the attacker.

---

## What Happens After Takeover
Once logged in as the founder/admin, the attacker has full control of your app:
- **Payout Hijack:** They change the payout/bank account so all incoming customer revenue goes to them.
- **Data Exfiltration:** They export your customer database (names, emails, addresses, billing records).
- **Follow-On Phishing:** They email or message your customers *from your own account and domain*, claiming there is a billing issue and asking them to re-enter card details.
- **Delayed Discovery:** Because you may still appear logged in on your own device, you might not notice until customers report double charges or scam behavior—resulting in lawsuits, leaked data, lost trust, and your app being shut down.

---

## How to Prevent OAuth Redirect Hijacking

1. **Allow Only Exact, Pre-Approved Redirect URIs**
   - In your OAuth provider settings (Google Cloud Console, GitHub, Supabase, Auth0, etc.), list only exact, full callback URLs (e.g., `https://yourdomain.com/auth/callback`).
   - **Never** use wildcard subdomains or loose path wildcards in production.

2. **Never Trust Redirect URLs from the Request**
   - Do not blindly redirect to a `?next=` or `?redirect_to=` query parameter supplied by the client.
   - If you support post-login redirects, validate them against a strict allowlist of relative paths on your own domain (e.g., `/dashboard`, `/settings`) and reject any external URL or protocol-relative URL (`//evil.com`).

3. **Use `state` Parameters (and PKCE)**
   - Always generate a cryptographically random `state` parameter tied to the user's session and verify it on callback to ensure the login request was not forged or tampered with.
   - Enable **PKCE** (Proof Key for Code Exchange) for all OAuth flows.

4. **Actively Test Your Login Flow**
   - Try modifying the redirect parameter in your login URL to point to an external domain (e.g., `https://example.com`) and confirm your app and OAuth provider **reject** it.

5. **Audit OAuth Settings Before Launch**
   - Remove `localhost` or staging callback URLs from your production OAuth client.
   - Review authorized domains, consent screen settings, and callback rules across Google, GitHub, and your auth provider.
