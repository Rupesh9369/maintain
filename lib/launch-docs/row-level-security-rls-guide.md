# Row-Level Security (RLS): Why Every Frontend-to-Database App Needs It

If your frontend talks directly to your database—like most **Supabase** or **Firebase** apps—a single missing toggle can let any stranger open the browser console on Day 1 and download your entire database (emails, messages, invoices, everything) in one line of code.

---

## Why This Happens
1. Your frontend connects directly to the database using a **public key** (such as a Supabase `anon` key) embedded in your website's JavaScript. Anyone can copy that key from DevTools.
2. Having a public key in the browser is **only safe** if the database itself knows who is allowed to read and write which rows.
3. Without **Row-Level Security (RLS)** enabled, that public key acts like a **master key**:
   - **No RLS = Master Key:** One key opens every room in the hotel.
   - **With RLS = Keycard:** Your keycard opens *your* room and nobody else's.

This is not theoretical—security researchers scanning AI-built apps found over a hundred production apps actively leaking user data for one simple reason: **RLS was turned off.**

---

## How RLS Works
Instead of trusting your frontend code to filter data, you put the rule **directly inside the database**:
- *"A user can only see or edit rows where `user_id` matches their authenticated `auth.uid()`."*
- Even if your frontend has a bug, or someone copies your public key and runs queries directly from the browser console, the database **silently returns only that user's own rows** (or rejects unauthorized writes).

---

## Example RLS Policies (PostgreSQL / Supabase)

```sql
-- 1. Turn RLS ON for the table
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- 2. Separate policy for READ (SELECT)
CREATE POLICY "Users can read their own messages"
ON messages
FOR SELECT
USING (auth.uid() = user_id);

-- 3. Separate policies for WRITE (INSERT, UPDATE, DELETE)
CREATE POLICY "Users can insert their own messages"
ON messages
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own messages"
ON messages
FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own messages"
ON messages
FOR DELETE
USING (auth.uid() = user_id);
```

---

## 3 Things to Do Before You Launch

1. **Turn RLS ON for Every Single Table**
   - Audit every table in your database (including newly created tables, logs, profiles, and settings). Never leave a table with RLS disabled in production.
2. **Write Separate Rules for Read and Write**
   - Define explicit policies for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`. Avoid lazy "allow all for authenticated users" (`true`) policies on private user data.
   - Remember: if you use **SQL Views**, create them with `WITH (security_invoker = true)` so they don't bypass RLS.
3. **Test as a Second User Before Launch**
   - Log in as **Test User A** in one browser and try to read, update, or delete **Test User B's** rows from the browser console or API.
   - **Rule of thumb:** If you can see someone else's data, everyone on the internet can too.
