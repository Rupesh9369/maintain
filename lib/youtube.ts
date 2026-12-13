// YouTube projects: videos, their production stage, and daily view counts.
import { all, get, run } from "./db.ts";

export const STAGES = ["idea", "planning", "script", "voiceover", "shooting", "editing", "thumbnail", "scheduled", "published"];
export const FORMATS = ["long", "short"];

/** The 11-character id from any normal YouTube link, or "" if it is not one. */
export function videoId(url: string) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1)
      : host === "youtube.com" ? (u.searchParams.get("v") ?? /^\/(shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[2] ?? "")
      : "";
    return /^[\w-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

export const today = () => new Date().toLocaleDateString("en-CA");

export function recordViews(video: number, views: number, likes: number | null, date = today()) {
  run(`INSERT INTO video_stats(video_id,date,views,likes) VALUES(?,?,?,?)
    ON CONFLICT(video_id,date) DO UPDATE SET views=excluded.views, likes=coalesce(excluded.likes, likes)`, video, date, views, likes);
}

export const parseViews = (html: string) => {
  const m = /"viewCount":"(\d+)"/.exec(html);
  return m ? Number(m[1]) : null;
};

/** Reads the public view count. Only ever requests youtube.com, built from the checked id. */
export async function fetchViews(url: string) {
  const id = videoId(url);
  if (!id) return null;
  try {
    const r = await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { "accept-language": "en-US", cookie: "SOCS=CAI" }, signal: AbortSignal.timeout(20_000) });
    return r.ok ? parseViews(await r.text()) : null;
  } catch {
    return null;
  }
}

/** Updates videos that have no number for today (all of them when forced). Returns how many worked. */
export async function trackViews(projectId?: number, force = false) {
  const rows = all<{ id: number; url: string }>(`SELECT v.id, v.url FROM videos v WHERE v.url<>'' AND (? IS NULL OR v.project_id=?)
    ${force ? "" : "AND NOT EXISTS (SELECT 1 FROM video_stats s WHERE s.video_id=v.id AND s.date=?)"} LIMIT 200`,
    projectId ?? null, projectId ?? null, ...(force ? [] : [today()]));
  let updated = 0;
  for (const v of rows) {
    const views = await fetchViews(v.url);
    // the video may have been deleted while we were waiting
    if (views !== null && get("SELECT 1 FROM videos WHERE id=?", v.id)) {
      recordViews(v.id, views, null);
      updated++;
    }
  }
  return { updated, checked: rows.length };
}

// ponytail: tracks only while the app is running; a missed day stays empty
const g = globalThis as unknown as { _tracker?: boolean };
export function startTracker() {
  if (g._tracker || process.env.NO_TRACKER) return;
  g._tracker = true;
  const tick = () => trackViews().catch((e) => console.error("view tracking:", e.message));
  setTimeout(tick, 10_000).unref?.();
  setInterval(tick, 3600_000).unref?.();
}
