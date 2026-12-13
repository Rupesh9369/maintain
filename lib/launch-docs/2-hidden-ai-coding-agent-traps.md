# 2 Hidden Things Your AI Coding Agent Does That Slowly Kill Your App

Even when your app looks like it works in local testing, AI coding agents frequently introduce two silent anti-patterns that hurt real-world performance and cause future edits to spiral into bugs.

---

## 1. Infinite Polling Instead of Real-Time Subscriptions
- **What the AI Does:** When you ask for live updates, dashboards, or notifications, the agent often writes a `setInterval` loop (or aggressive auto-refetching) that asks your server for data every few seconds forever.
- **Why It's Dangerous:**
  - It looks completely fine during local testing with one user.
  - In production with real users, constant polling **drains phone batteries**, **drops UI frame rates**, wastes mobile bandwidth, and **multiplies your server and database load/bill** even when nothing has changed.
- **How to Fix:**
  - Use **event-driven real-time subscriptions** (e.g., Supabase Realtime, Convex, WebSockets, or Server-Sent Events) so the server pushes updates to the client *only when data actually changes*.
  - Where polling is genuinely needed (e.g., checking a short-lived background job), use exponential backoff, stop polling as soon as the job finishes, and always clear timers/subscriptions when the component unmounts.

---

## 2. Leaving Broken "V1" Code Behind as Fallbacks ("Backwards Compatibility" Clutter)
- **What the AI Does:** When you ask the AI to change or fix a feature, instead of cleanly replacing the old code, it often leaves the broken V1 implementation intact "just in case" and layers a V2 or fallback branch on top of it.
- **Why It's Dangerous:**
  - Your codebase fills up with dead, half-working code paths that nobody uses.
  - On future prompts, the AI reads both V1 and V2, gets confused about which path is the real source of truth, goes in circles, and accidentally breaks features that were already working.
- **How to Fix:**
  - Explicitly instruct your coding agent: **"Do not keep legacy fallbacks or backwards-compatibility shims unless I ask for them. Cleanly replace the old code, delete the unused V1 implementation, and verify the new behavior end-to-end."**
  - Periodically ask the agent to audit and remove unused functions, duplicate routes, and dead branches.

---

## Reusable Rules to Add to Your AI Prompts (Copy-Paste)
> *"1. Do not use `setInterval` polling for live data—use event-driven subscriptions (or WebSockets/SSE) and clean up listeners on unmount. 2. Do not leave old V1 code, silent fallbacks, or backwards-compatibility layers behind when updating a feature—cleanly replace the old implementation, remove dead code, and verify the new one works."*
