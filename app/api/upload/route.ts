// Browser upload of a video's own files. The body is streamed to disk, so large videos do not fill memory.
import { createWriteStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { AppError, checkOrigin } from "@/lib/auth";
import { ASSET_SLOTS, call, hostOnly, linkedFolder, type Ctx } from "@/lib/core";
import { DATA_DIR, run } from "@/lib/db";
import { attachKind } from "@/lib/chatfiles";
import { fail, sessionUser } from "@/lib/http";
import { MAX, MEDIA_TYPES, mediaPath } from "@/lib/media";

/** A PDF or picture for a chat: saved inside the folder the agent runs in, so it can open it. */
async function chatFile(ctx: Ctx, projectId: number, raw: string, req: Request) {
  const name = path.basename(raw).replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(-80);
  if (attachKind(name) !== "file") throw new AppError("Only PDF and image files can be uploaded here");
  if (!projectId) hostOnly(ctx);
  const root = projectId ? linkedFolder(ctx, projectId) : path.join(/*turbopackIgnore: true*/ DATA_DIR, "workbench");
  const data = Buffer.from(await req.arrayBuffer());
  if (!data.length || data.length > 10 * 1024 * 1024) throw new AppError("The file must be under 10 MB");
  const dir = path.join(/*turbopackIgnore: true*/ root, ".maintain-uploads");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, ".gitignore"), "*\n"); // never committed with the user's code
  const stored = `${randomBytes(4).toString("hex")}-${name}`;
  writeFileSync(path.join(dir, stored), data);
  return { path: `.maintain-uploads/${stored}` };
}

export async function PUT(req: Request) {
  let target = "";
  try {
    checkOrigin(req, "application/octet-stream");
    const user = await sessionUser();
    if (!user) throw new AppError("Please log in", 401);
    const query = new URL(req.url).searchParams;
    // checks the caller belongs to the workspace of the video or post
    const ctx = { user, source: "ui" as const };
    // a launch asset belongs to the project itself
    const assetOf = query.has("project") ? (call(ctx, "list_projects", {}) as { id: number }[]).find((p) => p.id === Number(query.get("project"))) : null;
    if (query.has("project") && !assetOf) throw new AppError("Project not found", 404);
    const slot = ASSET_SLOTS.includes(query.get("slot") ?? "") ? `asset:${query.get("slot")}` : "";
    if (query.has("chat")) return Response.json(await chatFile(ctx, Number(query.get("chat")), query.get("name") ?? "", req));
    const video = query.get("video") ? (call(ctx, "get_video", { id: query.get("video") }) as { id: number; project_id: number }) : null;
    const post = video || assetOf ? null : (call(ctx, "get_marketing", { id: query.get("marketing") }) as { id: number; project_id: number });
    const target_ = video ?? post ?? { id: 0, project_id: assetOf!.id };
    const name = path.basename(query.get("name") ?? "").slice(0, 200);
    const ext = path.extname(name).toLowerCase();
    if (!MEDIA_TYPES[ext]) throw new AppError(`Only images, audio and videos: ${Object.keys(MEDIA_TYPES).join(" ")}`);
    if (!req.body) throw new AppError("Empty file");
    const stored = randomBytes(16).toString("hex") + ext;
    mkdirSync(path.dirname(mediaPath(stored)), { recursive: true });
    target = mediaPath(stored);
    let size = 0;
    const limit = new Transform({
      transform(chunk, _, done) {
        size += chunk.length;
        done(size > MAX ? new AppError("The file must be under 200 MB") : null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(req.body as any), limit, createWriteStream(target));
    run("INSERT INTO attachments(project_id,video_id,marketing_id,user_id,file,name,kind,caption) VALUES(?,?,?,?,?,?,?,?)",
      target_.project_id, video?.id ?? null, post?.id ?? null, user.id, stored, name, MEDIA_TYPES[ext].split("/")[0], slot);
    return Response.json({ ok: true });
  } catch (e) {
    if (target) rmSync(target, { force: true });
    return fail(e);
  }
}
