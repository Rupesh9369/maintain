// `npm run demo`: a demo account and sample project, only when the database is still empty.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { signup } from "../lib/auth.ts";
import { call } from "../lib/core.ts";
import { DATA_DIR, get, run } from "../lib/db.ts";

process.env.NO_TRACKER = "1";
if (get("SELECT 1 FROM users")) {
  console.log("There is already an account, so nothing was added.");
  process.exit(0);
}
const id = signup("demo@maintain.local", "maintain-demo-123", "Demo");
run("UPDATE users SET onboarded=1 WHERE id=?", id);
const ctx = { user: { id, name: "Demo", email: "demo@maintain.local" }, source: "ui" };
const folder = path.join(DATA_DIR, "demo-project");
mkdirSync(folder, { recursive: true });
writeFileSync(path.join(folder, "README.md"), "# Demo project\n");
const ws = call(ctx, "create_workspace", { name: "Demo" });
const p = call(ctx, "create_project", { workspace_id: ws.id, name: "Demo app", folder });
for (const [title, type, status, priority] of [["Design the home page", "task", "done", 3], ["Add sign in", "feature", "in_progress", 2], ["Fix the broken link", "bug", "todo", 1], ["Write the launch post", "task", "backlog", 4]])
  call(ctx, "create_issue", { project_id: p.id, title, type, status, priority, quiet: true });
console.log("Demo ready. Log in with demo@maintain.local / maintain-demo-123\nDelete it before using the app for real work: this password is public.");
