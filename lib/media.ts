// Images and videos an AI attaches to show its work. Copied out of the project folder into data/media.
import { copyFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { DATA_DIR } from "./db.ts";
import { AppError } from "./auth.ts";
import { inside } from "./files.ts";

// no SVG or HTML: they can run script in the browser
export const MEDIA_TYPES: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".ogg": "audio/ogg",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
};
export const MAX = 200 * 1024 * 1024;
export const mediaPath = (file: string) => path.join(/*turbopackIgnore: true*/ DATA_DIR, "media", path.basename(file));

export function storeMedia(folder: string, file: string) {
  const full = inside(folder, file);
  const ext = path.extname(full).toLowerCase();
  const type = MEDIA_TYPES[ext];
  if (!type) throw new AppError(`Only images, audio and videos: ${Object.keys(MEDIA_TYPES).join(" ")}`);
  const info = statSync(full);
  if (!info.isFile() || info.size > MAX) throw new AppError("The file must be under 200 MB");
  const stored = randomBytes(16).toString("hex") + ext;
  mkdirSync(path.dirname(mediaPath(stored)), { recursive: true });
  copyFileSync(full, mediaPath(stored));
  return { file: stored, name: path.basename(full), kind: type.split("/")[0] };
}

export const removeMedia = (file: string) => rmSync(mediaPath(file), { force: true });
