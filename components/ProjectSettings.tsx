"use client";
import { useState } from "react";
import { CATEGORY, ICONS, PRIORITY, PROJECT_STATUS, type Ctx, type Project } from "./api";
import { FolderField } from "./FolderField";
import { Mark } from "./ui";
import { ConnectButton } from "./Work";

/** A picked picture becomes a small square PNG, so it can be stored with the project. */
async function toIcon(file: File) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 64, 64);
  return canvas.toDataURL("image/png");
}

export function ProjectSettings({ ctx, project: p, tab, notify, removed }: { ctx: Ctx; project: Project; tab: string; notify: (m: string) => void; removed: () => void }) {
  const [busy, setBusy] = useState(false);
  const save = (patch: object, message = "Saved") => ctx.act("update_project", { id: p.id, ...patch }).then(() => notify(message)).catch(() => {});
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    save(Object.fromEntries(new FormData(e.currentTarget))).finally(() => setBusy(false));
  };
  const field = (label: string, control: React.ReactNode) => <label className="block text-mut">{label}<span className="mt-1 block text-fg">{control}</span></label>;

  return (
    <div className="max-w-2xl space-y-5 p-6">
      {tab === "general" && (
        <>
          <section className="space-y-2">
            <p className="text-mut">Icon</p>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-2 grid size-12 place-items-center rounded-xl border border-line bg-bg text-2xl"><Mark icon={p.icon} size={28} /></span>
              {ICONS.map((i) => (
                <button type="button" key={i} aria-label={i || "Default icon"} aria-pressed={p.icon === i} onClick={() => save({ icon: i })}
                  className="grid size-8 cursor-pointer place-items-center rounded-md border border-line text-base aria-pressed:border-accent">{i || "▢"}</button>
              ))}
              <label className="btn2 cursor-pointer py-1">Upload image<input type="file" accept="image/*" className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) toIcon(f).then((icon) => save({ icon })).catch(() => ctx.fail(new Error("That file is not an image"))); }} /></label>
            </div>
          </section>
          <form key={`${p.id}-general`} className="space-y-3" onSubmit={submit}>
            {field("Name", <input name="name" className="input" defaultValue={p.name} required />)}
            {field("Category (set when the project was created)", <input className="input opacity-60" value={CATEGORY[p.category]} disabled />)}
            {field("Summary", <input name="summary" className="input" defaultValue={p.summary} />)}
            {field("Description", <textarea name="description" className="input min-h-28" defaultValue={p.description} />)}
            {p.category === "youtube" && ([["channel_url", "Channel link"], ["niche", "Niche"], ["audience", "Audience"], ["cadence", "Upload schedule"]] as const).map(([key, label]) => (
              <div key={key}>{field(label, <input name={key} className="input" defaultValue={p[key]} />)}</div>
            ))}
            <div className="text-mut">Folder on this computer<div className="mt-1 text-fg"><FolderField key={p.folder} defaultValue={p.folder} /></div></div>
            <button className="btn" disabled={busy}>Save</button>
          </form>
        </>
      )}
      {tab === "status" && (
        <form key={`${p.id}-status`} className="space-y-3" onSubmit={submit}>
          {field("Status", <select name="status" className="input" defaultValue={p.status}>{Object.entries(PROJECT_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
          {field("Priority", <select name="priority" className="input" defaultValue={p.priority}>{PRIORITY.map((l, i) => <option key={l} value={i}>{l}</option>)}</select>)}
          {field("Lead", <select name="lead_id" className="input" defaultValue={p.lead_id ?? ""}><option value="">No lead</option>{ctx.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>)}
          {field("Start date", <input type="date" name="start" className="input" defaultValue={p.start} />)}
          {field("Target date", <input type="date" name="target" className="input" defaultValue={p.target} />)}
          {field("Labels", <input name="labels" className="input" defaultValue={p.labels} />)}
          <button className="btn" disabled={busy}>Save</button>
        </form>
      )}
      {tab === "ai" && (
        <section className="space-y-2">
          <p className="text-mut">{p.connected ? "An AI has connected to this project. Copy a new prompt to connect another one." : "No outside AI has connected yet."}</p>
          <ConnectButton ctx={ctx} project={p} notify={notify} />
        </section>
      )}
      {tab === "danger" && (
        <section className="space-y-2">
          <p className="text-mut">Deletes the project and all its issues from this app. Files in the folder are not deleted.</p>
          <button type="button" className="btn2 text-coral" onClick={() => {
            if (prompt(`Type "${p.name}" to confirm deleting it.`) === p.name) ctx.act("delete_project", { id: p.id }).then(removed).catch(() => {});
          }}>Delete project</button>
        </section>
      )}
    </div>
  );
}
