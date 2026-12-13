import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { AppError } from "@/lib/auth";
import { call } from "@/lib/core";
import { fail, sessionUser } from "@/lib/http";
import { MEDIA_TYPES, mediaPath } from "@/lib/media";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await sessionUser();
    if (!user) throw new AppError("Please log in", 401);
    // checks the caller belongs to the workspace
    const { file } = call({ user, source: "ui" }, "get_attachment", { id: (await params).id }) as { file: string };
    const full = mediaPath(file);
    const size = statSync(full).size;
    // videos need byte ranges to play and seek
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    let start = 0, end = size - 1;
    if (range && (range[1] || range[2])) {
      if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(Number(range[2]), end); }
      else start = Math.max(0, size - Number(range[2]));
    }
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    return new Response(Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream, {
      status: range ? 206 : 200,
      headers: {
        "content-type": MEDIA_TYPES[path.extname(file)] ?? "application/octet-stream",
        "content-length": String(end - start + 1),
        "accept-ranges": "bytes",
        "x-content-type-options": "nosniff",
        "cache-control": "private, max-age=3600",
        ...(range && { "content-range": `bytes ${start}-${end}/${size}` }),
      },
    });
  } catch (e) {
    return fail(e);
  }
}
