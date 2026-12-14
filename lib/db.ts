import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, copyFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL, onboarded INTEGER NOT NULL DEFAULT 0, token_hash TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS workspaces(id INTEGER PRIMARY KEY, name TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS members(workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL, PRIMARY KEY(workspace_id, user_id));
CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, name TEXT NOT NULL, key TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', folder TEXT NOT NULL DEFAULT '', next_num INTEGER NOT NULL DEFAULT 1, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS issues(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, num INTEGER NOT NULL, type TEXT NOT NULL DEFAULT 'task', title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'todo', priority INTEGER NOT NULL DEFAULT 0, assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL, labels TEXT NOT NULL DEFAULT '', sprint TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '', parent_id INTEGER REFERENCES issues(id) ON DELETE SET NULL, deleted TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, updated TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(project_id, num));
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, source TEXT NOT NULL, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY, workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS views(id INTEGER PRIMARY KEY, workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS automations(id INTEGER PRIMARY KEY, workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, name TEXT NOT NULL, on_status TEXT NOT NULL, action TEXT NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS milestones(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS updates(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, health TEXT NOT NULL, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, agent TEXT NOT NULL, model TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'running', output TEXT NOT NULL DEFAULT '', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS releases(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'planned', date TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', UNIQUE(project_id, name));
CREATE TABLE IF NOT EXISTS attachments(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, issue_id INTEGER REFERENCES issues(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, file TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS videos(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL, format TEXT NOT NULL DEFAULT 'long', stage TEXT NOT NULL DEFAULT 'idea', notes TEXT NOT NULL DEFAULT '', script TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '', publish_date TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS video_stats(video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE, date TEXT NOT NULL, views INTEGER NOT NULL, likes INTEGER, PRIMARY KEY(video_id, date));
CREATE TABLE IF NOT EXISTS launch_checks(project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, key TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(project_id, key));
CREATE TABLE IF NOT EXISTS time_entries(id INTEGER PRIMARY KEY, issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL DEFAULT 'person', started TEXT NOT NULL DEFAULT '', seconds INTEGER NOT NULL DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS embeddings(hash TEXT PRIMARY KEY, vector TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS facts(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', UNIQUE(project_id, kind, name));
CREATE TABLE IF NOT EXISTS ai_automations(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, trigger TEXT NOT NULL, instructions TEXT NOT NULL, ai TEXT NOT NULL, model TEXT NOT NULL, can_edit INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 0, cursor TEXT NOT NULL DEFAULT '', last_run TEXT NOT NULL DEFAULT '', last_result TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS marketing(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL DEFAULT 'campaign', title TEXT NOT NULL, channel TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'idea', date TEXT NOT NULL DEFAULT '', budget INTEGER NOT NULL DEFAULT 0, spent INTEGER NOT NULL DEFAULT 0, reach INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, conversions INTEGER NOT NULL DEFAULT 0, url TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS agents(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '🤖', instructions TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, source TEXT NOT NULL, text TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
`;

const g = globalThis as unknown as { _db?: DatabaseSync };

/** A restore asked for in the app is applied before the database is opened; the current one is kept first. */
export function applyRestore(dir = DATA_DIR) {
  const flag = path.join(dir, "restore-pending");
  if (!existsSync(flag)) return false;
  const source = path.join(dir, "backups", path.basename(readFileSync(flag, "utf8").trim()));
  rmSync(flag, { force: true });
  if (!existsSync(source)) return false;
  const current = path.join(dir, "app.db");
  if (existsSync(current)) {
    const d = new DatabaseSync(current);
    d.prepare("VACUUM INTO ?").run(path.join(dir, "backups", `before-restore-${Date.now()}.db`));
    d.close();
  }
  for (const extra of ["-wal", "-shm"]) rmSync(current + extra, { force: true });
  copyFileSync(source, current);
  return true;
}

export function db(): DatabaseSync {
  if (g._db) return g._db;
  mkdirSync(path.join(DATA_DIR, "backups"), { recursive: true });
  applyRestore();
  const d = new DatabaseSync(path.join(DATA_DIR, "app.db"));
  d.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  d.exec(SCHEMA);
  migrate(d);
  g._db = d;
  backup(d);
  return d;
}

// columns added after the first release; existing databases get them on start
const COLUMNS: [string, string, string][] = [
  ["issues", "creator_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL"],
  ["issues", "rank", "INTEGER NOT NULL DEFAULT 0"],
  ["documents", "project_id", "INTEGER REFERENCES projects(id) ON DELETE CASCADE"],
  ["views", "project_id", "INTEGER REFERENCES projects(id) ON DELETE CASCADE"],
  ["automations", "project_id", "INTEGER REFERENCES projects(id) ON DELETE CASCADE"],
  ["projects", "category", "TEXT NOT NULL DEFAULT 'saas'"],
  ["issues", "release", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "icon", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "member_ids", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "depends", "TEXT NOT NULL DEFAULT ''"],
  ["attachments", "video_id", "INTEGER REFERENCES videos(id) ON DELETE CASCADE"],
  ["projects", "channel_url", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "niche", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "audience", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "cadence", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "marketing_plan", "TEXT NOT NULL DEFAULT ''"],
  ["tokens", "project_id", "INTEGER REFERENCES projects(id) ON DELETE CASCADE"],
  ["tokens", "used", "TEXT"],
  ["workspaces", "icon", "TEXT NOT NULL DEFAULT ''"],
  ["marketing", "extra", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "channels", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "auto_triage", "INTEGER NOT NULL DEFAULT 1"],
  ["issues", "estimate", "INTEGER NOT NULL DEFAULT 0"],
  ["issues", "repeat", "TEXT NOT NULL DEFAULT ''"],
  ["issues", "blocked_by", "TEXT NOT NULL DEFAULT ''"],
  ["issues", "done_at", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "last_commit", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "ai_github", "INTEGER NOT NULL DEFAULT 0"],
  ["runs", "branch", "TEXT NOT NULL DEFAULT ''"],
  ["runs", "base", "TEXT NOT NULL DEFAULT ''"],
  ["agents", "ai", "TEXT NOT NULL DEFAULT ''"],
  ["agents", "model", "TEXT NOT NULL DEFAULT ''"],
  ["agents", "context", "TEXT NOT NULL DEFAULT ''"],
  ["attachments", "marketing_id", "INTEGER REFERENCES marketing(id) ON DELETE CASCADE"],
  ["projects", "summary", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "status", "TEXT NOT NULL DEFAULT 'planned'"],
  ["projects", "priority", "INTEGER NOT NULL DEFAULT 0"],
  ["projects", "lead_id", "INTEGER REFERENCES users(id) ON DELETE SET NULL"],
  ["projects", "start", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "target", "TEXT NOT NULL DEFAULT ''"],
  ["projects", "labels", "TEXT NOT NULL DEFAULT ''"],
];
function migrate(d: DatabaseSync) {
  for (const [table, column, type] of COLUMNS)
    if (!d.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name=?").get(table, column)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

// ponytail: one backup per day, taken on first use after start; add a timer if the server runs for weeks
function backup(d: DatabaseSync) {
  const file = path.join(DATA_DIR, "backups", `app-${new Date().toISOString().slice(0, 10)}.db`);
  if (!existsSync(file)) d.prepare("VACUUM INTO ?").run(file);
}

export const all = <T = any>(sql: string, ...p: any[]) => db().prepare(sql).all(...p) as T[];
export const get = <T = any>(sql: string, ...p: any[]) => db().prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: any[]) => db().prepare(sql).run(...p);

export function tx<T>(fn: () => T): T {
  db().exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db().exec("COMMIT");
    return r;
  } catch (e) {
    db().exec("ROLLBACK");
    throw e;
  }
}
