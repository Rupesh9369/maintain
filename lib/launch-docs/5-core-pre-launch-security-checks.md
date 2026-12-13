# 5 Core Security Checks Before You Launch

Before deploying any AI-built or custom web app, verify these **5 foundational security checks**—they cover the most common ways attackers compromise databases, hijack user accounts, and execute malicious code.

---

## 1. Never Trust User Input (Prevent SQL Injection)
- **The Risk:** Anything a user types—search bars, login forms, filters, URL parameters—can be crafted into database commands (**SQL Injection**) if concatenated directly into queries.
- **How to Fix:**
  - Always use **parameterized queries / prepared statements** (or a safe ORM/query builder like Prisma, Drizzle, or SQLAlchemy).
  - Never build SQL strings with template literals or `+` concatenation (e.g., avoid `` `SELECT * FROM users WHERE email = '${email}'` ``).
  - Validate and type-check all inputs on the server with a schema validator (like Zod or Pydantic).

## 2. Always Keep Dependencies Updated (Scan AI-Installed Packages)
- **The Risk:** AI coding assistants frequently install outdated packages or pull in dependencies with known CVEs without warning you.
- **How to Fix:**
  - Run `npm audit` (or `pnpm audit`, `pip-audit`, `cargo audit`) before launch and resolve high/critical vulnerabilities.
  - Enable automated dependency alerts (e.g., **GitHub Dependabot** or **Snyk**) and keep lockfiles (`package-lock.json`, `pnpm-lock.yaml`) committed.
  - Remove unused packages so you don't carry unnecessary attack surface.

## 3. Never Render Untrusted HTML Directly (Prevent XSS)
- **The Risk:** If a user posts `<script>...</script>` or `<img onerror="...">` in a comment, bio, or username and your app renders it as raw HTML, that JavaScript runs in other users' browsers (**Cross-Site Scripting / XSS**), letting attackers steal data or impersonate users.
- **How to Fix:**
  - Let your framework escape text automatically (`{userInput}` in React/JSX).
  - Avoid `dangerouslySetInnerHTML`, `innerHTML`, or `v-html`. If rich HTML/Markdown is required, sanitize it strictly with **DOMPurify** first.
  - Add a strong **Content Security Policy (CSP)** header to block unauthorized inline scripts.

## 4. Secure Your Session Tokens
- **The Risk:** A valid session token or JWT is equivalent to a user's keys—if an attacker steals it, they can log in as that customer without ever knowing their password.
- **How to Fix:**
  - Store session tokens in **`HttpOnly`**, **`Secure`**, **`SameSite=Lax`** (or `Strict`) cookies—never in `localStorage` where XSS can read them.
  - Never put tokens in URLs or server logs.
  - Use short-lived access tokens, rotate refresh tokens, and invalidate sessions on logout or password change.

## 5. Restrict What Users Can Upload
- **The Risk:** A file named `avatar.jpg` might actually be an `.html`, `.svg`, `.php`, or executable script. Simply checking the `.jpg` extension or browser `accept="image/*"` is trivially bypassed.
- **How to Fix:**
  - Validate **file size**, **MIME type**, and actual **file signature (magic bytes)** on the server.
  - Allow only safe raster image formats (`.jpg`, `.png`, `.webp`)—avoid raw `.svg` uploads from untrusted users unless sanitized (SVGs can contain `<script>` tags).
  - Re-encode/strip metadata on uploaded images, store them with randomized filenames in an isolated storage bucket (S3/R2), and serve them with `Content-Type` and `X-Content-Type-Options: nosniff` so no code can execute.
