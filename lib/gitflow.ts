// What needs the project's own git: commits that close tasks, and AI runs kept on a separate branch.
import { execFile } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { all, DATA_DIR, get, run } from "./db.ts";
import { AppError } from "./auth.ts";
import { call, hostOnly, linkedFolder, type Ctx } from "./core.ts";

const exec = promisify(execFile);
export async function git(cwd: string, args: string[]) {
  try {
    return (await exec("git", args, { cwd, timeout: 60_000, maxBuffer: 5_000_000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } })).stdout;
  } catch (e: any) {
    throw new AppError(`git ${args[0]}: ${String(e.stderr || e.stdout || e.message).trim().slice(0, 300)}`);
  }
}
const isRepo = (folder: string) => git(folder, ["rev-parse", "--verify", "HEAD"]).then(() => true, () => false);

// ---------------------------------------------------------------- commits close tasks

/** "fixes CAL-3", "closes CAL-4 and CAL-5" → the task numbers named for this project's key. */
export function closedBy(message: string, key: string) {
  const found = new Set<number>();
  for (const m of message.matchAll(/\b(?:fix(?:e[sd])?|close[sd]?|resolve[sd]?)\b:?\s+((?:[A-Z][A-Z0-9]*-\d+(?:\s*(?:,|and|&)\s*)?)+)/gi))
    for (const ref of m[1].matchAll(/([A-Z][A-Z0-9]*)-(\d+)/gi)) if (ref[1].toUpperCase() === key.toUpperCase()) found.add(Number(ref[2]));
  return [...found];
}

/** Moves tasks named by new commits to review. A person still approves them. */
export async function scanCommits(ctx: Ctx, projectId: number) {
  const folder = linkedFolder(ctx, projectId);
  if (!(await isRepo(folder))) return { moved: [] as string[], repo: false };
  const p = get<{ key: string; last_commit: string }>("SELECT key, last_commit FROM projects WHERE id=?", projectId)!;
  const head = (await git(folder, ["rev-parse", "HEAD"])).trim();
  if (head === p.last_commit) return { moved: [], repo: true };
  const since = p.last_commit && (await git(folder, ["cat-file", "-e", p.last_commit]).then(() => true, () => false)) ? [`${p.last_commit}..HEAD`] : ["-n", "20"];
  const log = await git(folder, ["log", ...since, "--format=%h%x00%B%x01"]);
  const moved: string[] = [];
  for (const entry of log.split("\x01")) {
    const [hash, message = ""] = entry.trim().split("\0");
    for (const num of closedBy(message, p.key)) {
      const issue = get<{ id: number; status: string }>("SELECT id, status FROM issues WHERE project_id=? AND num=? AND deleted IS NULL", projectId, num);
      if (!issue || !["backlog", "todo", "in_progress"].includes(issue.status)) continue;
      call(ctx, "update_issue", { id: issue.id, status: "in_review" });
      call(ctx, "add_comment", { issue_id: issue.id, body: `Commit ${hash}: ${message.split("\n")[0].slice(0, 200)}` });
      moved.push(`${p.key}-${num}`);
    }
  }
  run("UPDATE projects SET last_commit=? WHERE id=?", head, projectId);
  return { moved, repo: true };
}

// ---------------------------------------------------------------- safe runs

const treeOf = (runId: number) => path.join(/*turbopackIgnore: true*/ DATA_DIR, "worktrees", `run-${runId}`);

/** A copy of the repository on its own branch, for one agent run. Returns the folder to start the agent in. */
export async function openTree(folder: string, runId: number) {
  if (!(await isRepo(folder))) throw new AppError("A safe run needs a git repository with at least one commit");
  const inside = (await git(folder, ["rev-parse", "--show-prefix"])).trim();
  const base = (await git(folder, ["rev-parse", "HEAD"])).trim();
  const branch = `maintain/run-${runId}-${Date.now().toString(36)}`;
  mkdirSync(path.dirname(treeOf(runId)), { recursive: true });
  await git(folder, ["worktree", "add", "-b", branch, treeOf(runId), "HEAD"]);
  run("UPDATE runs SET branch=?, base=? WHERE id=?", branch, base, runId);
  return path.join(treeOf(runId), inside);
}

/** Commits what the agent did on its branch, so it can be compared and merged. */
export async function sealTree(runId: number) {
  await git(treeOf(runId), ["add", "-A"]);
  await git(treeOf(runId), ["-c", "user.name=Maintain AI", "-c", "user.email=ai@maintain.local", "commit", "--allow-empty", "--no-verify", "-m", `AI run ${runId}`]);
}

async function dropTree(folder: string, runId: number, branch: string) {
  await git(folder, ["worktree", "remove", "--force", treeOf(runId)]).catch(() => rmSync(treeOf(runId), { recursive: true, force: true }));
  await git(folder, ["worktree", "prune"]).catch(() => {});
  await git(folder, ["branch", "-D", branch]).catch(() => {});
}

function safeRun(ctx: Ctx, id: unknown) {
  hostOnly(ctx);
  const r = get<{ id: number; issue_id: number; status: string; branch: string; base: string }>("SELECT id, issue_id, status, branch, base FROM runs WHERE id=?", Number(id));
  if (!r?.branch) throw new AppError("No safe run waiting", 404);
  const issue = call(ctx, "get_issue", { id: r.issue_id }) as { id: number; project_id: number };
  if (r.status === "running") throw new AppError("The agent is still working");
  return { run: r, folder: linkedFolder(ctx, issue.project_id), issue };
}

export const gitActions: Record<string, (ctx: Ctx, a: Record<string, any>) => unknown> = {
  scan_commits: (ctx, a) => (hostOnly(ctx), scanCommits(ctx, Number(a.project_id))),
  run_diff: async (ctx, a) => {
    const { run: r, folder } = safeRun(ctx, a.id);
    return { diff: (await git(folder, ["diff", "--no-color", `${r.base}...${r.branch}`])).slice(0, 200_000) };
  },
  // puts the agent's commit into the branch you are on; only ever from the Approve button
  approve_run: async (ctx, a) => {
    const { run: r, folder, issue } = safeRun(ctx, a.id);
    await git(folder, ["merge", "--no-ff", "--no-edit", r.branch]).catch(async (e) => {
      await git(folder, ["merge", "--abort"]).catch(() => {});
      throw new AppError(`Could not merge. Commit or set aside your own changes first. ${e.message}`);
    });
    await dropTree(folder, r.id, r.branch);
    run("UPDATE runs SET branch='' WHERE id=?", r.id);
    call(ctx, "add_comment", { issue_id: issue.id, body: "Approved and merged the AI's safe run." });
    return { ok: true };
  },
  discard_run: async (ctx, a) => {
    const { run: r, folder } = safeRun(ctx, a.id);
    await dropTree(folder, r.id, r.branch);
    run("UPDATE runs SET branch='' WHERE id=?", r.id);
    return { ok: true };
  },
};

/** Called by the background timer. */
export async function scanAll() {
  for (const p of all<{ id: number; user_id: number }>("SELECT p.id, (SELECT min(id) FROM users) AS user_id FROM projects p WHERE p.folder<>''")) {
    const user = get<Ctx["user"]>("SELECT id, name, email FROM users WHERE id=?", p.user_id);
    if (user) await scanCommits({ user, source: "agent" }, p.id).catch(() => {});
  }
}
