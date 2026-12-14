// Workspace-wide pages (inbox, workbench, reviews, search) and GitHub through the local git and gh CLIs.
import { execFile } from "node:child_process";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { all, DATA_DIR, get, run } from "./db.ts";
import { changedFiles, fileDiff, markSeen } from "./changes.ts";
import { trackViews } from "./youtube.ts";
import { AppError } from "./auth.ts";
import { call, hostOnly, linkedFolder, type Ctx } from "./core.ts";
import { readFile, writeFile } from "./files.ts";

const execute = promisify(execFile);
type Args = Record<string, any>;

/** Throws unless the caller belongs to the workspace; returns its id. */
const workspace = (ctx: Ctx, id: unknown) => (call(ctx, "list_members", { workspace_id: id }), Number(id));
const like = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

const RUNS = `SELECT r.id, r.agent, r.model, r.status, r.created, substr(r.output, -600) AS output,
  i.id AS issue_id, p.key || '-' || i.num AS ref, i.title, i.status AS issue_status, p.id AS project_id, p.name AS project_name
  FROM runs r JOIN issues i ON i.id=r.issue_id JOIN projects p ON p.id=i.project_id WHERE p.workspace_id=? AND i.deleted IS NULL`;

function files(root: string, query: string, found: string[], limit: number) {
  const q = query.toLowerCase();
  const queue = [""];
  // ponytail: names only, breadth-first, stops after 3000 entries; add an index if projects get huge
  for (let seen = 0; queue.length && found.length < limit && seen < 3000; ) {
    const dir = queue.shift()!;
    let entries;
    try {
      entries = readdirSync(path.join(/*turbopackIgnore: true*/ root, dir), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      seen++;
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) queue.push(rel);
      else if (e.name.toLowerCase().includes(q) && found.length < limit) found.push(rel);
    }
  }
}

async function tool(bin: "git" | "gh", cwd: string, args: string[]) {
  try {
    const r = await execute(bin, args, { cwd, timeout: 90_000, maxBuffer: 5_000_000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" } });
    return r.stdout;
  } catch (e: any) {
    if (e.code === "ENOENT") throw new AppError(bin === "gh" ? "Install the GitHub CLI (gh) and run: gh auth login" : "Install git first");
    throw new AppError(`${bin} ${args[0]}: ${String(e.stderr || e.message).trim().slice(0, 400)}`);
  }
}

const prNumber = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new AppError("Invalid PR number");
  return String(n);
};

async function repo(ctx: Ctx, projectId: unknown) {
  const folder = linkedFolder(ctx, projectId);
  const root = await tool("git", folder, ["rev-parse", "--show-toplevel"]).then((s) => s.trim(), () => "");
  return { folder, root };
}

/** Changed files inside the project folder, as paths from the repository root. */
async function changed(folder: string) {
  const out = await tool("git", folder, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--", "."]);
  return out.split("\0").filter(Boolean).map((line) => ({ state: line.slice(0, 2).trim(), path: line.slice(3) }));
}

export const SECRET = /(^|\/)(\.env(\..*)?|.*\.(pem|key|pfx|p12)|id_rsa.*|.*(secret|credential|token|password|test-login).*)$|(^|\/)(data|node_modules)\//i;

/** The text of a folder the person chose to give the AI as extra context. */
function folderText(root: string) {
  const names: string[] = [];
  files(root, "", names, 200);
  let text = `Folder ${root}\nFiles:\n${names.join("\n")}`;
  for (const name of names) {
    if (text.length > 30_000) break;
    if (SECRET.test(name) || !/\.(md|txt|json|ts|tsx|js|jsx|py|rs|go|java|css|html|yml|yaml|toml)$/i.test(name)) continue;
    try {
      const body = readFile(root, name);
      if (body.length < 8000) text += `\n\n--- ${name} ---\n${body}`;
    } catch {}
  }
  return text.slice(0, 40_000);
}

export const hubActions: Record<string, (ctx: Ctx, a: Args) => unknown> = {
  write_file: (ctx, a) => writeFile(linkedFolder(ctx, a.project_id), String(a.path ?? ""), String(a.content ?? "")),
  folder_context: (ctx, a) => {
    hostOnly(ctx);
    return { text: folderText(String(a.path ?? "")) };
  },
  github_status: async (ctx) => {
    hostOnly(ctx);
    try {
      return { account: (await tool("gh", process.cwd(), ["api", "user", "--jq", ".login"])).trim() };
    } catch (e) {
      return { account: "", problem: (e as Error).message };
    }
  },
  inbox: (ctx, a) =>
    all(`SELECT c.id, c.body, c.source, c.created, i.id AS issue_id, p.key || '-' || i.num AS ref, i.title, p.name AS project_name
      FROM comments c JOIN issues i ON i.id=c.issue_id JOIN projects p ON p.id=i.project_id
      WHERE p.workspace_id=? AND c.source<>'ui' AND i.deleted IS NULL ORDER BY c.id DESC LIMIT 100`, workspace(ctx, a.workspace_id)),

  workbench: (ctx, a) => all(`${RUNS} ORDER BY r.id DESC LIMIT 30`, workspace(ctx, a.workspace_id)),

  // everything waiting for a person, with what the agent said it did
  reviews: (ctx, a) => {
    const ws = workspace(ctx, a.workspace_id);
    const runs = all(`${RUNS} AND i.status='in_review' ORDER BY r.id DESC`, ws);
    return (call(ctx, "list_issues", { workspace_id: ws, status: "in_review" }) as any[]).map((i) => ({ ...i, run: runs.find((r: any) => r.issue_id === i.id) ?? null }));
  },

  search: (ctx, a) => {
    const ws = workspace(ctx, a.workspace_id);
    const query = String(a.query ?? "").trim().slice(0, 100);
    if (!query) return { issues: [], projects: [], documents: [], comments: [], files: [] };
    const q = like(query);
    const projects = call(ctx, "list_projects", { workspace_id: ws }) as any[];
    const found: { project_id: number; project_name: string; path: string }[] = [];
    let host = true;
    try {
      hostOnly(ctx);
    } catch {
      host = false;
    }
    if (host)
      for (const p of projects) {
        if (!p.folder || found.length >= 30) continue;
        const names: string[] = [];
        files(p.folder, query, names, 30 - found.length);
        found.push(...names.map((n) => ({ project_id: p.id, project_name: p.name, path: n })));
      }
    return {
      issues: (call(ctx, "list_issues", { workspace_id: ws, query }) as any[]).slice(0, 30),
      projects: projects.filter((p) => `${p.name} ${p.summary} ${p.description}`.toLowerCase().includes(query.toLowerCase())),
      documents: all("SELECT id, title, project_id FROM documents WHERE workspace_id=? AND (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\') LIMIT 30", ws, q, q),
      comments: all(`SELECT c.id, substr(c.body, 1, 200) AS body, i.id AS issue_id, p.key || '-' || i.num AS ref FROM comments c
        JOIN issues i ON i.id=c.issue_id JOIN projects p ON p.id=i.project_id WHERE p.workspace_id=? AND i.deleted IS NULL AND c.body LIKE ? ESCAPE '\\' ORDER BY c.id DESC LIMIT 30`, ws, q),
      files: found,
    };
  },

  changed_files: (ctx, a) => changedFiles(Number(a.project_id), linkedFolder(ctx, a.project_id)),
  file_diff: async (ctx, a) => ({ diff: await fileDiff(Number(a.project_id), linkedFolder(ctx, a.project_id), String(a.path ?? "")) }),
  mark_seen: async (ctx, a) => (await markSeen(Number(a.project_id), linkedFolder(ctx, a.project_id)), { ok: true }),
  refresh_views: (ctx, a) => {
    call(ctx, "list_videos", { project_id: a.project_id }); // membership check
    return trackViews(Number(a.project_id), true);
  },

  git_status: async (ctx, a) => {
    const { folder, root } = await repo(ctx, a.project_id);
    if (!root) return { repo: false };
    const branch = (await tool("git", folder, ["rev-parse", "--abbrev-ref", "HEAD"]).catch(() => "")).trim();
    const remote = (await tool("git", folder, ["remote", "get-url", "origin"]).catch(() => "")).trim().replace(/\/\/[^/@]+@/, "//");
    const list = (await changed(folder)).map((f) => ({ ...f, secret: SECRET.test(f.path) }));
    let prs: unknown[] = [], problem = "";
    if (remote) {
      try {
        prs = JSON.parse(await tool("gh", folder, ["pr", "list", "--state", "all", "--limit", "20", "--json", "number,title,state,url,headRefName"]));
      } catch (e) {
        problem = (e as Error).message;
      }
    }
    return { repo: true, branch, remote, changed: list, prs, problem };
  },

  git_diff: async (ctx, a) => {
    const { folder } = await repo(ctx, a.project_id);
    const n = Number(a.number);
    if (!Number.isInteger(n) || n < 1) throw new AppError("Invalid PR number");
    return { diff: (await tool("gh", folder, ["pr", "diff", String(n)])).slice(0, 200_000) };
  },

  list_backups: (ctx) => {
    hostOnly(ctx);
    const dir = path.join(/*turbopackIgnore: true*/ DATA_DIR, "backups");
    return readdirSync(dir).filter((f) => f.endsWith(".db")).map((name) => ({ name, size: statSync(path.join(dir, name)).size, made: statSync(path.join(dir, name)).mtime.toISOString() }))
      .sort((x, y) => y.made.localeCompare(x.made));
  },
  backup_now: (ctx) => {
    hostOnly(ctx);
    const name = `manual-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.db`;
    run("VACUUM INTO ?", path.join(/*turbopackIgnore: true*/ DATA_DIR, "backups", name));
    return { name };
  },
  restore_backup: (ctx, a) => {
    hostOnly(ctx);
    const name = String(a.name ?? "");
    const known = (hubActions.list_backups(ctx, {}) as { name: string }[]).some((b) => b.name === name);
    if (!known) throw new AppError("No such backup", 404);
    writeFileSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, "restore-pending"), name);
    return { ok: true };
  },

  // what AI and other programs did since the last time the app asked
  pulse: (ctx, a) => {
    const ws = workspace(ctx, a.workspace_id);
    const after = Number(a.after) || 0;
    const rows = all(`SELECT x.id, x.source, x.text, p.id AS project_id, p.name AS project_name FROM activity x JOIN projects p ON p.id=x.project_id
      WHERE p.workspace_id=? AND x.id>? AND x.source<>'ui' ORDER BY x.id DESC LIMIT 20`, ws, after);
    return { last: (get<{ n: number }>("SELECT coalesce(max(id),0) n FROM activity")!).n, rows };
  },

  github_issues: async (ctx, a) => {
    hostOnly(ctx);
    const { folder, root } = await repo(ctx, a.project_id);
    if (!root) throw new AppError("This folder is not a git repository");
    const rows = JSON.parse(await tool("gh", folder, ["issue", "list", "--state", "all", "--limit", "300", "--json", "title,body,state,labels"]));
    return rows.map((r: any) => {
      const labels = r.labels.map((l: any) => l.name).join(",");
      return { title: r.title, description: r.body, labels, status: r.state === "CLOSED" ? "done" : "todo", type: /bug/i.test(labels) ? "bug" : /feature|enhancement/i.test(labels) ? "feature" : "task" };
    });
  },

  // everything about the project's active repository, for the GitHub page and for AI tools
  github_overview: async (ctx, a) => {
    hostOnly(ctx);
    const { folder, root } = await repo(ctx, a.project_id);
    const aiAllowed = !!get<{ ai_github: number }>("SELECT ai_github FROM projects WHERE id=?", Number(a.project_id))?.ai_github;
    const none = { account: "", repo: !!root, remote: "", branch: "", changed: 0, aiAllowed, info: null, commits: [], issues: [], prs: [], runs: [], releases: [] };
    if (!root) return none;
    const text = (bin: "git" | "gh", args: string[]) => tool(bin, folder, args).then((s) => s.trim(), () => "");
    const remote = (await text("git", ["remote", "get-url", "origin"])).replace(/\/\/[^/@]+@/, "//");
    const base = {
      ...none, remote, branch: await text("git", ["rev-parse", "--abbrev-ref", "HEAD"]), changed: (await changed(folder)).length,
      commits: (await text("git", ["log", "-n", "10", "--format=%h%x09%an%x09%cI%x09%s"])).split("\n").filter(Boolean).map((l) => { const [hash, who, when, ...message] = l.split("\t"); return { hash, who, when, message: message.join("\t") }; }),
    };
    if (!remote) return base;
    let problem = "";
    const json = async (args: string[], empty: unknown) => {
      try { return JSON.parse(await tool("gh", folder, args)); } catch (e) { problem ||= (e as Error).message; return empty; }
    };
    const [info, issues, prs, runs, releases] = await Promise.all([
      json(["repo", "view", "--json", "nameWithOwner,url,description,visibility,stargazerCount,forkCount,defaultBranchRef"], null),
      json(["issue", "list", "--limit", "20", "--json", "number,title,url,author,createdAt"], []),
      json(["pr", "list", "--limit", "10", "--json", "number,title,url,author,createdAt"], []),
      json(["run", "list", "--limit", "6", "--json", "displayTitle,status,conclusion,url,workflowName"], []),
      json(["release", "list", "--limit", "5", "--json", "tagName,name,publishedAt"], []),
    ]);
    const account = await text("gh", ["api", "user", "--jq", ".login"]);
    return { ...base, account, problem: info ? "" : problem, info, issues, prs, runs, releases };
  },
  // the uncommitted work in the project folder, for the Changes view
  git_changes: async (ctx, a) => {
    hostOnly(ctx);
    const { folder, root } = await repo(ctx, a.project_id);
    const none = { repo: !!root, remote: false, branch: "", main: "", ahead: 0, files: [] };
    if (!root) return none;
    const text = (args: string[]) => tool("git", folder, args).then((s) => s.trim(), () => "");
    const counts = new Map((await text(["diff", "--numstat", "--no-renames", "HEAD", "--", "."])).split("\n").filter(Boolean).map((l) => { const [added, removed, ...file] = l.split("\t"); return [file.join("\t"), { added: Number(added) || 0, removed: Number(removed) || 0 }]; }));
    const files = (await changed(folder)).map((f) => {
      let count = counts.get(f.path);
      // a new file is not in the diff yet: all its lines are added
      if (!count) try { count = { added: readFile(root, f.path).split("\n").length, removed: 0 }; } catch {}
      return { ...f, ...(count ?? { added: 0, removed: 0 }), secret: SECRET.test(f.path) };
    });
    const main = (await text(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])).replace(/^origin\//, "");
    return { ...none, remote: !!(await text(["remote", "get-url", "origin"])), branch: await text(["rev-parse", "--abbrev-ref", "HEAD"]), main, ahead: Number(await text(["rev-list", "--count", "@{u}..HEAD"])) || 0, files };
  },
  git_file: async (ctx, a) => {
    hostOnly(ctx);
    const { folder, root } = await repo(ctx, a.project_id);
    const file = (await changed(folder)).find((f) => f.path === a.path);
    if (!file) throw new AppError("That file has no changes");
    if (file.state !== "??") return { diff: (await tool("git", root, ["--literal-pathspecs", "diff", "--no-color", "HEAD", "--", file.path])).slice(0, 100_000) };
    return { diff: readFile(root, file.path).split("\n").map((l) => `+${l}`).join("\n").slice(0, 100_000) };
  },

  // the owner's switch, from the app only
  github_ai: (ctx, a) => {
    hostOnly(ctx);
    linkedFolder(ctx, a.project_id);
    run("UPDATE projects SET ai_github=? WHERE id=?", a.on === true ? 1 : 0, Number(a.project_id));
    return { ok: true };
  },
  // every change to GitHub goes through here
  github_do: async (ctx, a) => {
    hostOnly(ctx);
    const { folder, root } = await repo(ctx, a.project_id);
    if (a.byAi && !get<{ ai_github: number }>("SELECT ai_github FROM projects WHERE id=?", Number(a.project_id))?.ai_github)
      throw new AppError("The owner has not allowed AI to change this repository. They can switch it on in the project's GitHub page.", 403);
    if (!root) throw new AppError("This folder is not a git repository");
    const body = String(a.body ?? "").slice(0, 10_000);
    const title = String(a.title ?? "").trim().slice(0, 200);
    const files = (Array.isArray(a.files) ? a.files : []).map(String);
    if (files.some((f: string) => SECRET.test(f))) throw new AppError("Those files look like secrets and will not be committed");
    switch (a.action) {
      case "pull": return { out: await tool("git", folder, ["pull", "--ff-only"]) };
      case "push": return { out: await tool("git", folder, ["push", "-u", "origin", "HEAD"]) };
      case "commit": {
        const available = (await changed(folder)).map((f) => f.path);
        if (!title || !files.length || files.some((f: string) => !available.includes(f))) throw new AppError("Give a message and pick changed files");
        await tool("git", root, ["--literal-pathspecs", "add", "--", ...files]);
        return { out: await tool("git", root, ["--literal-pathspecs", "commit", "-m", title, "--", ...files]) };
      }
      case "create_pr": return hubActions.create_pr(ctx, a);
      case "switch_main": {
        const main = (await tool("git", folder, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]).catch(() => "origin/main")).trim().replace(/^origin\//, "");
        return { out: await tool("git", folder, ["switch", main]) };
      }
      case "create_issue":
        if (!title) throw new AppError("Give the issue a title");
        return { url: (await tool("gh", folder, ["issue", "create", "--title", title, "--body", body])).trim() };
      case "comment_issue": return { out: await tool("gh", folder, ["issue", "comment", prNumber(a.number), "--body", body || title]) };
      case "close_issue": return { out: await tool("gh", folder, ["issue", "close", prNumber(a.number)]) };
      case "comment_pr": return hubActions.pr_action(ctx, { ...a, action: "comment" });
      case "merge_pr": return hubActions.pr_action(ctx, { ...a, action: "merge" });
      case "close_pr": return hubActions.pr_action(ctx, { ...a, action: "close" });
      default: throw new AppError("Unknown GitHub action");
    }
  },

  pr_list: async (ctx, a) => {
    hostOnly(ctx);
    const { folder, root } = await repo(ctx, a.project_id);
    if (!root) return { repo: false, remote: "", prs: [] };
    const remote = (await tool("git", folder, ["remote", "get-url", "origin"]).catch(() => "")).trim().replace(/\/\/[^/@]+@/, "//");
    if (!remote) return { repo: true, remote, prs: [] };
    const state = ["open", "closed", "merged"].includes(a.state) ? a.state : "all";
    const fields = "number,title,state,url,headRefName,baseRefName,isDraft,createdAt,additions,deletions,changedFiles,author";
    const out = await tool("gh", folder, ["pr", "list", "--state", state, "--limit", "50", "--json", fields, ...(a.mine ? ["--author", "@me"] : [])]);
    return { repo: true, remote, prs: JSON.parse(out) };
  },
  pr_view: async (ctx, a) => {
    hostOnly(ctx);
    const { folder } = await repo(ctx, a.project_id);
    return JSON.parse(await tool("gh", folder, ["pr", "view", prNumber(a.number), "--json", "body,commits,files,comments"]));
  },
  // each of these changes GitHub, and only ever from a button the owner pressed
  pr_action: async (ctx, a) => {
    hostOnly(ctx);
    const { folder } = await repo(ctx, a.project_id);
    const n = prNumber(a.number);
    if (a.action === "comment") {
      const body = String(a.body ?? "").trim().slice(0, 5000);
      if (!body) throw new AppError("Write a comment");
      await tool("gh", folder, ["pr", "comment", n, "--body", body]);
    } else if (a.action === "merge") await tool("gh", folder, ["pr", "merge", n, "--merge"]);
    else if (a.action === "close" || a.action === "reopen") await tool("gh", folder, ["pr", a.action, n]);
    else throw new AppError("Unknown pull request action");
    return { ok: true };
  },

  // publishes to GitHub: only the files the person ticked, never `git add -A`
  create_pr: async (ctx, a) => {
    const { folder, root } = await repo(ctx, a.project_id);
    if (!root) throw new AppError("This folder is not a git repository");
    const title = String(a.title ?? "").trim().slice(0, 200);
    if (!title) throw new AppError("Give the PR a title");
    const available = (await changed(folder)).map((f) => f.path);
    const picked = Array.isArray(a.files) ? a.files.map(String) : [];
    if (!picked.length || picked.some((f: string) => !available.includes(f))) throw new AppError("Pick the changed files to include");
    await tool("git", root, ["remote", "get-url", "origin"]);
    const branch = `pm/${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}`;
    await tool("git", root, ["switch", "-c", branch]);
    await tool("git", root, ["--literal-pathspecs", "add", "--", ...picked]);
    await tool("git", root, ["--literal-pathspecs", "commit", "-m", title, "--", ...picked]);
    await tool("git", root, ["push", "-u", "origin", branch]);
    const url = (await tool("gh", root, ["pr", "create", "--title", title, "--body", String(a.body ?? "").slice(0, 10_000), "--head", branch])).trim().split("\n").pop();
    return { url, branch };
  },
};
