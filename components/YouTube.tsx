"use client";
import { useEffect, useState } from "react";
import { rpc, shortDate, STAGE, type Ctx, type Project } from "./api";
import { Empty, Icon, Mark, sure } from "./ui";

export type Video = {
  id: number; title: string; format: string; stage: string; publish_date: string; url: string; tags: string;
  views: number | null; likes: number | null; previous: number | null; thumbnail: number | null;
};
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("en-US"));
const iso = (d: Date) => d.toLocaleDateString("en-CA");
const gain = (v: Video) => (v.views !== null && v.previous !== null ? v.views - v.previous : null);

function useVideos(ctx: Ctx, projectId: number) {
  const [videos, setVideos] = useState<Video[] | null>(null);
  useEffect(() => { rpc<Video[]>("list_videos", { project_id: projectId }).then(setVideos).catch(ctx.fail); }, [projectId, ctx.version]);
  return videos;
}

const drag = (id: number) => ({ draggable: true, onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("text/video", String(id)) });
const drop = (ctx: Ctx, patch: object) => ({
  onDragOver: (e: React.DragEvent) => e.preventDefault(),
  onDrop: (e: React.DragEvent) => {
    e.preventDefault();
    const id = Number(e.dataTransfer.getData("text/video"));
    if (id) ctx.act("save_video", { id, ...patch }).catch(() => {});
  },
});

const Card = ({ v, open }: { v: Video; open: (id: number) => void }) => (
  <button {...drag(v.id)} onClick={() => open(v.id)} className="card w-full shrink-0 cursor-grab overflow-hidden text-left hover:border-smoke">
    {v.thumbnail && <img src={`/api/media/${v.thumbnail}`} alt="" className="aspect-video w-full object-cover" />}
    <span className="block p-2">
      <span className="line-clamp-2 text-fg">{v.title}</span>
      <span className="mt-1 flex gap-1">
        {v.format === "short" && <span className="pill bg-coral/15 text-coral">Short</span>}
        {v.publish_date && <span className="pill">{shortDate(v.publish_date)}</span>}
        {v.views !== null && <span className="pill">{fmt(v.views)} views</span>}
      </span>
    </span>
  </button>
);

/** Board of production stages. Drag a video to move it along. */
function Pipeline({ ctx, videos, open }: { ctx: Ctx; videos: Video[]; open: (id: number) => void }) {
  return (
    <div className="flex h-full gap-3 overflow-x-auto p-3">
      {Object.entries(STAGE).map(([stage, label]) => {
        const rows = videos.filter((v) => v.stage === stage);
        return (
          <section key={stage} {...drop(ctx, { stage })} className="flex w-56 shrink-0 flex-col gap-2 overflow-y-auto rounded-xl border border-line bg-bg p-2">
            <h3 className="flex justify-between px-1 font-medium">{label} <span className="text-mut">{rows.length}</span></h3>
            {rows.slice(0, 100).map((v) => <Card key={v.id} v={v} open={open} />)}
            {rows.length > 100 && <p className="px-1 text-xs text-mut">{rows.length - 100} more in Ideas</p>}
          </section>
        );
      })}
    </div>
  );
}

function AddIdeas({ ctx, projectId, format }: { ctx: Ctx; projectId: number; format: string }) {
  const [text, setText] = useState("");
  return (
    <form className="space-y-2" onSubmit={(e) => {
      e.preventDefault();
      ctx.act("add_ideas", { project_id: projectId, titles: text, format }).then(() => setText("")).catch(() => {});
    }}>
      <textarea className="input min-h-20" aria-label="New ideas" placeholder={`Write ${format === "short" ? "Short" : "video"} ideas, one per line. You can paste hundreds.`} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn" disabled={!text.trim()}>Add ideas</button>
    </form>
  );
}

function Ideas({ ctx, project, videos, open, format }: { ctx: Ctx; project: Project; videos: Video[]; open: (id: number) => void; format: string }) {
  const [query, setQuery] = useState("");
  const rows = videos.filter((v) => v.stage === "idea" && v.format === format && v.title.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="mx-auto max-w-3xl space-y-3 p-6">
      <AddIdeas ctx={ctx} projectId={project.id} format={format} />
      <input className="input" placeholder={`Search ${rows.length} ideas`} aria-label="Search ideas" value={query} onChange={(e) => setQuery(e.target.value)} />
      {rows.map((v) => (
        <div key={v.id} className="group flex items-center gap-2 border-b border-line py-1">
          <button className="min-w-0 flex-1 cursor-pointer truncate text-left text-fg" onClick={() => open(v.id)}>{v.title}</button>
          <button className="btn2 py-0 text-xs opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => ctx.act("save_video", { id: v.id, stage: "planning" }).catch(() => {})}>Start planning</button>
          <button className="iconbtn opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Delete ${v.title}`}
            onClick={async () => { if (await sure(`Delete the idea "${v.title}"?`)) ctx.act("delete_video", { id: v.id }).catch(() => {}); }}><Icon name="trash" /></button>
        </div>
      ))}
    </div>
  );
}

/** Week or month by publish date. Drag videos onto days. */
function Schedule({ ctx, videos, open }: { ctx: Ctx; videos: Video[]; open: (id: number) => void }) {
  const [week, setWeek] = useState(false);
  const [anchor, setAnchor] = useState(() => new Date());
  const monday = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  const first = week ? monday(anchor) : monday(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  const days = Array.from({ length: week ? 7 : 42 }, (_, n) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + n));
  const move = (n: number) => setAnchor(week ? new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1));
  const chip = (v: Video) => (
    <button key={v.id} {...drag(v.id)} onClick={() => open(v.id)} className={`block w-full cursor-pointer truncate rounded-[4px] border border-line px-1 text-left text-xs ${v.stage === "published" ? "bg-green/15 text-green" : "bg-raised"}`}>
      {v.format === "short" ? "⚡ " : ""}{v.title}
    </button>
  );
  return (
    <div className="flex h-full min-h-[30rem]">
      <div className="flex min-w-0 flex-1 flex-col p-2">
        <div className="mb-2 flex items-center gap-2">
          <button className="btn2 py-0.5" aria-label="Previous" onClick={() => move(-1)}>‹</button>
          <span className="w-44 text-center font-medium text-fg">{week ? `Week of ${shortDate(iso(first))}` : anchor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
          <button className="btn2 py-0.5" aria-label="Next" onClick={() => move(1)}>›</button>
          <button className={`chip ml-auto ${week ? "" : "chip-on"}`} onClick={() => setWeek(false)}>Month</button>
          <button className={`chip ${week ? "chip-on" : ""}`} onClick={() => setWeek(true)}>Week</button>
        </div>
        <div className="grid grid-cols-7 text-xs text-mut">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="px-1">{d}</span>)}</div>
        <div className={`grid flex-1 grid-cols-7 gap-px bg-line ${week ? "" : "grid-rows-6"}`}>
          {days.map((d) => (
            <div key={iso(d)} {...drop(ctx, { publish_date: iso(d) })} className="min-h-0 space-y-0.5 overflow-y-auto bg-panel p-1">
              <span className={`text-xs ${iso(d) === iso(new Date()) ? "rounded-full bg-accent px-1.5 text-bg" : "text-mut"}`}>{d.getDate()}</span>
              {videos.filter((v) => v.publish_date === iso(d)).map(chip)}
            </div>
          ))}
        </div>
      </div>
      <aside {...drop(ctx, { publish_date: "" })} className="w-48 shrink-0 space-y-1 overflow-y-auto border-l border-line p-2">
        <p className="text-xs text-mut">Not scheduled (drag to a day)</p>
        {videos.filter((v) => !v.publish_date && v.stage !== "idea" && v.stage !== "published").map(chip)}
      </aside>
    </div>
  );
}

function Analytics({ ctx, project, videos, open }: { ctx: Ctx; project: Project; videos: Video[]; open: (id: number) => void }) {
  const [history, setHistory] = useState<{ date: string; views: number }[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => { rpc("view_history", { project_id: project.id }).then(setHistory).catch(ctx.fail); }, [project.id, ctx.version]);
  const tracked = videos.filter((v) => v.views !== null).sort((a, b) => b.views! - a.views!);
  const top = Math.max(1, ...history.map((h) => h.views));
  const refresh = () => {
    setStatus("Reading YouTube...");
    ctx.act("refresh_views", { project_id: project.id })
      .then((r) => setStatus(r.checked ? `Updated ${r.updated} of ${r.checked} videos${r.updated < r.checked ? ". Enter the others by hand." : ""}` : "Add a YouTube link to a video first."))
      .catch(() => setStatus(""));
  };
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <button className="btn" onClick={refresh}>Update views now</button>
        <span className="text-mut" aria-live="polite">{status || "Views are also read once a day while the app is running."}</span>
      </div>
      <h3 className="text-xs font-medium text-mut">Total views by day</h3>
      {!history.length ? <p className="text-mut">No numbers yet.</p> : (
        <div className="flex h-32 items-end gap-1 rounded-xl border border-line bg-bg p-3">
          {[...history].reverse().map((h) => <div key={h.date} title={`${h.date}: ${fmt(h.views)}`} className="min-w-1 flex-1 rounded-t bg-accent" style={{ height: `${(h.views / top) * 100}%` }} />)}
        </div>
      )}
      <table className="w-full text-left">
        <thead className="text-xs text-mut"><tr>{["Video", "Views", "Since last check", "Likes"].map((h) => <th key={h} className="py-1 font-normal">{h}</th>)}</tr></thead>
        <tbody>
          {tracked.map((v) => (
            <tr key={v.id} className="border-t border-line">
              <td className="max-w-0 py-1 pr-3"><button className="block w-full cursor-pointer truncate text-left text-fg" onClick={() => open(v.id)}>{v.title}</button></td>
              <td>{fmt(v.views)}</td><td className="text-green">{gain(v) === null ? "—" : `+${fmt(gain(v))}`}</td><td>{fmt(v.likes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Home({ videos, open, goto }: { videos: Video[]; open: (id: number) => void; goto: (tab: string) => void }) {
  const today = iso(new Date()), week = iso(new Date(Date.now() + 7 * 864e5));
  const upcoming = videos.filter((v) => v.publish_date >= today && v.stage !== "published");
  const stats: [string, string, string][] = [
    ["Ideas", fmt(videos.filter((v) => v.stage === "idea").length), "ideas"],
    ["In production", fmt(videos.filter((v) => !["idea", "scheduled", "published"].includes(v.stage)).length), "pipeline"],
    ["This week", fmt(upcoming.filter((v) => v.publish_date <= week).length), "schedule"],
    ["Published", fmt(videos.filter((v) => v.stage === "published").length), "analytics"],
    ["Total views", fmt(videos.reduce((n, v) => n + (v.views ?? 0), 0)), "analytics"],
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map(([label, n, tab]) => (
          <button key={label} onClick={() => goto(tab)} className="cursor-pointer rounded-xl border border-line bg-bg p-4 text-left hover:border-smoke">
            <div className="text-2xl font-medium text-fg">{n}</div><div className="text-xs text-mut">{label}</div>
          </button>
        ))}
      </div>
      <h3 className="text-xs font-medium text-mut">Upcoming</h3>
      {!upcoming.length && <p className="text-mut">Nothing scheduled. Set a publish date on a video.</p>}
      {upcoming.slice(0, 8).map((v) => (
        <button key={v.id} className="nav py-1.5" onClick={() => open(v.id)}>
          <span className="truncate text-fg">{v.format === "short" ? "⚡ " : ""}{v.title}</span>
          <span className="text-xs text-mut">{STAGE[v.stage]} · {shortDate(v.publish_date)}</span>
        </button>
      ))}
    </div>
  );
}

function VideoPanel({ ctx, id, close }: { ctx: Ctx; id: number; close: () => void }) {
  const [v, setVideo] = useState<any>(null);
  const [uploading, setUploading] = useState("");
  useEffect(() => { rpc("get_video", { id }).then(setVideo).catch(ctx.fail); }, [id, ctx.version]);
  if (!v || v.id !== id) return null;
  const save = (patch: object) => ctx.act("save_video", { id, ...patch }).catch(() => {});
  const blur = (field: string) => (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { if (e.target.value !== v[field]) save({ [field]: e.target.value }); };

  async function upload(files: FileList | null) {
    for (const file of Array.from(files ?? [])) {
      setUploading(`Uploading ${file.name}...`);
      const r = await fetch(`/api/upload?video=${id}&name=${encodeURIComponent(file.name)}`, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: file });
      if (!r.ok) ctx.fail(new Error((await r.json().catch(() => null))?.error ?? "Upload failed"));
    }
    setUploading("");
    ctx.act("list_workspaces", {}).catch(() => {});
  }
  const area = (field: string, label: string, height = "min-h-20") => (
    <label className="block text-xs text-mut">{label}<textarea key={`${id}-${field}-${v[field]}`} className={`input mt-1 text-sm text-mist ${height}`} defaultValue={v[field]} onBlur={blur(field)} /></label>
  );
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label={v.title} className="max-h-[85vh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-xl border border-line bg-panel p-6">
        <div className="flex gap-2">
          <input key={`${id}-title-${v.title}`} className="min-w-0 flex-1 bg-transparent text-xl font-semibold text-fg outline-none" aria-label="Title" defaultValue={v.title} onBlur={blur("title")} />
          <button className="iconbtn" aria-label="Delete video" onClick={async () => { if (await sure(`Delete "${v.title}" and its files?`)) ctx.act("delete_video", { id }).then(close).catch(() => {}); }}><Icon name="trash" /></button>
          <button className="iconbtn" aria-label="Close" onClick={close}><Icon name="close" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="sel" aria-label="Stage" value={v.stage} onChange={(e) => save({ stage: e.target.value })}>{Object.entries(STAGE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className="sel" aria-label="Format" value={v.format} onChange={(e) => save({ format: e.target.value })}><option value="long">Long video</option><option value="short">Short</option></select>
          <label className="flex items-center gap-1 text-xs text-mut">Publish date<input type="date" className="sel" value={v.publish_date} onChange={(e) => save({ publish_date: e.target.value })} /></label>
        </div>
        {area("notes", "Idea and planning")}
        {area("script", "Script", "min-h-48")}

        <div className="space-y-2 rounded-xl border border-line bg-bg p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-mut">Thumbnails, voice over, audio and video files (up to 200 MB each)</span>
            <label className="btn2 cursor-pointer py-1">Upload<input type="file" multiple className="sr-only" accept="image/*,audio/*,video/*" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} /></label>
          </div>
          {uploading && <p className="animate-pulse text-mut">{uploading}</p>}
          <div className="grid grid-cols-2 gap-2">
            {v.files.map((f: any) => (
              <figure key={f.id} className="rounded-md border border-line p-1">
                {f.kind === "image" ? <img src={`/api/media/${f.id}`} alt={f.name} className="aspect-video w-full object-contain" />
                  : f.kind === "audio" ? <audio controls className="w-full" src={`/api/media/${f.id}`} />
                  : <video controls preload="metadata" className="aspect-video w-full" src={`/api/media/${f.id}`} />}
                <figcaption className="flex items-center gap-1 text-xs text-mut">
                  <span className="min-w-0 flex-1 truncate">{f.caption || f.name}</span>
                  <button className="iconbtn size-5" aria-label={`Delete ${f.name}`} onClick={async () => { if (await sure(`Delete ${f.name}?`)) ctx.act("delete_attachment", { id: f.id }).catch(() => {}); }}><Icon name="close" /></button>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>

        {area("description", "YouTube description")}
        <label className="block text-xs text-mut">Tags<input key={`${id}-tags-${v.tags}`} className="input mt-1 text-mist" defaultValue={v.tags} onBlur={blur("tags")} /></label>
        <label className="block text-xs text-mut">YouTube link (after uploading)<input key={`${id}-url-${v.url}`} className="input mt-1 text-mist" placeholder="https://youtu.be/..." defaultValue={v.url} onBlur={blur("url")} /></label>

        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          ctx.act("log_views", { video_id: id, ...Object.fromEntries(new FormData(form)) }).then(() => form.reset()).catch(() => {});
        }}>
          <span className="text-xs text-mut">Add numbers by hand</span>
          <input type="date" name="date" className="sel" aria-label="Date" />
          <input type="number" min="0" name="views" required className="sel w-28" placeholder="Views" aria-label="Views" />
          <input type="number" min="0" name="likes" className="sel w-24" placeholder="Likes" aria-label="Likes" />
          <button className="btn2 py-1">Save</button>
        </form>
        {v.stats.slice(0, 7).map((s: any) => <p key={s.date} className="text-xs text-mut">{s.date}: {fmt(s.views)} views{s.likes !== null ? ` · ${fmt(s.likes)} likes` : ""}</p>)}
      </div>
    </div>
  );
}

/** Every YouTube page of a project. `tab` picks which. */
export function YouTube({ ctx, project, tab, goto }: { ctx: Ctx; project: Project; tab: string; goto: (tab: string) => void }) {
  const videos = useVideos(ctx, project.id);
  const [openId, setOpenId] = useState(0);
  if (!videos) return <p className="p-6 text-mut">Loading videos...</p>;
  const newVideo = (format: string) => ctx.act("save_video", { project_id: project.id, title: "Untitled", format }).then((r) => setOpenId(r.id)).catch(() => {});
  return (
    <>
      {tab === "overview" && <div className="px-6 pb-6">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 text-2xl font-semibold"><Mark icon={project.icon} size={24} />{project.name}</h2>
          <p className="text-mut">{[project.niche, project.audience && `for ${project.audience}`, project.cadence].filter(Boolean).join(" · ") || project.summary}</p>
          {project.channel_url && <a className="text-accent underline" href={project.channel_url} target="_blank" rel="noreferrer">{project.channel_url}</a>}
        </div><Home videos={videos} open={setOpenId} goto={goto} /></div>}
      {tab === "pipeline" && (videos.length ? <Pipeline ctx={ctx} videos={videos} open={setOpenId} /> : <Empty kind="videos" text="No videos yet" action="New video" onAction={() => newVideo("long")} />)}
      {tab === "ideas" && <Ideas ctx={ctx} project={project} videos={videos} open={setOpenId} format="long" />}
      {tab === "shorts" && (
        <>
          <div className="mx-auto max-w-3xl px-6 pt-4"><button className="btn2" onClick={() => newVideo("short")}>New Short</button></div>
          {videos.some((v) => v.format === "short" && v.stage !== "idea") && <div className="h-96"><Pipeline ctx={ctx} videos={videos.filter((v) => v.format === "short" && v.stage !== "idea")} open={setOpenId} /></div>}
          <Ideas ctx={ctx} project={project} videos={videos} open={setOpenId} format="short" />
        </>
      )}
      {tab === "schedule" && <Schedule ctx={ctx} videos={videos} open={setOpenId} />}
      {tab === "analytics" && <Analytics ctx={ctx} project={project} videos={videos} open={setOpenId} />}
      {openId > 0 && <VideoPanel ctx={ctx} id={openId} close={() => setOpenId(0)} />}
    </>
  );
}
