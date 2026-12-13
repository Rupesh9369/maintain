# 20 Advanced Security Vulnerabilities (Beyond the Basics)

Once you've covered the basic checklist, sophisticated attackers go after protocol, cryptography, parser, and database-level flaws. Here are **20 advanced vulnerabilities**—what each one is, how it works, and how to patch it.

---

## 1. HTTP/2 Rapid Reset (DDoS)
- **The Attack:** Opening thousands of HTTP/2 streams and immediately sending `RST_STREAM` frames to cancel them, forcing the server/proxy to do work while bypassing concurrent-stream limits.
- **How to Fix:** Keep your reverse proxy, CDN, and runtime (Nginx, Cloudflare, Envoy, Node.js) patched against CVE-2023-44487, enforce strict stream-reset rate limits, and front your app with a DDoS-mitigating CDN/WAF.

## 2. Logging In with a Truncated Username (Input / Column Truncation)
- **The Attack:** Registering `admin                                                x` (e.g., 52 characters) when the database column or validator silently truncates strings at 50 characters—colliding with `admin`.
- **How to Fix:** Reject over-length inputs with an explicit `400` validation error instead of silently truncating, enforce `UNIQUE` constraints on normalized values, and trim/normalize before both validation and lookup.

## 3. Forged SAML Login (XML Signature Wrapping)
- **The Attack:** Modifying an unverified XML node or injecting comments/duplicate assertions in a SAML response so the cryptographic signature still passes on one node while the app authenticates the attacker's forged user/role.
- **How to Fix:** Use a well-maintained, patched SAML library, validate strict XML schemas, require the **entire** `<Assertion>` or `<Response>` to be signed, and never parse SAML XML manually.

## 4. Spoofed Microsoft Login Email (Claim Confusion)
- **The Attack:** Exploiting Microsoft/Entra ID (or other OAuth providers) by using a mutable or unverified `email` / `preferred_username` claim to hijack an existing account with that email.
- **How to Fix:** Never match users solely on unverified OAuth `email` claims. Use the provider's immutable unique ID (`sub` or `oid` + `tid` tenant ID), verify `email_verified` / domain ownership, and require explicit account-linking confirmation.

## 5. Brute-Forcing 2FA with GraphQL Aliases
- **The Attack:** Sending 500 2FA guesses in a single HTTP `POST /graphql` request using aliases (`a1: verify2FA(code:"0001")`, `a2: verify2FA(code:"0002")`, ...), bypassing HTTP-level rate limiters.
- **How to Fix:** Rate-limit **per resolver/operation** (and per user account), cap query complexity/depth/alias counts, and lock out 2FA codes after 3–5 failed attempts regardless of how they are batched.

## 6. Replaying a 2FA Code
- **The Attack:** Intercepting or reusing a valid 6-digit TOTP code multiple times during its 30-second window (or reusing an email/SMS OTP).
- **How to Fix:** Track the last accepted TOTP time-step (or used OTP token) per user in Redis/DB and reject any code that has already been used.

## 7. Freezing the Server with a Regex (ReDoS)
- **The Attack:** Sending a crafted string (like `"aaaaaaaaaaaaaaaaaaaaaaaa!"`) to a vulnerable regex with nested quantifiers (e.g., `(a+)+$`), causing catastrophic backtracking that pegs CPU at 100% and freezes the Node.js/Python event loop.
- **How to Fix:** Avoid nested quantifiers, use linear-time regex engines (like `RE2`), validate input length before running regexes, and test patterns with a ReDoS checker.

## 8. Signing a JWT with Your Public Key (Algorithm Confusion)
- **The Attack:** Changing the JWT header `alg` from `RS256` (asymmetric) to `HS256` (symmetric) and signing a forged token using your publicly available RSA public key as the HMAC secret.
- **How to Fix:** Always **hardcode/pin** the expected verification algorithm on the server (e.g., `algorithms: ['RS256']`), never trusting the `alg` header inside an unverified JWT.

## 9. HTTP Request Smuggling (`CL.TE` / `TE.CL`)
- **The Attack:** Sending ambiguous `Content-Length` and `Transfer-Encoding` headers so the front-end proxy and back-end server disagree on where one request ends and the next begins—bypassing auth/WAF checks or hijacking another user's request.
- **How to Fix:** Use HTTP/2 end-to-end where possible, keep proxies and app servers updated, reject requests with both `Content-Length` and `Transfer-Encoding`, and normalize headers strictly.

## 10. Web Cache Poisoning via Unkeyed Headers
- **The Attack:** Sending a request with an unkeyed header (e.g., `X-Forwarded-Host: evil.com` or `X-Original-URL`) that alters the rendered page (such as script URLs or redirects), causing the CDN to cache the poisoned response for all users.
- **How to Fix:** Never trust `X-Forwarded-Host` or similar headers unless explicitly stripped/set by your trusted proxy, exclude unkeyed headers from response generation, and include `Vary` headers properly.

## 11. Spoofing Past Your Rate Limit (`X-Forwarded-For`)
- **The Attack:** Sending a fake `X-Forwarded-For: 1.2.3.4` header on every request so your rate limiter thinks each request comes from a different IP.
- **How to Fix:** Configure `trust proxy` accurately so your app only reads the client IP added by your **actual** reverse proxy/CDN (e.g., `CF-Connecting-IP` or the rightmost untrusted hop), ignoring client-spoofed headers.

## 12. Reading Past Your RLS with a SQL View
- **The Attack:** Querying a PostgreSQL/Supabase `VIEW` that was created without `security_invoker = true`. By default, views run with the **view creator's** permissions (`SECURITY DEFINER` behavior), bypassing Row-Level Security (RLS).
- **How to Fix:** On Postgres 15+, always create views with `WITH (security_invoker = true)`, or restrict view privileges (`REVOKE ALL` from `anon`/`authenticated`) so RLS is respected.

## 13. Predicting `Math.random()` Tokens
- **The Attack:** Reconstructing the internal state of `Math.random()` (which is a non-cryptographic PRNG) from a few observed outputs to predict future password-reset tokens, session IDs, or invite codes.
- **How to Fix:** Never use `Math.random()` for security. Always use a CSPRNG: `crypto.randomBytes()`, `crypto.randomUUID()`, or `crypto.getRandomValues()`.

## 14. Guessing Tokens by Timing (Timing Side-Channel)
- **The Attack:** Measuring microsecond differences in server response times when comparing API keys, HMACs, or reset tokens with `===` (which stops on the first wrong character), allowing attackers to guess the token byte by byte.
- **How to Fix:** Always compare secrets, signatures, and tokens using constant-time comparison (`crypto.timingSafeEqual` in Node.js, `hmac.compare_digest` in Python).

## 15. Padding Oracle on Cookies
- **The Attack:** Exploiting AES-CBC encrypted cookies/tokens by sending modified ciphertexts and observing whether the server returns a padding error vs. a data error—allowing attackers to decrypt and forge arbitrary cookies without the key.
- **How to Fix:** Never roll your own unauthenticated CBC encryption. Use **authenticated encryption (AEAD)** such as **AES-GCM** or **ChaCha20-Poly1305** (or signed JWTs/opaque random session IDs stored server-side).

## 16. Prototype Pollution into RCE
- **The Attack:** Sending JSON containing `"__proto__": { "shell": "..." }` or `"constructor": { "prototype": ... }` into an unsafe recursive object-merge function, polluting `Object.prototype` across the Node.js process and escalating into Remote Code Execution (RCE).
- **How to Fix:** Reject `__proto__`, `constructor`, and `prototype` keys in input parsing/merging, use `Object.create(null)` for lookup maps, validate all payloads with strict schemas (Zod), and keep dependencies updated.

## 17. Server-Side Template Injection (SSTI)
- **The Attack:** Passing raw user input directly into a template string (e.g., `render("Hello " + userInput)` in Jinja2, EJS, or Pug), allowing payloads like `{{7*7}}` or OS command execution.
- **How to Fix:** Never concatenate user input into template source strings. Always pass user values strictly as **template context variables/data**, and use auto-escaping, sandboxed templates.

## 18. Reading Server Files with XXE (XML External Entity)
- **The Attack:** Uploading XML, SVG, or DOCX files containing `<!ENTITY xxe SYSTEM "file:///etc/passwd">` so the XML parser reads local server files or cloud metadata (`http://169.254.169.254/...`).
- **How to Fix:** Disable DTDs and external entity resolution in all XML parsers (`disallow-doctype-decl`, `defusedxml`), or avoid XML entirely in favor of JSON.

## 19. Cross-Site WebSocket Hijacking (CSWSH)
- **The Attack:** A malicious website opens a `new WebSocket("wss://yourapp.com/ws")` from the victim's browser. Because the browser automatically attaches session cookies and WebSocket handshakes aren't blocked by CORS, the attacker hijacks the victim's live socket.
- **How to Fix:** Strictly validate the `Origin` header during the WebSocket handshake on the server, and require an explicit anti-CSRF token or short-lived ticket in the connection handshake (not cookies alone).

## 20. Cloning Usernames in Unicode (Homoglyph Spoofing)
- **The Attack:** Registering `аdmin` using a Cyrillic `а` (`U+0430`) instead of a Latin `a` (`U+0061`), or exploiting unnormalized Unicode characters so an account looks identical to `admin` or bypasses blocklists.
- **How to Fix:** Apply Unicode normalization (**NFKC**), restrict usernames to safe character sets (e.g., ASCII `[a-z0-9_-]`), or run homoglyph/confusable detection before saving and comparing usernames.
