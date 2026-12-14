import { realpathSync, statSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { FORMATS, recordViews, STAGES, startTracker, today, videoId } from "./youtube.ts";
import { checklist, docNames, readDoc } from "./launch.ts";
import { notice, triage } from "./ollama.ts";
import { all, get, run, tx } from "./db.ts";
import { AppError, addApiToken, newApiToken, revokeApiTokens, type User } from "./auth.ts";
import { listDir, readFile } from "./files.ts";
import { removeMedia, storeMedia } from "./media.ts";

export const STATUSES = ["backlog", "todo", "in_progress", "in_review", "done", "canceled", "duplicate"];
export const PROJECT_STATUSES = ["backlog", "planned", "in_progress", "completed", "canceled"];
export const HEALTH = ["on_track", "at_risk", "off_track"];
export const AUTOMATION_ACTIONS = ["priority", "assignee_id", "label", "comment"];
export const TYPES = ["task", "bug", "feature", "incident", "request", "debt", "security"];
export const ICONS = ["", "🚀", "💻", "📱", "🌐", "🎬", "🎙️", "🎨", "🛒", "📊", "🧠", "🔒", "⚙️", "📚", "🎮", "💡"];
export const CATEGORIES = ["saas", "youtube", "planning"];
export const MARKETING_KINDS = ["campaign", "content", "idea", "launch"];
export const MARKETING_STATUSES = ["idea", "planned", "in_progress", "live", "done"];
export const RELEASE_STATUSES = ["planned", "in_progress", "released"];

export type Ctx = { user: User; source: "ui" | "agent" | "chat"; origin?: string; only?: number | null };
type Args = Record<string, any>;

const str = (v: unknown, name: string, max = 200) => {
  const s = String(v ?? "").trim();
  if (!s) throw new AppError(`${name} is required`);
  if (s.length > max) throw new AppError(`${name} is too long`);
  return s;
};

const oneOf = (v: unknown, list: string[], name: string) => {
  if (!list.includes(String(v))) throw new AppError(`${name} must be one of ${list}`);
  return String(v);
};
const date = (v: unknown, name: string) => {
  if (v && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw new AppError(`${name} must be YYYY-MM-DD`);
  return String(v || "");
};
const priority = (v: unknown) => {
  const p = Number(v);
  if (!Number.isInteger(p) || p < 0 || p > 6) throw new AppError("priority must be 0-6");
  return p;
};
const member = (workspaceId: number, v: unknown, what: string) => {
  const id = Number(v) || null;
  if (id && !get("SELECT 1 FROM members WHERE workspace_id=? AND user_id=?", workspaceId, id)) throw new AppError(`${what} is not a member`);
  return id;
};

function role(ctx: Ctx, workspaceId: unknown) {
  const m = get<{ role: string }>("SELECT role FROM members WHERE workspace_id=? AND user_id=?", Number(workspaceId), ctx.user.id);
  if (!m) throw new AppError("Workspace not found", 404);
  return m.role;
}
function owner(ctx: Ctx, workspaceId: unknown) {
  if (role(ctx, workspaceId) !== "owner") throw new AppError("Only a workspace owner can do this", 403);
}
function project(ctx: Ctx, id: unknown) {
  const p = get("SELECT * FROM projects WHERE id=?", Number(id));
  if (!p) throw new AppError("Project not found", 404);
  role(ctx, p.workspace_id);
  if (ctx.only && p.id !== ctx.only) throw new AppError("This token is for another project", 403);
  return p;
}
function issue(ctx: Ctx, id: unknown) {
  const i = get("SELECT * FROM issues WHERE id=?", Number(id));
  if (!i) throw new AppError("Issue not found", 404);
  return { issue: i, project: project(ctx, i.project_id) };
}
const log = (ctx: Ctx, projectId: number, text: string) =>
  run("INSERT INTO activity(project_id,user_id,source,text) VALUES(?,?,?,?)", projectId, ctx.user.id, ctx.source, text);

// Linking a folder exposes this computer's disk, so only the first account (the machine owner) may do it.
const isHost = (ctx: Ctx) => get<{ id: number }>("SELECT min(id) id FROM users")!.id === ctx.user.id;
/** Inside PROJECTS_DIR (default ~/MaintainProjects) or beside a project the owner linked; never a hidden or system folder. */
function allowedForAi(real: string) {
  const roots = [process.env.PROJECTS_DIR || path.join(os.homedir(), "MaintainProjects"), ...all<{ folder: string }>("SELECT folder FROM projects WHERE folder<>''").map((p) => path.dirname(p.folder))];
  return roots.some((root) => {
    const inside = path.relative(root, real);
    return !!inside && !inside.startsWith("..") && !path.isAbsolute(inside) && !inside.split(path.sep).some((part) => part.startsWith(".") || part === "AppData");
  });
}
function folder(ctx: Ctx, v: unknown, make = false) {
  const f = String(v ?? "").trim().replace(/^"|"$/g, "");
  if (!f) return "";
  if (!isHost(ctx) || ctx.source === "chat") throw new AppError("Only the computer's owner can link a folder", 403);
  // an agent starting a new project may ask for the folder to be made
  if (make && path.isAbsolute(f) && (ctx.source !== "agent" || allowedForAi(path.resolve(f)))) mkdirSync(f, { recursive: true });
  let real = "";
  try {
    if (statSync(f).isDirectory()) real = realpathSync(f);
  } catch {}
  if (!real) throw new AppError("That folder does not exist");
  const home = realpathSync(os.homedir());
  if (real === path.parse(real).root || !path.relative(real, home).startsWith("..") && !path.isAbsolute(path.relative(real, home)))
    throw new AppError("Choose a project folder, not a whole drive or your home folder");
  if (ctx.source === "agent" && !allowedForAi(real)) throw new AppError("AI may only use folders next to your existing projects, or inside PROJECTS_DIR");
  return f;
}

/** What follows from finishing a task: it stops blocking others, and a repeating one comes back. */
function finished(ctx: Ctx, p: any, i: any) {
  for (const other of all<{ id: number; blocked_by: string }>("SELECT id, blocked_by FROM issues WHERE project_id=? AND blocked_by<>''", p.id))
    run("UPDATE issues SET blocked_by=? WHERE id=?", ids(other.blocked_by).filter((id) => id !== i.id).join(","), other.id);
  if (!i.repeat) return;
  const next = new Date(`${i.due || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  if (i.repeat === "monthly") next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCDate(next.getUTCDate() + (i.repeat === "weekly" ? 7 : 1));
  actions.create_issue(ctx, { project_id: p.id, title: i.title, description: i.description, type: i.type, priority: i.priority, labels: i.labels, estimate: i.estimate, repeat: i.repeat, due: next.toISOString().slice(0, 10), status: "todo", quiet: true });
  run("UPDATE issues SET repeat='' WHERE id=?", i.id); // the copy carries it on, so finishing twice adds nothing
}

function issueFields(ctx: Ctx, a: Args, proj: any, selfId = 0) {
  const out: Record<string, string | number | null> = {};
  if (a.title !== undefined) out.title = str(a.title, "Title", 300);
  if (a.description !== undefined) out.description = String(a.description).slice(0, 20000);
  if (a.type !== undefined) {
    if (!TYPES.includes(a.type)) throw new AppError(`type must be one of ${TYPES}`);
    out.type = a.type;
  }
  if (a.status !== undefined) out.status = oneOf(a.status, STATUSES, "status");
  if (a.priority !== undefined) out.priority = priority(a.priority);
  if (a.labels !== undefined) out.labels = String(a.labels).slice(0, 300);
  if (a.release !== undefined) out.release = String(a.release).trim().slice(0, 100);
  if (a.sprint !== undefined) out.sprint = String(a.sprint).trim().slice(0, 100);
  if (a.due !== undefined) out.due = date(a.due, "due");
  if (a.assignee_id !== undefined) out.assignee_id = member(proj.workspace_id, a.assignee_id, "Assignee");
  if (a.estimate !== undefined) {
    const size = Number(a.estimate) || 0;
    if (![0, 1, 2, 3, 5, 8].includes(size)) throw new AppError("estimate must be 0, 1, 2, 3, 5 or 8");
    out.estimate = size;
  }
  if (a.repeat !== undefined) out.repeat = a.repeat ? oneOf(a.repeat, ["daily", "weekly", "monthly"], "repeat") : "";
  if (a.blocked_by !== undefined) {
    const blockers = ids(a.blocked_by);
    for (const id of blockers) if (id === selfId || !get("SELECT 1 FROM issues WHERE id=? AND project_id=?", id, proj.id)) throw new AppError("blocked_by must be other issues of this project");
    out.blocked_by = blockers.join(",");
  }
  if (a.parent_id !== undefined) {
    const id = Number(a.parent_id) || null;
    if (id && (id === selfId || !get("SELECT 1 FROM issues WHERE id=? AND project_id=?", id, proj.id))) throw new AppError("Invalid parent issue");
    out.parent_id = id;
  }
  return out;
}

// ids typed as "3,7" or sent as a list
const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : String(v ?? "").split(",")).map(Number).filter((n) => Number.isInteger(n) && n > 0))];

/** Checks the optional project properties shared by create and update. */
function projectFields(ctx: Ctx, a: Args, workspaceId: number, selfId = 0) {
  const f: Args = {};
  if (a.description !== undefined) f.description = String(a.description).slice(0, 20000);
  if (a.summary !== undefined) f.summary = String(a.summary).slice(0, 300);
  if (a.category !== undefined && a.category !== "") f.category = oneOf(a.category, CATEGORIES, "category");
  if (a.status !== undefined && a.status !== "") f.status = oneOf(a.status, PROJECT_STATUSES, "status");
  if (a.priority !== undefined && a.priority !== "") f.priority = priority(a.priority);
  if (a.lead_id !== undefined) f.lead_id = member(workspaceId, a.lead_id, "Lead");
  if (a.start !== undefined) f.start = date(a.start, "start");
  if (a.target !== undefined) f.target = date(a.target, "target");
  if (a.labels !== undefined) f.labels = String(a.labels).slice(0, 300);
  if (a.channel_url !== undefined) {
    if (a.channel_url && !/^https:\/\/(www\.)?youtube\.com\/[^\s]+$/.test(String(a.channel_url))) throw new AppError("Paste a https://youtube.com/... channel link");
    f.channel_url = String(a.channel_url);
  }
  for (const k of ["niche", "audience", "cadence"]) if (a[k] !== undefined) f[k] = String(a[k]).slice(0, 200);
  if (a.channels !== undefined) f.channels = [...new Set(String(a.channels).split(",").map((c) => c.trim().slice(0, 30)).filter(Boolean))].slice(0, 20).join(",");
  if (a.auto_triage !== undefined) f.auto_triage = a.auto_triage === true || a.auto_triage === "true" ? 1 : 0;
  if (a.marketing_plan !== undefined) f.marketing_plan = String(a.marketing_plan).slice(0, 20000);
  if (a.icon !== undefined) {
    const picture = String(a.icon).length <= 40_000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(a.icon);
    if (!ICONS.includes(a.icon) && !picture) throw new AppError(`icon must be one of ${ICONS.join(" ")}`);
    f.icon = a.icon;
  }
  if (a.member_ids !== undefined) f.member_ids = ids(a.member_ids).map((id) => member(workspaceId, id, "Member")).join(",");
  if (a.depends !== undefined) {
    const list = ids(a.depends);
    for (const id of list)
      if (id === selfId || !get("SELECT 1 FROM projects WHERE id=? AND workspace_id=?", id, workspaceId)) throw new AppError("A dependency must be another project in this workspace");
    f.depends = list.join(",");
  }
  return f;
}

const ISSUE = `SELECT i.*, p.key || '-' || i.num AS ref, p.name AS project_name, u.name AS assignee, c.name AS creator
  FROM issues i JOIN projects p ON p.id=i.project_id LEFT JOIN users u ON u.id=i.assignee_id LEFT JOIN users c ON c.id=i.creator_id`;
const ORDER = "ORDER BY i.rank, CASE i.priority WHEN 5 THEN 0 WHEN 0 THEN 7 ELSE i.priority END, i.id DESC";

export const actions: Record<string, (ctx: Ctx, a: Args) => unknown> = {
  list_workspaces: (ctx) =>
    all("SELECT w.id, w.name, w.icon, m.role FROM workspaces w JOIN members m ON m.workspace_id=w.id WHERE m.user_id=? ORDER BY w.id", ctx.user.id),

  update_workspace: (ctx, a) => {
    owner(ctx, a.workspace_id);
    // an emoji, an uploaded picture (PNG, or GIF to animate) or an agent face
    const custom = /^agent:[\w-]{1,40}$/.test(String(a.icon)) || (String(a.icon).length <= 200_000 && /^data:image\/(png|gif);base64,[A-Za-z0-9+/=]+$/.test(String(a.icon)));
    if (a.icon !== undefined && !ICONS.includes(a.icon) && !custom) throw new AppError("That icon cannot be used. Use a PNG, or a GIF under 140 KB.");
    if (a.name !== undefined) run("UPDATE workspaces SET name=? WHERE id=?", str(a.name, "Workspace name", 80), Number(a.workspace_id));
    if (a.icon !== undefined) run("UPDATE workspaces SET icon=? WHERE id=?", a.icon, Number(a.workspace_id));
    return { ok: true };
  },
  create_workspace: (ctx, a) => {
    const name = str(a.name, "Workspace name", 80);
    return tx(() => {
      const id = Number(run("INSERT INTO workspaces(name) VALUES(?)", name).lastInsertRowid);
      run("INSERT INTO members VALUES(?,?,'owner')", id, ctx.user.id);
      run("UPDATE users SET onboarded=1 WHERE id=?", ctx.user.id);
      return { id, name };
    });
  },

  list_members: (ctx, a) => {
    role(ctx, a.workspace_id);
    return all("SELECT u.id, u.name, u.email, m.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? ORDER BY u.name", Number(a.workspace_id));
  },
  add_member: (ctx, a) => {
    owner(ctx, a.workspace_id);
    const u = get("SELECT id FROM users WHERE email=?", str(a.email, "Email").toLowerCase());
    if (!u) throw new AppError("No account with that email. Ask them to sign up first.");
    run("INSERT OR IGNORE INTO members VALUES(?,?,'member')", Number(a.workspace_id), u.id);
    return { ok: true };
  },
  remove_member: (ctx, a) => {
    owner(ctx, a.workspace_id);
    run("DELETE FROM members WHERE workspace_id=? AND user_id=? AND role<>'owner'", Number(a.workspace_id), Number(a.user_id));
    return { ok: true };
  },

  list_projects: (ctx, a) =>
    all(`SELECT p.id, p.workspace_id, p.name, p.key, p.description, p.folder, p.summary, p.category, p.icon, p.member_ids, p.depends, p.channel_url, p.niche, p.audience, p.cadence, p.marketing_plan, p.channels, p.auto_triage,
      EXISTS(SELECT 1 FROM tokens t WHERE t.project_id=p.id AND t.used IS NOT NULL) AS connected, p.status, p.priority, p.lead_id, p.start, p.target, p.labels,
      l.name AS lead,
      (SELECT health FROM updates WHERE project_id=p.id ORDER BY id DESC LIMIT 1) AS health,
      (SELECT count(*) FROM issues i WHERE i.project_id=p.id AND i.deleted IS NULL) AS total,
      (SELECT count(*) FROM issues i WHERE i.project_id=p.id AND i.deleted IS NULL AND i.status='done') AS done,
      (SELECT count(*) FROM issues i WHERE i.project_id=p.id AND i.deleted IS NULL AND i.status NOT IN ('done','canceled','duplicate')) AS open,
      (SELECT count(*) FROM issues i WHERE i.project_id=p.id AND i.deleted IS NULL AND i.type='bug' AND i.status NOT IN ('done','canceled','duplicate')) AS bugs,
      (SELECT count(*) FROM issues i WHERE i.project_id=p.id AND i.deleted IS NULL AND i.due<>'' AND i.due<date('now','localtime') AND i.status NOT IN ('done','canceled','duplicate')) AS overdue
      FROM projects p JOIN members m ON m.workspace_id=p.workspace_id LEFT JOIN users l ON l.id=p.lead_id
      WHERE m.user_id=? AND (? = 0 OR p.workspace_id=?) ORDER BY p.name`,
      ctx.user.id, Number(a.workspace_id) || 0, Number(a.workspace_id) || 0),

  create_project: (ctx, a) => {
    role(ctx, a.workspace_id);
    const name = str(a.name, "Project name", 80);
    // agents and coding tools work inside the folder, so the computer's owner must choose one
    if (isHost(ctx) && ctx.source === "ui" && !String(a.folder ?? "").trim()) throw new AppError("Choose a project folder");
    const key = (name.replace(/[^a-z0-9]/gi, "").slice(0, 3) || "PRJ").toUpperCase();
    const f = { name, key, folder: folder(ctx, a.folder, a.make_folder === true || a.make_folder === "true"), workspace_id: Number(a.workspace_id), ...projectFields(ctx, a, Number(a.workspace_id)) };
    const cols = Object.keys(f);
    const id = Number(run(`INSERT INTO projects(${cols.join(",")}) VALUES(${cols.map(() => "?").join(",")})`, ...Object.values(f) as any[]).lastInsertRowid);
    log(ctx, id, `created project ${name}`);
    return { id, name, key };
  },
  update_project: (ctx, a) => {
    const p = project(ctx, a.id);
    if (a.category !== undefined && a.category !== p.category) throw new AppError("A project's category cannot be changed");
    if (ctx.only && a.folder !== undefined) throw new AppError("A project token cannot change the project's folder", 403);
    const f = projectFields(ctx, a, p.workspace_id, p.id);
    if (a.folder !== undefined && folder(ctx, a.folder) !== p.folder) run("UPDATE projects SET ai_github=0 WHERE id=?", p.id);
    if (a.name !== undefined) f.name = str(a.name, "Project name", 80);
    if (a.folder !== undefined && a.folder !== p.folder) {
      f.folder = folder(ctx, a.folder);
      if (!f.folder) throw new AppError("A project needs a folder");
    }
    const keys = Object.keys(f).filter((k) => f[k] !== p[k]);
    if (keys.length) {
      run(`UPDATE projects SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=?`, ...keys.map((k) => f[k]), p.id);
      log(ctx, p.id, `updated project ${keys.join(", ")}`);
    }
    return { ok: true };
  },
  delete_project: (ctx, a) => {
    const p = project(ctx, a.id);
    owner(ctx, p.workspace_id);
    const media = all<{ file: string }>("SELECT file FROM attachments WHERE project_id=?", p.id);
    run("DELETE FROM projects WHERE id=?", p.id);
    media.forEach((m) => removeMedia(m.file));
    return { ok: true };
  },

  list_issues: (ctx, a) => {
    const where = ["p.workspace_id IN (SELECT workspace_id FROM members WHERE user_id=?)", a.trash ? "i.deleted IS NOT NULL" : "i.deleted IS NULL"];
    const params: any[] = [ctx.user.id];
    const add = (sql: string, ...v: any[]) => (where.push(sql), params.push(...v));
    if (a.workspace_id) add("p.workspace_id=?", Number(a.workspace_id));
    if (a.project_id) add("i.project_id=?", Number(a.project_id));
    if (a.status) add("i.status=?", String(a.status));
    if (a.type) add("i.type=?", String(a.type));
    if (a.mine) add("i.assignee_id=?", ctx.user.id);
    if (a.created) add("i.creator_id=?", ctx.user.id);
    if (a.subscribed) add("(i.creator_id=? OR i.assignee_id=? OR i.id IN (SELECT issue_id FROM comments WHERE user_id=?))", ctx.user.id, ctx.user.id, ctx.user.id);
    if (a.priority !== undefined && a.priority !== "") add("i.priority=?", Number(a.priority));
    if (a.query) {
      const q = `%${a.query}%`;
      add("(i.title LIKE ? OR i.description LIKE ? OR i.labels LIKE ? OR p.key || '-' || i.num LIKE ?)", q, q, q, q);
    }
    // ponytail: capped at 500 rows, add paging when a project outgrows it
    return all(`${ISSUE} WHERE ${where.join(" AND ")} ${ORDER} LIMIT 500`, ...params);
  },

  get_issue: (ctx, a) => {
    const { issue: i } = issue(ctx, a.id);
    return {
      ...get<object>(`${ISSUE} WHERE i.id=?`, i.id),
      documents: all("SELECT d.* FROM documents d JOIN members m ON m.workspace_id=d.workspace_id WHERE m.user_id=?", ctx.user.id),
    views: all("SELECT v.* FROM views v JOIN members m ON m.workspace_id=v.workspace_id WHERE m.user_id=?", ctx.user.id),
    automations: all("SELECT x.* FROM automations x JOIN members m ON m.workspace_id=x.workspace_id WHERE m.user_id=?", ctx.user.id),
    milestones: all("SELECT s.* FROM milestones s JOIN projects p ON p.id=s.project_id JOIN members m ON m.workspace_id=p.workspace_id WHERE m.user_id=?", ctx.user.id),
    updates: all("SELECT s.* FROM updates s JOIN projects p ON p.id=s.project_id JOIN members m ON m.workspace_id=p.workspace_id WHERE m.user_id=?", ctx.user.id),
    comments: all("SELECT c.id, c.body, c.source, c.created, u.name FROM comments c JOIN users u ON u.id=c.user_id WHERE c.issue_id=? ORDER BY c.id", i.id),
      attachments: all("SELECT id, name, kind, caption, created FROM attachments WHERE issue_id=? ORDER BY id DESC", i.id),
      subtasks: all(`${ISSUE} WHERE i.parent_id=? AND i.deleted IS NULL ORDER BY i.id`, i.id),
    };
  },

  create_issue: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const f = issueFields(ctx, { ...a, title: a.title ?? "" }, p);
    return tx(() => {
      const num = get<{ n: number }>("UPDATE projects SET next_num=next_num+1 WHERE id=? RETURNING next_num-1 AS n", p.id)!.n;
      const cols = ["project_id", "num", "creator_id", ...Object.keys(f)];
      const id = Number(run(`INSERT INTO issues(${cols.join(",")}) VALUES(${cols.map(() => "?").join(",")})`, p.id, num, ctx.user.id, ...Object.values(f)).lastInsertRowid);
      log(ctx, p.id, `created ${p.key}-${num}: ${f.title}`);
      if (!a.quiet) {
        if (f.type === "feature") notice(id, ctx.user.id, `New feature planned: ${f.title}`);
        setTimeout(() => void triage(id).catch((e) => console.error("triage", e)), 500);
      }
      automate(ctx, p, id, String(f.status ?? "todo"));
      return { id, ref: `${p.key}-${num}` };
    });
  },

  update_issue: (ctx, a) => {
    const { issue: i, project: p } = issue(ctx, a.id);
    const f = issueFields(ctx, a, p, i.id);
    if (f.status !== undefined && f.status !== i.status) f.done_at = f.status === "done" ? get<{ t: string }>("SELECT CURRENT_TIMESTAMP AS t")!.t : "";
    const keys = Object.keys(f).filter((k) => f[k] !== i[k]);
    if (!keys.length) return { ok: true };
    const result = tx(() => {
      run(`UPDATE issues SET ${keys.map((k) => `${k}=?`).join(",")}, updated=CURRENT_TIMESTAMP WHERE id=?`, ...keys.map((k) => f[k]), i.id);
      log(ctx, p.id, `updated ${p.key}-${i.num}: ${keys.map((k) => (k === "status" ? `status → ${f.status}` : k)).join(", ")}`);
      if (keys.includes("status")) automate(ctx, p, i.id, String(f.status));
      if (keys.includes("status") && f.status === "done") notice(i.id, ctx.user.id, `${i.type === "feature" ? "Feature shipped" : "Done"}: ${i.title}`);
      return { ok: true };
    });
    // outside the transaction: a repeating task makes its next copy
    if (keys.includes("status") && f.status === "done") finished(ctx, p, { ...i, ...f });
    return result;
  },

  // drag and drop: put an issue into a status, just before another one (or last)
  move_issue: (ctx, a) => {
    const { issue: i, project: p } = issue(ctx, a.id);
    const status = oneOf(a.status ?? i.status, STATUSES, "status");
    if (status !== i.status) actions.update_issue(ctx, { id: i.id, status });
    const ids = all<{ id: number }>(`SELECT i.id FROM issues i JOIN projects p ON p.id=i.project_id
      WHERE p.workspace_id=? AND i.status=? AND i.deleted IS NULL AND i.id<>? ${ORDER}`, p.workspace_id, status, i.id).map((r) => r.id);
    const at = ids.indexOf(Number(a.before_id));
    ids.splice(at < 0 ? ids.length : at, 0, i.id);
    tx(() => ids.forEach((id, n) => run("UPDATE issues SET rank=? WHERE id=?", n + 1, id)));
    return { ok: true };
  },

  trash_issue: (ctx, a) => setDeleted(ctx, a.id, true),
  restore_issue: (ctx, a) => setDeleted(ctx, a.id, false),

  add_comment: (ctx, a) => {
    const { issue: i, project: p } = issue(ctx, a.issue_id);
    run("INSERT INTO comments(issue_id,user_id,source,body) VALUES(?,?,?,?)", i.id, ctx.user.id, ctx.source, str(a.body, "Comment", 10000));
    log(ctx, p.id, `commented on ${p.key}-${i.num}`);
    return { ok: true };
  },

  list_activity: (ctx, a) => {
    if (a.project_id) project(ctx, a.project_id);
    else role(ctx, a.workspace_id);
    return all(`SELECT a.id, a.text, a.source, a.created, u.name, p.name AS project_name FROM activity a
      JOIN users u ON u.id=a.user_id JOIN projects p ON p.id=a.project_id
      WHERE ${a.project_id ? "a.project_id" : "p.workspace_id"}=? ORDER BY a.id DESC LIMIT 100`, Number(a.project_id || a.workspace_id));
  },

  list_files: (ctx, a) => listDir(linked(ctx, a), String(a.path ?? "")),
  read_file: (ctx, a) => ({ content: readFile(linked(ctx, a), String(a.path ?? "")) }),

  list_milestones: (ctx, a) => all("SELECT * FROM milestones WHERE project_id=? ORDER BY id", project(ctx, a.project_id).id),
  save_milestone: (ctx, a) => {
    if (a.id) {
      const m = owned(ctx, "milestones", a.id);
      run("UPDATE milestones SET name=?, done=? WHERE id=?", a.name === undefined ? m.name : str(a.name, "Name"), a.done === undefined ? m.done : a.done ? 1 : 0, m.id);
      return { id: m.id };
    }
    const p = project(ctx, a.project_id);
    log(ctx, p.id, "added a milestone");
    return { id: Number(run("INSERT INTO milestones(project_id,name) VALUES(?,?)", p.id, str(a.name, "Name")).lastInsertRowid) };
  },
  delete_milestone: (ctx, a) => drop("milestones", owned(ctx, "milestones", a.id).id),

  list_updates: (ctx, a) =>
    all("SELECT x.*, u.name FROM updates x JOIN users u ON u.id=x.user_id WHERE x.project_id=? ORDER BY x.id DESC LIMIT 50", project(ctx, a.project_id).id),
  add_update: (ctx, a) => {
    const p = project(ctx, a.project_id);
    run("INSERT INTO updates(project_id,user_id,health,body) VALUES(?,?,?,?)", p.id, ctx.user.id, oneOf(a.health ?? "on_track", HEALTH, "health"), str(a.body, "Update", 10000));
    log(ctx, p.id, "posted a project update");
    return { ok: true };
  },

  list_agents: (ctx, a) => all("SELECT * FROM agents WHERE project_id=? ORDER BY id", project(ctx, a.project_id).id),
  save_agent: (ctx, a) => {
    if (a.id) {
      const old = owned(ctx, "agents", a.id) as any;
      const context = a.context === undefined ? old.context : String(a.context);
      if (context.length > 20_000) throw new AppError("The agent's files and context are too large. Keep them under 20,000 characters.");
      run("UPDATE agents SET name=?, instructions=?, ai=?, model=?, context=? WHERE id=?",
        a.name === undefined ? old.name : str(a.name, "Agent name", 60), a.instructions === undefined ? old.instructions : str(a.instructions, "Instructions", 2000),
        a.ai === undefined ? old.ai : a.ai ? oneOf(a.ai, ["claude", "antigravity", "opencode", "ollama"], "ai") : "", a.model === undefined ? old.model : String(a.model).slice(0, 100), context, old.id);
      return { id: old.id };
    }
    const p = project(ctx, a.project_id);
    const context = String(a.context ?? "");
    if (context.length > 20_000) throw new AppError("The agent's files and context are too large. Keep them under 20,000 characters.");
    const id = Number(run("INSERT INTO agents(project_id,name,icon,instructions,ai,model,context) VALUES(?,?,?,?,?,?,?)", p.id, str(a.name, "Agent name", 60),
      String(a.icon || "🤖").slice(0, 4), str(a.instructions, "Instructions", 2000),
      a.ai ? oneOf(a.ai, ["claude", "antigravity", "opencode", "ollama"], "ai") : "", String(a.model ?? "").slice(0, 100), context).lastInsertRowid);
    log(ctx, p.id, `built agent ${a.name}`);
    return { id };
  },
  delete_agent: (ctx, a) => drop("agents", owned(ctx, "agents", a.id).id),

  launch_checklist: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const done = new Set(all<{ key: string }>("SELECT key FROM launch_checks WHERE project_id=?", p.id).map((r) => r.key));
    // points added by a person or an AI are kept as marketing items of kind "launch" with no channel
    const own = all<{ id: number; title: string; status: string; extra: string }>("SELECT id, title, status, extra FROM marketing WHERE project_id=? AND kind='launch' AND channel='' ORDER BY id", p.id);
    return checklist()
      .filter((i) => i.category !== "Product psychology")
      .map((i) => ({ key: i.key, category: i.category, title: i.title, done: done.has(i.key), files: [...new Set(i.sources.map((s) => s.file))] }))
      .concat(own.map((i) => ({ key: `own:${i.id}`, category: i.extra || "My own", title: i.title, done: i.status === "done" || i.status === "live", files: [] })))
      .filter((i) => (!a.category || i.category === a.category) && (!a.status || a.status === "all" || i.done === (a.status === "done")));
  },
  launch_item: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const mine = /^own:(\d+)$/.exec(String(a.key));
    if (mine) {
      const m = get<{ title: string; notes: string; extra: string }>("SELECT title, notes, extra FROM marketing WHERE id=? AND project_id=? AND kind='launch'", Number(mine[1]), p.id);
      if (!m) throw new AppError("No such checklist point", 404);
      return { key: a.key, category: m.extra || "My own", title: m.title, sources: [{ ref: a.key, file: "", title: m.title, text: m.notes || "Your own point." }] };
    }
    const item = checklist().find((i) => i.key === a.key);
    if (!item) throw new AppError("No such checklist point", 404);
    return item;
  },
  set_launch_check: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const keys = String(a.keys ?? "").split(",").map((k) => k.trim()).filter(Boolean);
    const own = all<{ id: number }>("SELECT id FROM marketing WHERE project_id=? AND kind='launch' AND channel=''", p.id).map((r) => `own:${r.id}`);
    const known = new Set([...checklist().map((i) => i.key), ...own]);
    const unknown = keys.find((k) => !known.has(k));
    if (!keys.length || unknown) throw new AppError(`Unknown checklist key ${unknown ?? ""}`);
    const done = a.done !== false && a.done !== "false";
    for (const k of keys.filter((k) => k.startsWith("own:"))) run("UPDATE marketing SET status=? WHERE id=?", done ? "done" : "planned", Number(k.slice(4)));
    for (const k of keys.filter((k) => !k.startsWith("own:"))) run(done ? "INSERT OR IGNORE INTO launch_checks(project_id,key) VALUES(?,?)" : "DELETE FROM launch_checks WHERE project_id=? AND key=?", p.id, k);
    log(ctx, p.id, `${done ? "ticked" : "unticked"} ${keys.length} launch check${keys.length > 1 ? "s" : ""}`);
    return { ok: true };
  },
  add_launch_point: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const id = Number(run("INSERT INTO marketing(project_id,kind,status,title,notes,extra) VALUES(?,'launch','planned',?,?,?)",
      p.id, str(a.title, "Title", 300), String(a.detail ?? "").slice(0, 10_000), String(a.category ?? "").trim().slice(0, 60)).lastInsertRowid);
    log(ctx, p.id, `added a launch point "${a.title}"`);
    return { key: `own:${id}` };
  },
  launch_docs: (ctx, a) => (project(ctx, a.project_id), docNames()),
  launch_doc: (ctx, a) => {
    project(ctx, a.project_id);
    const text = readDoc(String(a.name));
    if (text === null) throw new AppError("No such document", 404);
    return { name: a.name, text };
  },

  // tasks from a template, GitHub or Linear; ones with the same title are left alone
  import_issues: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const list = Array.isArray(a.issues) ? a.issues.slice(0, 500) : [];
    const have = new Set(all<{ title: string }>("SELECT title FROM issues WHERE project_id=?", p.id).map((r) => r.title.toLowerCase()));
    let added = 0;
    for (const item of list) {
      const title = String(item?.title ?? "").trim().slice(0, 200);
      if (!title || have.has(title.toLowerCase())) continue;
      have.add(title.toLowerCase());
      actions.create_issue(ctx, {
        project_id: p.id, title, description: String(item.description ?? "").slice(0, 10_000), labels: String(item.labels ?? "").slice(0, 200), quiet: true,
        status: STATUSES.includes(item.status) ? item.status : "todo", priority: Number(item.priority) || 0, type: ["task", "bug", "feature"].includes(item.type) ? item.type : "task",
      });
      added++;
    }
    return { added, skipped: list.length - added };
  },
  time_log: (ctx, a) => {
    const { issue: i } = issue(ctx, a.issue_id);
    const entries = all<{ seconds: number; started: string }>("SELECT t.id, t.kind, t.seconds, t.created, t.started, u.name AS who FROM time_entries t JOIN users u ON u.id=t.user_id WHERE t.issue_id=? ORDER BY t.id DESC LIMIT 100", i.id);
    return { running: entries.find((e) => e.started)?.started ?? null, total: entries.reduce((n, e) => n + e.seconds, 0), entries: entries.filter((e) => !e.started) };
  },
  start_timer: (ctx, a) => {
    const { issue: i } = issue(ctx, a.issue_id);
    actions.stop_timer(ctx, {}); // one timer at a time
    run("INSERT INTO time_entries(issue_id,user_id,started) VALUES(?,?,CURRENT_TIMESTAMP)", i.id, ctx.user.id);
    return { ok: true };
  },
  stop_timer: (ctx) => {
    run("UPDATE time_entries SET seconds=max(1, CAST(round((julianday('now')-julianday(started))*86400) AS INTEGER)), started='' WHERE user_id=? AND started<>''", ctx.user.id);
    return { ok: true };
  },
  add_time: (ctx, a) => {
    const { issue: i } = issue(ctx, a.issue_id);
    const minutes = Number(a.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new AppError("minutes must be between 1 and 1440");
    run("INSERT INTO time_entries(issue_id,user_id,seconds) VALUES(?,?,?)", i.id, ctx.user.id, minutes * 60);
    return { ok: true };
  },
  time_report: (ctx, a) =>
    all(`SELECT i.id, p.key || '-' || i.num AS ref, i.title, sum(t.seconds) AS seconds, sum(CASE WHEN t.kind='ai' THEN t.seconds ELSE 0 END) AS ai
      FROM time_entries t JOIN issues i ON i.id=t.issue_id JOIN projects p ON p.id=i.project_id WHERE p.id=? GROUP BY i.id HAVING sum(t.seconds)>0 ORDER BY seconds DESC LIMIT 50`, project(ctx, a.project_id).id),

  list_facts: (ctx, a) => all("SELECT * FROM facts WHERE project_id=? ORDER BY kind, name", project(ctx, a.project_id).id),
  save_fact: (ctx, a) => {
    const p = project(ctx, a.project_id);
    run("INSERT INTO facts(project_id,kind,name,detail) VALUES(?,?,?,?) ON CONFLICT(project_id,kind,name) DO UPDATE SET detail=excluded.detail",
      p.id, oneOf(a.kind, ["stack", "feature", "asset"], "kind"), str(a.name, "Name", 80), String(a.detail ?? "").slice(0, 500));
    return { ok: true };
  },
  delete_fact: (ctx, a) => drop("facts", owned(ctx, "facts", a.id).id),
  // packages named in the project's own files; nothing else is read
  scan_stack: (ctx, a) => {
    const folder = linkedFolder(ctx, a.project_id);
    const found: { file: string; items: { name: string; version: string; dev: boolean }[] }[] = [];
    const text = (file: string) => { try { return readFile(folder, file); } catch { return ""; } };
    try {
      const pkg = JSON.parse(text("package.json"));
      const list = (o: object | undefined, dev: boolean) => Object.entries(o ?? {}).map(([name, version]) => ({ name, version: String(version), dev }));
      found.push({ file: "package.json", items: [...list(pkg.dependencies, false), ...list(pkg.devDependencies, true)] });
    } catch {}
    const python = text("requirements.txt").split("\n").map((l) => /^([A-Za-z0-9_.-]+)\s*(.*)$/.exec(l.trim())).filter(Boolean).map((m) => ({ name: m![1], version: m![2], dev: false }));
    if (python.length) found.push({ file: "requirements.txt", items: python });
    return found;
  },

  list_ai_automations: (ctx, a) => all("SELECT * FROM ai_automations WHERE project_id=? ORDER BY id DESC", project(ctx, a.project_id).id),
  save_ai_automation: (ctx, a) => {
    const old = a.id ? owned(ctx, "ai_automations", a.id) as any : null;
    const p = project(ctx, old ? old.project_id : a.project_id);
    const f: Args = {};
    if (a.name !== undefined) f.name = str(a.name, "Name", 60);
    if (a.instructions !== undefined) f.instructions = str(a.instructions, "Instructions", 4000);
    if (a.trigger !== undefined) f.trigger = oneOf(a.trigger, ["new_bug", "new_security", "new_request", "new_feature", "in_review", "rejected", "daily", "weekly", "manual"], "trigger");
    if (a.ai !== undefined) f.ai = oneOf(a.ai, ["claude", "antigravity", "opencode"], "ai");
    if (a.model !== undefined) f.model = str(a.model, "Model", 100);
    if (a.can_edit !== undefined) f.can_edit = a.can_edit === true || a.can_edit === "true" ? 1 : 0;
    // switching one on makes it act by itself, so that is for the owner in the app; agents can only draft
    const fromApp = ctx.source === "ui";
    if (a.enabled !== undefined && fromApp) { hostOnly(ctx); f.enabled = a.enabled === true || a.enabled === "true" ? 1 : 0; }
    if (!fromApp && old) f.enabled = 0;
    if (f.enabled === 1 && !old?.enabled) f.cursor = get<{ t: string }>("SELECT CURRENT_TIMESTAMP AS t")!.t; // only what happens from now on
    const cols = Object.keys(f);
    if (old) {
      if (cols.length) run(`UPDATE ai_automations SET ${cols.map((c) => `${c}=?`).join(",")} WHERE id=?`, ...Object.values(f) as any[], old.id);
      return { id: old.id };
    }
    for (const k of ["name", "instructions", "trigger", "ai", "model"]) if (!f[k]) throw new AppError(`${k} is required`);
    const id = Number(run(`INSERT INTO ai_automations(project_id,user_id,${cols.join(",")}) VALUES(?,?,${cols.map(() => "?").join(",")})`, p.id, ctx.user.id, ...Object.values(f) as any[]).lastInsertRowid);
    log(ctx, p.id, `added the automation "${f.name}"`);
    return { id };
  },
  delete_ai_automation: (ctx, a) => drop("ai_automations", owned(ctx, "ai_automations", a.id).id),

  list_marketing: (ctx, a) => {
    const rows = all("SELECT * FROM marketing WHERE project_id=? ORDER BY CASE WHEN date='' THEN 1 ELSE 0 END, date, id DESC", project(ctx, a.project_id).id);
    const images = all("SELECT id, marketing_id FROM attachments WHERE project_id=? AND marketing_id IS NOT NULL", Number(a.project_id));
    return rows.map((r) => ({ ...r, images: images.filter((x) => x.marketing_id === r.id).map((x) => x.id) }));
  },
  save_marketing: (ctx, a) => {
    const f: Args = {};
    if (a.title !== undefined) f.title = str(a.title, "Title", 300);
    if (a.kind !== undefined) f.kind = oneOf(a.kind, MARKETING_KINDS, "kind");
    if (a.status !== undefined) f.status = oneOf(a.status, MARKETING_STATUSES, "status");
    if (a.date !== undefined) f.date = date(a.date, "date");
    for (const [k, max] of [["channel", 100], ["url", 500], ["notes", 20000], ["extra", 500]] as const) if (a[k] !== undefined) f[k] = String(a[k]).slice(0, max);
    if (f.url && !/^https?:\/\//i.test(f.url)) throw new AppError("url must start with http");
    for (const k of ["budget", "spent", "reach", "clicks", "conversions"])
      if (a[k] !== undefined) {
        const value = Number(a[k]);
        if (!Number.isInteger(value) || value < 0) throw new AppError(`${k} must be a whole number`);
        f[k] = value;
      }
    const cols = Object.keys(f);
    if (a.id) {
      const m = owned(ctx, "marketing", a.id);
      if (cols.length) run(`UPDATE marketing SET ${cols.map((c) => `${c}=?`).join(",")} WHERE id=?`, ...Object.values(f) as any[], m.id);
      return { id: m.id };
    }
    const p = project(ctx, a.project_id);
    if (!f.title) throw new AppError("Title is required");
    const id = Number(run(`INSERT INTO marketing(project_id,${cols.join(",")}) VALUES(?,${cols.map(() => "?").join(",")})`, p.id, ...Object.values(f) as any[]).lastInsertRowid);
    log(ctx, p.id, `added marketing ${f.kind ?? "campaign"} "${f.title}"`);
    return { id };
  },
  get_marketing: (ctx, a) => owned(ctx, "marketing", a.id),
  delete_marketing: (ctx, a) => {
    const m = owned(ctx, "marketing", a.id);
    const files = all<{ file: string }>("SELECT file FROM attachments WHERE marketing_id=?", m.id);
    drop("marketing", m.id);
    files.forEach((x) => removeMedia(x.file));
    return { ok: true };
  },

  project_summary: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const count = (table: string) => get<{ n: number }>(`SELECT count(*) n FROM ${table} WHERE project_id=?`, p.id)!.n;
    return {
      issues: all("SELECT type, status, count(*) AS n FROM issues WHERE project_id=? AND deleted IS NULL GROUP BY type, status", p.id),
      recent: all(`${ISSUE} WHERE i.project_id=? AND i.deleted IS NULL ORDER BY i.updated DESC, i.id DESC LIMIT 6`, p.id),
      releases: count("releases"), documents: count("documents"), media: count("attachments"), marketing: count("marketing"), milestones: count("milestones"),
      release: get("SELECT name, date, status FROM releases WHERE project_id=? AND status<>'released' ORDER BY CASE WHEN date='' THEN 1 ELSE 0 END, date LIMIT 1", p.id) ?? null,
    };
  },

  list_releases: (ctx, a) =>
    all(`SELECT r.*, (SELECT count(*) FROM issues i WHERE i.project_id=r.project_id AND i.release=r.name AND i.deleted IS NULL) AS total,
      (SELECT count(*) FROM issues i WHERE i.project_id=r.project_id AND i.release=r.name AND i.deleted IS NULL AND i.status='done') AS done
      FROM releases r WHERE r.project_id=? ORDER BY r.id DESC`, project(ctx, a.project_id).id),
  save_release: (ctx, a) => {
    if (a.id) {
      const r = owned(ctx, "releases", a.id);
      run("UPDATE releases SET status=?, date=?, notes=? WHERE id=?", a.status === undefined ? r.status : oneOf(a.status, RELEASE_STATUSES, "status"),
        a.date === undefined ? r.date : date(a.date, "date"), a.notes === undefined ? r.notes : String(a.notes).slice(0, 20000), r.id);
      return { id: r.id };
    }
    const p = project(ctx, a.project_id);
    const name = str(a.name, "Release name", 100);
    if (get("SELECT 1 FROM releases WHERE project_id=? AND name=?", p.id, name)) throw new AppError("That release already exists");
    log(ctx, p.id, `planned release ${name}`);
    return { id: Number(run("INSERT INTO releases(project_id,name,date,notes) VALUES(?,?,?,?)", p.id, name, date(a.date, "date"), String(a.notes ?? "").slice(0, 20000)).lastInsertRowid) };
  },
  delete_release: (ctx, a) => drop("releases", owned(ctx, "releases", a.id).id),

  list_videos: (ctx, a) => {
    startTracker();
    return all(`SELECT v.*,
      (SELECT views FROM video_stats s WHERE s.video_id=v.id ORDER BY date DESC LIMIT 1) AS views,
      (SELECT likes FROM video_stats s WHERE s.video_id=v.id AND likes IS NOT NULL ORDER BY date DESC LIMIT 1) AS likes,
      (SELECT views FROM video_stats s WHERE s.video_id=v.id ORDER BY date DESC LIMIT 1 OFFSET 1) AS previous,
      (SELECT id FROM attachments a WHERE a.video_id=v.id AND a.kind='image' ORDER BY a.id DESC LIMIT 1) AS thumbnail
      FROM videos v WHERE v.project_id=? ORDER BY CASE WHEN v.publish_date='' THEN 1 ELSE 0 END, v.publish_date, v.id DESC LIMIT 2000`, project(ctx, a.project_id).id);
  },
  get_video: (ctx, a) => {
    const v = owned(ctx, "videos", a.id);
    return {
      ...v,
      stats: all("SELECT date, views, likes FROM video_stats WHERE video_id=? ORDER BY date DESC LIMIT 90", v.id),
      files: all("SELECT id, name, kind, caption FROM attachments WHERE video_id=? ORDER BY id DESC", v.id),
    };
  },
  save_video: (ctx, a) => {
    const f: Args = {};
    if (a.title !== undefined) f.title = str(a.title, "Title", 300);
    if (a.format !== undefined) f.format = oneOf(a.format, FORMATS, "format");
    if (a.stage !== undefined) f.stage = oneOf(a.stage, STAGES, "stage");
    for (const [k, max] of [["notes", 20000], ["script", 100000], ["description", 10000], ["tags", 1000]] as const)
      if (a[k] !== undefined) f[k] = String(a[k]).slice(0, max);
    if (a.publish_date !== undefined) f.publish_date = date(a.publish_date, "publish_date");
    if (a.url !== undefined) {
      if (a.url && !videoId(String(a.url))) throw new AppError("Paste a YouTube video link");
      f.url = String(a.url);
      if (a.url && a.stage === undefined) f.stage = "published";
    }
    const cols = Object.keys(f);
    if (a.id) {
      const v = owned(ctx, "videos", a.id);
      if (cols.length) run(`UPDATE videos SET ${cols.map((c) => `${c}=?`).join(",")} WHERE id=?`, ...Object.values(f) as any[], v.id);
      if (f.stage && f.stage !== v.stage) log(ctx, v.project_id, `moved video "${v.title}" to ${f.stage}`);
      return { id: v.id };
    }
    const p = project(ctx, a.project_id);
    if (!f.title) throw new AppError("Title is required");
    const id = Number(run(`INSERT INTO videos(project_id,${cols.join(",")}) VALUES(?,${cols.map(() => "?").join(",")})`, p.id, ...Object.values(f) as any[]).lastInsertRowid);
    log(ctx, p.id, `added video "${f.title}"`);
    return { id };
  },
  // one idea per line, so a long list can be pasted at once
  add_ideas: (ctx, a) => {
    const p = project(ctx, a.project_id);
    const titles = String(a.titles ?? "").split("\n").map((t) => t.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim().slice(0, 300)).filter(Boolean).slice(0, 1000);
    if (!titles.length) throw new AppError("Write one idea per line");
    const format = oneOf(a.format || "long", FORMATS, "format");
    tx(() => titles.forEach((t) => run("INSERT INTO videos(project_id,title,format) VALUES(?,?,?)", p.id, t, format)));
    log(ctx, p.id, `added ${titles.length} video ideas`);
    return { added: titles.length };
  },
  delete_video: (ctx, a) => {
    const v = owned(ctx, "videos", a.id);
    const media = all<{ file: string }>("SELECT file FROM attachments WHERE video_id=?", v.id);
    drop("videos", v.id);
    media.forEach((m) => removeMedia(m.file));
    return { ok: true };
  },
  log_views: (ctx, a) => {
    const v = owned(ctx, "videos", a.video_id);
    const count = (x: unknown, name: string) => {
      const n = Number(x);
      if (!Number.isInteger(n) || n < 0) throw new AppError(`${name} must be a whole number`);
      return n;
    };
    recordViews(v.id, count(a.views, "views"), a.likes === undefined || a.likes === "" ? null : count(a.likes, "likes"), date(a.date, "date") || today());
    return { ok: true };
  },
  view_history: (ctx, a) =>
    all(`SELECT s.date, sum(s.views) AS views, count(*) AS videos FROM video_stats s JOIN videos v ON v.id=s.video_id
      WHERE v.project_id=? GROUP BY s.date ORDER BY s.date DESC LIMIT 60`, project(ctx, a.project_id).id),

  add_attachment: (ctx, a) => {
    const video = a.video_id ? owned(ctx, "videos", a.video_id) : null;
    const post = a.marketing_id ? owned(ctx, "marketing", a.marketing_id) : null;
    const linkedIssue = a.issue_id ? issue(ctx, a.issue_id) : null;
    const p = linkedIssue ? linkedIssue.project : project(ctx, video?.project_id ?? post?.project_id ?? a.project_id);
    // reads a file from this computer, so only the owner's own app and agents
    if (!isHost(ctx)) throw new AppError("Only the computer's owner can attach files", 403);
    if (!p.folder) throw new AppError("The project has no folder");
    const m = storeMedia(p.folder, str(a.path, "path", 1000));
    const id = Number(run("INSERT INTO attachments(project_id,issue_id,video_id,marketing_id,user_id,file,name,kind,caption) VALUES(?,?,?,?,?,?,?,?,?)",
      p.id, linkedIssue?.issue.id ?? null, video?.id ?? null, post?.id ?? null, ctx.user.id, m.file, m.name, m.kind, ASSET_SLOTS.includes(a.slot) ? `asset:${a.slot}` : String(a.caption ?? "").slice(0, 500)).lastInsertRowid);
    log(ctx, p.id, `added ${m.kind} ${m.name}`);
    return { id, kind: m.kind, name: m.name };
  },
  list_attachments: (ctx, a) =>
    all(`SELECT a.id, a.name, a.kind, a.caption, a.created, a.issue_id, CASE WHEN i.id IS NULL THEN NULL ELSE p.key || '-' || i.num END AS ref
      FROM attachments a JOIN projects p ON p.id=a.project_id LEFT JOIN issues i ON i.id=a.issue_id WHERE a.project_id=? ORDER BY a.id DESC LIMIT 200`, project(ctx, a.project_id).id),
  get_attachment: (ctx, a) => owned(ctx, "attachments", a.id),
  delete_attachment: (ctx, a) => {
    const m = owned(ctx, "attachments", a.id);
    drop("attachments", m.id);
    removeMedia(m.file);
    return { ok: true };
  },

  list_documents: (ctx, a) => scoped(ctx, "documents", a, "updated DESC"),
  save_document: (ctx, a) => {
    if (a.id) {
      const d = owned(ctx, "documents", a.id);
      run("UPDATE documents SET title=?, body=?, updated=CURRENT_TIMESTAMP WHERE id=?",
        a.title === undefined ? d.title : str(a.title, "Title"), a.body === undefined ? d.body : String(a.body).slice(0, 100000), d.id);
      return { id: d.id };
    }
    const pid = scope(ctx, a);
    return { id: Number(run("INSERT INTO documents(workspace_id,project_id,title,body) VALUES(?,?,?,?)", Number(a.workspace_id), pid, str(a.title, "Title"), String(a.body ?? "").slice(0, 100000)).lastInsertRowid) };
  },
  delete_document: (ctx, a) => drop("documents", owned(ctx, "documents", a.id).id),

  list_views: (ctx, a) => scoped(ctx, "views", a, "name"),
  create_view: (ctx, a) => {
    const pid = scope(ctx, a);
    const id = run("INSERT INTO views(workspace_id,project_id,name,status,type,priority) VALUES(?,?,?,?,?,?)", Number(a.workspace_id), pid, str(a.name, "View name", 80),
      a.status ? oneOf(a.status, STATUSES, "status") : "", a.type ? oneOf(a.type, TYPES, "type") : "",
      a.priority === undefined || a.priority === "" ? "" : String(priority(a.priority))).lastInsertRowid;
    return { id: Number(id) };
  },
  delete_view: (ctx, a) => drop("views", owned(ctx, "views", a.id).id),

  list_automations: (ctx, a) => scoped(ctx, "automations", a, "id"),
  create_automation: (ctx, a) => {
    const pid = scope(ctx, a);
    const action = oneOf(a.action, AUTOMATION_ACTIONS, "action");
    const value =
      action === "priority" ? String(priority(a.value)) :
      action === "assignee_id" ? String(member(Number(a.workspace_id), a.value, "Assignee") ?? "") :
      str(a.value, "Value", 500);
    const id = run("INSERT INTO automations(workspace_id,project_id,name,on_status,action,value) VALUES(?,?,?,?,?,?)",
      Number(a.workspace_id), pid, str(a.name, "Name", 80), oneOf(a.on_status, STATUSES, "on_status"), action, value).lastInsertRowid;
    return { id: Number(id) };
  },
  delete_automation: (ctx, a) => drop("automations", owned(ctx, "automations", a.id).id),
  run_automation: (ctx, a) => {
    const rule = owned(ctx, "automations", a.id);
    const { issue: i, project: p } = issue(ctx, a.issue_id);
    if (p.workspace_id !== rule.workspace_id) throw new AppError("Automation belongs to another workspace");
    tx(() => applyRule(ctx, rule, p, i.id));
    return { ok: true };
  },

  new_api_token: (ctx) => ({ token: newApiToken(ctx.user.id) }),
  add_api_token: (ctx, a) => ({ token: addApiToken(ctx.user.id, a.project_id ? (project(ctx, a.project_id).id as number) : null) }),
  revoke_api_tokens: (ctx) => (revokeApiTokens(ctx.user.id), { ok: true }),

  export_data: (ctx) => ({
    workspaces: actions.list_workspaces(ctx, {}),
    projects: actions.list_projects(ctx, {}),
    issues: all(`${ISSUE} WHERE p.workspace_id IN (SELECT workspace_id FROM members WHERE user_id=?)`, ctx.user.id),
    comments: all("SELECT c.* FROM comments c JOIN issues i ON i.id=c.issue_id JOIN projects p ON p.id=i.project_id JOIN members m ON m.workspace_id=p.workspace_id WHERE m.user_id=?", ctx.user.id),
  }),
};

function scope(ctx: Ctx, a: Args) {
  role(ctx, a.workspace_id);
  if (!a.project_id) return null;
  const p = project(ctx, a.project_id);
  if (p.workspace_id !== Number(a.workspace_id)) throw new AppError("Project is in another workspace");
  return p.id as number;
}
function scoped(ctx: Ctx, table: "documents" | "views" | "automations", a: Args, order: string) {
  const pid = scope(ctx, a);
  return all(`SELECT * FROM ${table} WHERE workspace_id=? AND (? IS NULL OR project_id IS NULL OR project_id=?) ORDER BY ${order}`, Number(a.workspace_id), pid, pid);
}

/** Loads a row and checks the caller belongs to its workspace. */
function owned(ctx: Ctx, table: "milestones" | "documents" | "views" | "automations" | "releases" | "attachments" | "videos" | "marketing" | "agents" | "facts" | "ai_automations", id: unknown) {
  const row = get(`SELECT * FROM ${table} WHERE id=?`, Number(id));
  if (!row || (ctx.only && row.project_id !== ctx.only)) throw new AppError("Not found", 404);
  if (table === "milestones" || table === "releases" || table === "attachments" || table === "videos" || table === "marketing" || table === "agents" || table === "facts" || table === "ai_automations") project(ctx, row.project_id);
  else role(ctx, row.workspace_id);
  return row;
}
function drop(table: string, id: number) {
  run(`DELETE FROM ${table} WHERE id=?`, id);
  return { ok: true };
}

// Rules write straight to the issue, so one rule can never trigger another.
function applyRule(ctx: Ctx, rule: any, p: any, issueId: number) {
  if (rule.action === "comment") run("INSERT INTO comments(issue_id,user_id,source,body) VALUES(?,?,'automation',?)", issueId, ctx.user.id, rule.value);
  else if (rule.action === "label") {
    const labels = get<{ labels: string }>("SELECT labels FROM issues WHERE id=?", issueId)!.labels.split(",").map((l) => l.trim()).filter(Boolean);
    if (!labels.includes(rule.value)) run("UPDATE issues SET labels=? WHERE id=?", [...labels, rule.value].join(", "), issueId);
  } else if (rule.action === "priority") run("UPDATE issues SET priority=? WHERE id=?", Number(rule.value), issueId);
  else run("UPDATE issues SET assignee_id=(SELECT user_id FROM members WHERE workspace_id=? AND user_id=?) WHERE id=?", p.workspace_id, Number(rule.value) || 0, issueId);
  log(ctx, p.id, `ran automation ${rule.name}`);
}
function automate(ctx: Ctx, p: any, issueId: number, status: string) {
  for (const rule of all("SELECT * FROM automations WHERE workspace_id=? AND on_status=? AND (project_id IS NULL OR project_id=?)", p.workspace_id, status, p.id)) applyRule(ctx, rule, p, issueId);
}

function setDeleted(ctx: Ctx, id: unknown, deleted: boolean) {
  const { issue: i, project: p } = issue(ctx, id);
  run(`UPDATE issues SET deleted=${deleted ? "CURRENT_TIMESTAMP" : "NULL"} WHERE id=?`, i.id);
  log(ctx, p.id, `${deleted ? "trashed" : "restored"} ${p.key}-${i.num}`);
  return { ok: true };
}

export function hostOnly(ctx: Ctx) {
  if (!isHost(ctx) || ctx.source !== "ui") throw new AppError("Only the computer's owner can do this, from the app", 403);
}
export const linkedFolder = (ctx: Ctx, projectId: unknown) => linked(ctx, { project_id: projectId });

function linked(ctx: Ctx, a: Args) {
  const p = project(ctx, a.project_id);
  if (!isHost(ctx) || ctx.source !== "ui") throw new AppError("Files are only visible to the computer's owner", 403);
  if (!p.folder) throw new AppError("No folder linked to this project");
  return p.folder as string;
}

export function call(ctx: Ctx, name: string, args: unknown) {
  if (!Object.hasOwn(actions, name)) throw new AppError("Unknown action", 404);
  return actions[name](ctx, (args ?? {}) as Args);
}

// ---- tools exposed to agents (MCP) and the chat box. Deliberately no permanent delete, files or tokens.
const n = { type: "number" }, s = { type: "string" };
const fields = {
  title: s, description: s, type: { type: "string", enum: TYPES }, status: { type: "string", enum: STATUSES },
  priority: { type: "number", description: "0 none, 5 critical, 1 urgent, 2 high, 3 medium, 4 low, 6 someday" },
  labels: { type: "string", description: "comma separated" }, sprint: s, release: { type: "string", description: "release name, such as v1.2" }, due: { type: "string", description: "YYYY-MM-DD" },
  assignee_id: n, parent_id: { type: "number", description: "parent issue id, makes this a subtask" },
  estimate: { type: "number", description: "size in points: 1 XS, 2 S, 3 M, 5 L, 8 XL, 0 none" }, repeat: { type: "string", enum: ["", "daily", "weekly", "monthly"] }, blocked_by: { type: "string", description: "ids of issues that must be done first, comma separated" },
};
const tool = (name: string, description: string, properties: object = {}, required: string[] = []) =>
  ({ name, description, inputSchema: { type: "object", properties, required } });

export const ASSET_SLOTS = ["logo", "icon", "screenshot", "banner", "social", "demo", "other"];
export const TOOLS = [
  tool("list_workspaces", "List your workspaces"),
  tool("create_workspace", "Create a workspace", { name: s }, ["name"]),
  tool("list_members", "List workspace members", { workspace_id: n }, ["workspace_id"]),
  tool("list_projects", "List projects with ids and open issue counts", { workspace_id: n }),
  tool("create_project", "Create a project. folder is a full path on the user's computer; make_folder true creates it", { workspace_id: n, name: s, folder: s, make_folder: { type: "boolean" }, category: { type: "string", enum: CATEGORIES }, icon: { type: "string", enum: ICONS }, summary: s, description: s, status: { type: "string", enum: PROJECT_STATUSES }, priority: fields.priority, lead_id: n, member_ids: s, start: s, target: s, labels: s, depends: { type: "string", description: "project ids, comma separated" } }, ["workspace_id", "name"]),
  tool("list_videos", "YouTube project: list videos with stage, publish date and latest views", { project_id: n }, ["project_id"]),
  tool("get_video", "Get a video with script, view history and files", { id: n }, ["id"]),
  tool("save_video", "Create (project_id, title) or update (id) a video", { id: n, project_id: n, title: s, format: { type: "string", enum: FORMATS }, stage: { type: "string", enum: STAGES }, notes: s, script: s, description: s, tags: s, publish_date: { type: "string", description: "YYYY-MM-DD" }, url: { type: "string", description: "YouTube link once uploaded" } }),
  tool("add_ideas", "Add many video ideas at once, one title per line", { project_id: n, titles: s, format: { type: "string", enum: FORMATS } }, ["project_id", "titles"]),
  tool("log_views", "Record a video's view count", { video_id: n, views: n, likes: n, date: s }, ["video_id", "views"]),
  tool("project_summary", "Counts, recent issues and next release of a project", { project_id: n }, ["project_id"]),
  tool("list_marketing", "List a project's campaigns, content and marketing ideas", { project_id: n }, ["project_id"]),
  tool("save_marketing", "Create (project_id, title) or change (id) a marketing item", { id: n, project_id: n, kind: { type: "string", enum: MARKETING_KINDS }, title: s, channel: s, status: { type: "string", enum: MARKETING_STATUSES }, date: s, budget: n, spent: n, reach: n, clicks: n, conversions: n, url: s, notes: s, extra: { type: "string", description: "subreddit, hashtags, tags or preview text, depending on the channel" } }),
  tool("launch_checklist", "The project's pre-launch checklist: key, category, title, done", { project_id: n, status: { type: "string", enum: ["all", "open", "done"] }, category: s }, ["project_id"]),
  tool("add_launch_point", "Add your own point to a project's launch checklist", { project_id: n, title: s, category: s, detail: s }, ["project_id", "title"]),
  tool("move_issue", "Put an issue into a status, before another issue or last", { id: n, status: { type: "string", enum: STATUSES }, before_id: n }, ["id"]),
  tool("import_issues", "Add many issues at once; titles already there are skipped", { project_id: n, issues: { type: "array", items: { type: "object" } } }, ["project_id", "issues"]),
  tool("update_workspace", "Rename a workspace or set its icon", { workspace_id: n, name: s, icon: s }, ["workspace_id"]),
  tool("time_log", "Time spent on an issue", { issue_id: n }, ["issue_id"]),
  tool("start_timer", "Start timing work on an issue", { issue_id: n }, ["issue_id"]),
  tool("stop_timer", "Stop the running timer"),
  tool("add_time", "Record minutes spent on an issue", { issue_id: n, minutes: n }, ["issue_id", "minutes"]),
  tool("time_report", "Time per issue of a project", { project_id: n }, ["project_id"]),
  tool("launch_item", "One checklist point with its full instructions", { project_id: n, key: s }, ["project_id", "key"]),
  tool("set_launch_check", "Tick (done true) or untick checklist points. keys is comma separated", { project_id: n, keys: s, done: { type: "boolean" } }, ["project_id", "keys"]),
  tool("launch_docs", "Names of the launch documents", { project_id: n }, ["project_id"]),
  tool("launch_doc", "Read one launch document", { project_id: n, name: s }, ["project_id", "name"]),
  tool("list_facts", "The project's recorded tech stack, features and assets. Record these first when you connect, and keep them current", { project_id: n }, ["project_id"]),
  tool("save_fact", "Add or update one stack entry, feature or asset", { project_id: n, kind: { type: "string", enum: ["stack", "feature", "asset"] }, name: s, detail: s }, ["project_id", "kind", "name"]),
  tool("delete_fact", "Remove a stack entry, feature or asset", { id: n }, ["id"]),
  tool("scan_stack", "Packages listed in the project's package.json or requirements.txt", { project_id: n }, ["project_id"]),
  tool("list_ai_automations", "The project's AI automations and their last results", { project_id: n }, ["project_id"]),
  tool("save_ai_automation", "Draft (project_id) or change (id) an automation. Only the user can switch one on, in the app", { id: n, project_id: n, name: s, trigger: s, instructions: s, ai: s, model: s, can_edit: { type: "boolean" } }),
  tool("delete_ai_automation", "Delete an automation", { id: n }, ["id"]),
  tool("get_marketing", "Get one marketing item", { id: n }, ["id"]),
  tool("delete_marketing", "Permanently delete a marketing item and its pictures", { id: n }, ["id"]),
  tool("delete_release", "Permanently delete a release; its issues stay", { id: n }, ["id"]),
  tool("list_releases", "List a project's releases with progress", { project_id: n }, ["project_id"]),
  tool("save_release", "Create a release (project_id, name) or change one (id). Put an issue in it with update_issue release", { id: n, project_id: n, name: s, status: { type: "string", enum: RELEASE_STATUSES }, date: s, notes: s }),
  tool("add_attachment", "Show an image or video to the user. path is a file inside the project folder (png jpg gif webp mp3 wav m4a ogg mp4 webm mov)", { project_id: n, issue_id: n, video_id: n, marketing_id: n, path: s, caption: s, slot: { type: "string", description: "project asset: logo, icon, screenshot, banner, social, demo or other" } }, ["path"]),
  tool("list_attachments", "List images and videos of a project", { project_id: n }, ["project_id"]),
  tool("update_project", "Update project properties", { id: n, channels: { type: "string", description: "extra marketing channels, comma separated" }, marketing_plan: s, channel_url: s, niche: s, audience: s, cadence: s, icon: { type: "string", enum: ICONS }, member_ids: s, depends: s, name: s, summary: s, description: s, status: { type: "string", enum: PROJECT_STATUSES }, priority: fields.priority, lead_id: n, start: s, target: s, labels: s }, ["id"]),
  tool("list_milestones", "List project milestones", { project_id: n }, ["project_id"]),
  tool("save_milestone", "Create a milestone (project_id, name) or change one (id, name, done)", { id: n, project_id: n, name: s, done: { type: "boolean" } }),
  tool("add_update", "Post a project update", { project_id: n, body: s, health: { type: "string", enum: HEALTH } }, ["project_id", "body"]),
  tool("list_documents", "List workspace documents with their text", { workspace_id: n }, ["workspace_id"]),
  tool("save_document", "Create a document (workspace_id, title, body) or edit one (id)", { id: n, workspace_id: n, project_id: n, title: s, body: s }),
  tool("list_issues", "List or search tasks and bugs", { project_id: n, status: fields.status, type: fields.type, query: s, workspace_id: n, mine: { type: "boolean", description: "assigned to me" }, created: { type: "boolean" }, subscribed: { type: "boolean" } }),
  tool("list_activity", "Recent activity for a project or workspace", { project_id: n, workspace_id: n }),
  tool("get_issue", "Get one issue with comments and subtasks, by numeric id", { id: n }, ["id"]),
  tool("create_issue", "Create a task, bug or feature", { project_id: n, ...fields }, ["project_id", "title"]),
  tool("update_issue", "Update an issue. Set status to done to complete it, todo to undo", { id: n, ...fields }, ["id"]),
  tool("trash_issue", "Move an issue to trash (recoverable)", { id: n }, ["id"]),
  tool("restore_issue", "Restore a trashed issue", { id: n }, ["id"]),
  tool("add_comment", "Comment on an issue", { issue_id: n, body: s }, ["issue_id", "body"]),
];

// The built-in chat can do more than outside agents: views, automations and deleting things.
const pid = { workspace_id: n, project_id: n };
export const CHAT_TOOLS = [
  ...TOOLS,
  tool("list_updates", "Project updates", { project_id: n }, ["project_id"]),
  tool("view_history", "YouTube views by day", { project_id: n }, ["project_id"]),
  tool("list_views", "Saved views", pid, ["workspace_id"]),
  tool("create_view", "Save a filter as a view", { ...pid, name: s, status: s, type: s, priority: s }, ["workspace_id", "name"]),
  tool("list_automations", "Automations", pid, ["workspace_id"]),
  tool("create_automation", "When status is reached, do something. action: priority|assignee_id|label|comment", { ...pid, name: s, on_status: s, action: s, value: s }, ["workspace_id", "name", "on_status", "action", "value"]),
  tool("list_agents", "Custom agents of a project", { project_id: n }, ["project_id"]),
  tool("save_agent", "Build an agent for a project", { id: n, project_id: n, name: s, icon: s, instructions: s, ai: s, model: s, context: s }),
  ...["view", "automation", "document", "milestone", "video", "attachment", "agent"].map((x) => tool(`delete_${x}`, `Permanently delete a ${x}`, { id: n }, ["id"])),
];
// uploaded icons are long image data that would only fill up a model's memory
const forModel = (name: string, out: unknown) =>
  name === "list_projects" ? (out as any[]).map((p) => (p.icon.startsWith("data:") ? { ...p, icon: "image" } : p)) : out;

export function callChatTool(ctx: Ctx, name: string, args: unknown) {
  if (!CHAT_TOOLS.some((t) => t.name === name)) throw new AppError("Unknown tool", 404);
  return forModel(name, call(ctx, name, args));
}

export function callTool(ctx: Ctx, name: string, args: unknown) {
  if (!CHAT_TOOLS.some((t) => t.name === name)) throw new AppError("Unknown tool", 404);
  return forModel(name, call(ctx, name, args));
}
