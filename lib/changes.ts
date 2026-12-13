// "What changed" for any project folder: a private git snapshot kept in data/, never inside the folder
// and never touching the folder's own repository.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { DATA_DIR } from "./db.ts";
import { AppError } from "./auth.ts";

const execute = promisify(execFile);
const IGNORE = "node_modules/\n.next/\ndata/\ndist/\nbuild/\n.env*\n*.log\n";

async function git(projectId: number, folder: string, args: string[]) {
  const dir = path.join(/*turbopackIgnore: true*/ DATA_DIR, "snapshots", String(projectId));
  const base = ["--git-dir", dir, "--work-tree", folder, "-c", "core.autocrlf=false", "-c", "core.quotepath=false", "-c", "user.name=pm", "-c", "user.email=pm@localhost"];
  const run = (a: string[]) => execute("git", [...base, ...a], { cwd: folder, timeout: 90_000, maxBuffer: 10_000_000, windowsHide: true }).then((r) => r.stdout);
  try {
    if (!existsSync(path.join(dir, "HEAD"))) {
      mkdirSync(dir, { recursive: true });
      await run(["init", "-q"]);
      writeFileSync(path.join(dir, "info", "exclude"), IGNORE);
      await run(["add", "-A"]);
      await run(["commit", "-q", "--allow-empty", "-m", "baseline"]);
    }
    return await run(args);
  } catch (e: any) {
    throw new AppError(e.code === "ENOENT" ? "Install git to see changes" : `Cannot read changes: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
  }
}

// git allows one writer at a time, so calls for the same project wait for each other
const queues = new Map<number, Promise<unknown>>();
function inTurn<T>(projectId: number, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(projectId) ?? Promise.resolve()).catch(() => {}).then(() => {
    // a lock left by a killed process would otherwise block this project forever
    const lock = path.join(/*turbopackIgnore: true*/ DATA_DIR, "snapshots", String(projectId), "index.lock");
    if (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > 120_000) rmSync(lock, { force: true });
    return work();
  });
  queues.set(projectId, next);
  return next;
}

export const changedFiles = (projectId: number, folder: string) => inTurn(projectId, async () => {
  await git(projectId, folder, ["add", "-N", "."]);
  const out = await git(projectId, folder, ["diff", "--no-renames", "--name-status", "-z"]);
  const parts = out.split("\0").filter(Boolean);
  // "added<TAB>removed<TAB>path" per file; binary files show "-"
  const counts = new Map((await git(projectId, folder, ["diff", "--no-renames", "--numstat", "-z"])).split("\0").filter(Boolean)
    .map((line) => { const [added, removed, ...file] = line.split("\t"); return [file.join("\t"), { added: Number(added) || 0, removed: Number(removed) || 0 }]; }));
  return Array.from({ length: parts.length / 2 }, (_, i) => ({ state: parts[i * 2], path: parts[i * 2 + 1], ...(counts.get(parts[i * 2 + 1]) ?? { added: 0, removed: 0 }) }));
});

export const fileDiff = (projectId: number, folder: string, file: string) => inTurn(projectId, async () => {
  await git(projectId, folder, ["add", "-N", "."]);
  return (await git(projectId, folder, ["--literal-pathspecs", "diff", "--no-color", "--", file])).slice(0, 300_000);
});

/** Start counting changes again from now. */
export const markSeen = (projectId: number, folder: string) => inTurn(projectId, async () => {
  await git(projectId, folder, ["add", "-A"]);
  await git(projectId, folder, ["commit", "-q", "--allow-empty", "-m", "seen"]);
});
