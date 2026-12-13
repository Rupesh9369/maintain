"use client";
// One dashboard per marketing platform, and your own launch steps.
import { useEffect, useState } from "react";
import { channelsOf, platformInfo, rpc, shapeOf, slug, type Ctx, type Project } from "./api";
import { Icon, sure, Badge, upload, Progress } from "./ui";
import { DateField } from "./Views";
import { AiWrite } from "./AiWrite";
import { ModelChips, useChoice } from "./Compose";
import { Planner } from "./Marketing";

export const PlatformMark = ({ name, size = 16 }: { name: string; size?: number }) => {
  const [mark, color] = platformInfo(name);
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-[4px] bg-raised font-bold" style={{ width: size, height: size, fontSize: size * (mark.length > 1 ? 0.42 : 0.65), color }}>{mark}</span>;
};
export const platformOf = (tab: string, project: { channels: string }) => (tab.startsWith("marketing-") ? channelsOf(project).find((p) => `marketing-${slug(p)}` === tab) : undefined);

/** Uploads pictures for one post. */
async function addImages(post: number, files: FileList | File[] | null, fail: (e: Error) => void) {
  for (const file of Array.from(files ?? [])) {
    await upload(`/api/upload?marketing=${post}&name=${encodeURIComponent(file.name)}`, file).catch(fail);
  }
}

function useItems(ctx: Ctx, projectId: number) {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => { rpc("list_marketing", { project_id: projectId }).then(setItems).catch(ctx.fail); }, [projectId, ctx.version]);
  return items;
}
const posted = (i: { status: string }) => i.status === "live" || i.status === "done";

/** One box that asks the marketing AI. */
export function AskBox({ placeholder, send }: { placeholder: string; send: (text: string) => void }) {
  const [text, setText] = useState("");
  // the same choice the chat opens with
  const choice = useChoice();
  const submit = () => { if (text.trim()) { send(text.trim()); setText(""); } };
  return (
    <div className="rounded-2xl border border-line bg-raised p-3 shadow-card focus-within:border-smoke">
      <textarea className="min-h-16 w-full resize-none bg-transparent px-1 text-base text-fg outline-none" aria-label="Ask the marketing AI" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
      <div className="flex flex-wrap items-center gap-1">
        <ModelChips choice={choice} />
        <button className="ml-auto grid size-8 cursor-pointer place-items-center rounded-full bg-accent text-bg disabled:opacity-40" aria-label="Ask AI" disabled={!text.trim()} onClick={submit}><Icon name="up" /></button>
      </div>
    </div>
  );
}

const Count = ({ n, max }: { n: number; max?: number }) => <span className={`text-xs ${max && n > max ? "text-coral" : "text-ash"}`}>{max ? `${n}/${max}` : n ? `${n} characters` : ""}</span>;

function Post({ ctx, project, name, item, close }: { ctx: Ctx; project: Project; name: string; item: any; close: () => void }) {
  const shape = shapeOf(name);
  const [, , url] = platformInfo(name);
  const [draft, setDraft] = useState({ title: item.title, notes: item.notes, extra: item.extra });
  const [copied, setCopied] = useState(false);
  // show what the AI changed, unless the person is typing over it
  useEffect(() => setDraft({ title: item.title, notes: item.notes, extra: item.extra }), [item.title, item.notes, item.extra]);
  const save = (args: object) => ctx.act("save_marketing", { id: item.id, ...args }).catch(() => {});
  const field = (key: "title" | "notes" | "extra") => ({
    value: draft[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [key]: e.target.value }),
    onBlur: () => { if (draft[key] !== item[key] && (key !== "title" || draft.title.trim())) save({ [key]: draft[key] }); },
  });
  const publish = () => {
    const text = [name === "X" || name === "LinkedIn" || name === "Facebook" || name === "Instagram" ? "" : draft.title, draft.notes, /Hashtags/.test(shape.extra ?? "") ? draft.extra : ""].filter(Boolean).join("\n\n");
    navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(ctx.fail);
    if (!url) return;
    const q = encodeURIComponent;
    const sub = draft.extra.replace(/^\/?r\//, "").trim();
    const link = name === "X" ? `${url}?text=${q(text.slice(0, 280))}`
      : name === "Reddit" && /^\w+$/.test(sub) ? `https://www.reddit.com/r/${sub}/submit?title=${q(draft.title)}&text=${q(draft.notes)}`
      : name === "Email" ? `mailto:?subject=${q(draft.title)}&body=${q(draft.notes)}` : url;
    window.open(link, "_blank", "noreferrer");
  };
  return (
    <article className={`rounded-xl border bg-bg ${posted(item) ? "border-green" : "border-line"}`}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <PlatformMark name={name} />
        <Badge status={posted(item) ? "published" : item.status === "idea" ? "draft" : "planning"} />
        <select className="sel text-xs" aria-label="Stage" value={posted(item) ? "done" : item.status === "idea" ? "idea" : "planned"} onChange={(e) => save({ status: e.target.value })}>
          <option value="idea">Draft</option><option value="planned">Planning</option><option value="done">Published</option>
        </select>
        <span className="ml-auto" />
        <DateField value={item.date} label="Publish date" onChange={(date) => save({ date })} />
        <button className="iconbtn" aria-label={`Delete ${item.title}`} onClick={async () => { if (await sure(`Delete "${item.title}"?`)) ctx.act("delete_marketing", { id: item.id }).catch(() => {}); }}><Icon name="trash" /></button>
        <button className="iconbtn" aria-label="Close post" onClick={close}><Icon name="close" /></button>
      </div>
      {name === "YouTube" && (
        <div className="relative aspect-video border-b border-line bg-raised">
          {item.images[0]
            ? <img src={`/api/media/${item.images[0]}`} alt="Thumbnail" className="h-full w-full object-cover" />
            : <label className="grid h-full cursor-pointer place-items-center text-mut hover:text-fg">+ Add thumbnail (1280 × 720)
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; addImages(item.id, files, ctx.fail).then(() => ctx.act("list_workspaces", {})).catch(() => {}); }} />
              </label>}
          {item.images[0] && <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 grid h-11 w-16 -translate-1/2 place-items-center rounded-xl bg-[#f00] text-white opacity-80">▶</span>}
        </div>
      )}
      <div className="space-y-2 p-4">
        {shape.extra && <input className="sel w-full text-xs" aria-label={shape.extra} placeholder={shape.extra} {...field("extra")} />}
        <div className="flex items-baseline gap-2">
          <input className="min-w-0 flex-1 bg-transparent text-base font-semibold text-fg outline-none" aria-label={shape.title} placeholder={shape.title} {...field("title")} />
          {shape.titleMax && <Count n={draft.title.length} max={shape.titleMax} />}
        </div>
        <textarea className="min-h-36 w-full resize-y bg-transparent text-sm leading-6 outline-none" aria-label={shape.body} placeholder={`${shape.body}...`} {...field("notes")} />
        <div className="flex flex-wrap items-center gap-2">
          {item.images.map((id: number) => (
            <span key={id} className="group relative">
              <a href={`/api/media/${id}`} target="_blank" rel="noreferrer"><img src={`/api/media/${id}`} alt="" className="size-20 rounded-md border border-line object-cover" /></a>
              <button className="iconbtn absolute -top-1 -right-1 size-5 bg-raised opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Remove picture" onClick={() => ctx.act("delete_attachment", { id }).catch(() => {})}><Icon name="close" size={11} /></button>
            </span>
          ))}
          <label className="grid size-20 cursor-pointer place-items-center rounded-md border border-dashed border-line text-xs text-mut hover:border-smoke">+ Image
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; addImages(item.id, files, ctx.fail).then(() => ctx.act("list_workspaces", {})).catch(() => {}); }} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AiWrite ctx={ctx} project={project} channel={name} current={{ title: draft.title, body: draft.notes, extra: draft.extra }}
            onWrite={(w) => { const next = { title: w.title, notes: w.body, extra: w.extra }; setDraft(next); save(next); }} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
          <Count n={draft.notes.length} max={shape.bodyMax} />
          {copied && <span className="text-xs text-mut">Copied</span>}
          <input key={item.url} type="url" className="sel ml-auto min-w-0 flex-1 text-xs" aria-label="Published link" placeholder="Paste the published link" defaultValue={item.url}
            onBlur={(e) => { if (e.target.value !== item.url) save({ url: e.target.value, ...(e.target.value && { status: "done" }) }); }} />
          {!posted(item) && <button className="btn2 py-1" onClick={() => save({ status: "done" })}>Mark posted</button>}
          <button className="btn py-1" onClick={publish}>{url ? "Copy and open" : "Copy"}</button>
        </div>
      </div>
    </article>
  );
}

/** A new post: title, what it is about, pictures. Then keep it as a draft, plan it, or let the AI write it. */
function NewPost({ ctx, project, name, ask }: { ctx: Ctx; project: Project; name: string; ask: (text: string) => void }) {
  const shape = shapeOf(name);
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [extra, setExtra] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const clear = () => { setTitle(""); setAbout(""); setExtra(""); setImages([]); };
  async function save(status: string) {
    setBusy(true);
    try {
      const made = await ctx.act("save_marketing", { project_id: project.id, kind: "content", channel: name, status, title: title.trim(), notes: about, extra });
      await addImages(made.id, images, ctx.fail);
      clear();
      await ctx.act("list_workspaces", {});
    } catch {}
    setBusy(false);
  }
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-raised p-4 shadow-card focus-within:border-smoke">
      <input className="w-full bg-transparent text-base font-semibold text-fg outline-none" aria-label={shape.title} placeholder={shape.title} value={title} maxLength={shape.titleMax} onChange={(e) => setTitle(e.target.value)} />
      {shape.extra && extra && <input className="sel w-full text-xs" aria-label={shape.extra} value={extra} onChange={(e) => setExtra(e.target.value)} />}
      <textarea className="min-h-20 w-full resize-y bg-transparent outline-none" aria-label="About" placeholder="What is it about?" value={about} onChange={(e) => setAbout(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
        <AiWrite ctx={ctx} project={project} channel={name} current={{ title, body: about, extra }} onWrite={(w) => { setTitle(w.title); setAbout(w.body); setExtra(w.extra); }} />
        <label className="chipbtn cursor-pointer">+ Images<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { setImages([...images, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} /></label>
        {images.map((f, n) => <button key={n} type="button" className="chipbtn" aria-label={`Remove ${f.name}`} onClick={() => setImages(images.filter((_, k) => k !== n))}>{f.name} ✕</button>)}
        <span className="ml-auto" />
        <button className="btn2 py-1" disabled={busy || !title.trim()} onClick={() => save("idea")}>Save draft</button>
        <button className="btn2 py-1" disabled={busy || !title.trim()} onClick={() => save("planned")}>Add to planning</button>
        <button className="btn py-1" disabled={!title.trim() && !about.trim()} onClick={() => { ask(`Write a ${name} post. Title idea: ${title || "(you choose)"}. About: ${about || title}. Save it with save_marketing: kind content, channel ${name}, status planned, the full post in notes.`); clear(); }}>Write with AI</button>
      </div>
    </div>
  );
}

export function PlatformPage({ ctx, project, name, ask }: { ctx: Ctx; project: Project; name: string; ask: (text: string) => void }) {
  const items = useItems(ctx, project.id);
  const [openPost, setOpenPost] = useState(0);
  const editing = items.find((i) => i.id === openPost);
  const mine = items.filter((i) => i.kind !== "launch" && i.channel.toLowerCase() === name.toLowerCase());
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <PlatformMark name={name} size={36} />
        <div className="min-w-0 flex-1"><h2 className="text-xl font-semibold">{name}</h2><p className="text-mut">{platformInfo(name)[3]}</p></div>
        <span className="whitespace-nowrap text-xs text-mut">{mine.filter(posted).length} published · {mine.filter((i) => !posted(i)).length} to go</span>
      </div>
      <NewPost ctx={ctx} project={project} name={name} ask={ask} />
      {editing && <Post key={editing.id} ctx={ctx} project={project} name={name} item={editing} close={() => setOpenPost(0)} />}
      <Planner ctx={ctx} project={project} ask={ask} channel={name} show={() => {}} onOpen={setOpenPost} />
    </div>
  );
}

