# How to Design a Password System That Survives a 100-Million-Row Database Leak

If hackers steal your entire user database—100 million rows—they still shouldn't be able to read a single user's password. Understanding how to achieve that takes **4 levels**, and by the end, it becomes crystal clear why a secure website can **never** email you your old password when you click "Forgot Password."

---

## Level 1: Plain Text vs. Encryption (Why Both Fail)
- **Plain Text:** Storing passwords directly in the database (`"123456"` or `"mySecretPass"`). If the database leaks, every account is immediately exposed. This is the worst possible mistake.
- **Encryption (Two-Way):** Encrypting passwords with an encryption key. The problem is that encryption is **reversible**—if the attacker steals your database *and* your server/`.env` encryption key, every single password can be decrypted.
- **What we actually need:** A **one-way** transformation that can *never* be reversed back into the original password.

---

## Level 2: Hashing (One-Way, Deterministic)
- **How it works:** A cryptographic hash function turns a password into a fixed-length scrambled string. It is **one-way**: you can turn a password into a hash, but you cannot turn a hash back into the password.
- **The Problem (Rainbow Tables):** Standard hashes are deterministic—the same password *always* produces the exact same hash.
  - Attackers keep precomputed lists (**Rainbow Tables**) of hashes for millions of common passwords.
  - If two users both use `"123456"`, they get the exact same hash, and the hacker spots `"123456"` instantly without even guessing.

---

## Level 3: Salting (Unique Randomness per User)
- **How it works:** Before hashing, generate a **unique, random string (a salt)** for *every* user, combine `password + salt`, and hash the result. Store both the salt and the final hash.
- **Why it helps:** Even if 1,000 users choose the same password (`"123456"`), each user gets a completely different hash. Precomputed Rainbow Tables become useless.
- **The Remaining Problem (Fast GPUs):** If you use a fast hash like `SHA-256`, modern GPUs can still compute **billions of guesses per second** against a single user's salt and crack weak/medium passwords quickly.

---

## Level 4: Slow, Memory-Hard Hashing (`Argon2id` or `bcrypt`)
- **How it works:** Use a password-hashing algorithm specifically designed to be **slow and expensive**—such as **`Argon2id`** (recommended modern standard) or **`bcrypt`** / **`scrypt`**.
- **The Math:**
  - Suppose one hash takes **~100 milliseconds**.
  - A real user logging in notices nothing (0.1 seconds).
  - An attacker's machine drops from **billions of guesses per second** down to roughly **~10 guesses per second**—making brute-force attacks practically impossible at scale.

---

## How Login Verification Works
1. User enters their email and password.
2. Server looks up the user's stored **salt** and **hash** (note: `Argon2` and `bcrypt` encode the salt and cost parameters right inside the stored hash string).
3. Server hashes the typed password using that same salt and cost parameters.
4. Server compares the newly computed hash against the stored hash using a **constant-time comparison**.
5. If they match → **Login succeeds**.

---

## Why "Forgot Password" Never Gives You Your Old Password
A properly engineered system **does not possess your password**—it only stores a one-way, salted, slow hash.
- Because the hash cannot be reversed, the system **cannot** tell you what your old password was. It can only verify a reset link/OTP and let you set a **new** password.
- **Red Flag:** If any website ever emails you your existing password in plain text when you click "Forgot Password," that site is storing passwords insecurely (plain text or reversible encryption)—change your password immediately and don't reuse it anywhere else.

---

## Summary Table

| Level | Method | What Happens on a Database Leak? |
| :--- | :--- | :--- |
| **Level 1** | Plain text / Encryption | Plain text = instant exposure. Encryption = exposed if key leaks. |
| **Level 2** | Fast Hash (`SHA-256`) | Cracked instantly via Rainbow Tables (identical passwords = identical hashes). |
| **Level 3** | Salted Fast Hash | Rainbow Tables defeated, but GPUs still brute-force billions/sec per user. |
| **Level 4** | **Slow Salted Hash (`Argon2id` / `bcrypt`)** | **Protected.** Unique per user + intentionally slow (~100ms), stopping GPU brute force. |

**In one line:** *Never store passwords—store a slow, salted hash of the password.*
