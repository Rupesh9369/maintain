import { existsSync, mkdirSync, readdirSync, realpathSync, statSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { AppError } from "./auth.ts";

const SKIP = new Set([".git", "node_modules", ".next"]);
const MAX = 500_000;

export function inside(root: string, rel: string) {
  let base: string, full: string;
  try {
    base = realpathSync(/*turbopackIgnore: true*/ root);
    full = realpathSync(/*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ base, rel || "."));
  } catch {
    throw new AppError("Folder or file not found", 404);
  }
  const r = path.relative(base, full);
  if (r === ".." || r.startsWith(".." + path.sep) || path.isAbsolute(r)) throw new AppError("Outside the project folder", 403);
  return full;
}

/** Creates or replaces a text file inside the project folder. */
export function writeFile(root: string, rel: string, content: string) {
  if (!rel || content.length > MAX) throw new AppError("Give a file path and at most 500 KB of text");
  const full = path.resolve(root, rel);
  // check the nearest folder that already exists, so links cannot lead outside
  let existing = full;
  while (!existsSync(existing) && existing !== path.dirname(existing)) existing = path.dirname(existing);
  inside(root, existing);
  const parts = path.relative(path.resolve(root), full).split(path.sep);
  if (parts[0] === ".." || path.isAbsolute(parts[0]) || parts.includes(".git")) throw new AppError("Outside the project folder", 403);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
  return { written: parts.join("/") };
}

export function listDir(root: string, rel: string) {
  return readdirSync(inside(root, rel), { withFileTypes: true })
    .filter((e) => !SKIP.has(e.name))
    .map((e) => ({ name: e.name, dir: e.isDirectory(), path: rel ? `${rel}/${e.name}` : e.name }))
    .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}

export function deleteFile(root: string, rel: string) {
  const full = inside(root, rel);
  if (!statSync(full).isFile()) throw new AppError("Only single files can be deleted");
  rmSync(full);
  return { ok: true };
}

export function readFile(root: string, rel: string) {
  const full = inside(root, rel);
  const s = statSync(full);
  if (!s.isFile()) throw new AppError("Not a file");
  if (s.size > MAX) throw new AppError("File is too large to preview");
  const buf = readFileSync(full);
  if (buf.includes(0)) throw new AppError("Binary file, no preview");
  return buf.toString("utf8");
}
