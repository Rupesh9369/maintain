"use client";
import { useEffect, useState } from "react";
import { rpc, shortDate, type Ctx, type Issue, type Project } from "./api";
import { Badge, Empty, Icon, Picker, Progress, StatusIcon, sure } from "./ui";
import { DateField } from "./Views";

function useRows(action: string, projectId: number, ctx: Ctx) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { rpc(action, { project_id: projectId }).then(setRows).catch(ctx.fail); }, [projectId, ctx.version]);
  return rows;
}
const RELEASE: Record<string, string> = { planned: "Planned", in_progress: "In progress", released: "Released" };

const Tasks = ({ ctx, rows, field, value, issues, open }: { ctx: Ctx; rows: Issue[]; field: "release" | "sprint"; value: string; issues: Issue[]; open: (id: number) => void }) => {
  const set = (id: number, v: string) => ctx.act("update_issue", { id, [field]: v }).catch(() => {});
  return (
    <>
      {rows.map((i) => (
        <div key={i.id} data-issue={i.id} className="group flex items-center gap-1">
          <button className="nav" onClick={() => open(i.id)}>
            <span className="flex min-w-0 items-center gap-2"><StatusIcon status={i.status} /><span className="font-mono text-xs text-mut">{i.ref}</span><span className="truncate">{i.title}</span></span>
          </button>
          <button className="iconbtn size-6 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Remove ${i.ref} from ${value}`} onClick={() => set(i.id, "")}><Icon name="close" /></button>
        </div>
      ))}
      <Picker title="Add task" options={issues.filter((i) => i[field] !== value && !["done", "canceled", "duplicate"].includes(i.status)).map((i) => [i.id, `${i.ref} ${i.title}`])}
        onPick={(id) => set(Number(id), value)} trigger={<><Icon name="plus" />Add task</>} />
    </>
  );
};

type PageProps = { ctx: Ctx; project: Project; issues: Issue[]; open: (id: number) => void; ask: (text: string) => void };

export function Releases({ ctx, project, issues, open, ask }: PageProps) {
  const releases = useRows("list_releases", project.id, ctx);
  const save = (args: object) => ctx.act("save_release", args).catch(() => {});
  return (
    <div className="mx-auto max-w-3xl space-y-3 p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-mut">Plan versions and the tasks that ship in each.</p>
        <button className="chipbtn" onClick={() => ask("Plan the next release of this project: create the release with save_release, put the right open tasks in it with update_issue, and write its release notes.")}><Icon name="bolt" />Plan with AI</button>
      </div>
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        ctx.act("save_release", { project_id: project.id, ...Object.fromEntries(new FormData(form)) }).then(() => form.reset()).catch(() => {});
      }}>
        <input name="name" required className="input" placeholder="Version, e.g. v1.0" aria-label="Release name" />
        <DateField name="date" label="Release date" />
        <button className="btn shrink-0">Add release</button>
      </form>
      {!releases.length && <Empty small kind="upcoming" text="No releases yet" hint="Add a version above, or plan one with AI." />}
      {releases.map((r) => (
        <article key={r.id} className="space-y-3 rounded-2xl border border-line bg-bg p-4 shadow-card hover:border-smoke">
          <div className="flex items-center gap-2">
            <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-violet/20 text-violet"><Icon name="play" /></span>
            <span className="min-w-0 truncate text-base font-semibold text-fg">{r.name}</span>
            <Badge status={r.status === "released" ? "published" : r.status === "in_progress" ? "in progress" : "planning"} />
            <span className="ml-auto" />
            <DateField value={r.date} label="Set date" onChange={(date) => save({ id: r.id, date })} />
            <select className="sel" aria-label={`Status of ${r.name}`} value={r.status} onChange={(e) => save({ id: r.id, status: e.target.value })}>
              {Object.entries(RELEASE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button className="iconbtn" aria-label={`Delete release ${r.name}`} onClick={async () => { if (await sure(`Delete release ${r.name}? Its issues stay.`)) ctx.act("delete_release", { id: r.id }).catch(() => {}); }}><Icon name="close" /></button>
          </div>
          <Progress label={`${r.done} of ${r.total} tasks done`} value={r.done} max={r.total} />
          <button className="chipbtn" onClick={() => ask(`Look after release ${r.name} (id ${r.id}): check its tasks, update its status with save_release, move tasks in or out with update_issue, and write its release notes.`)}><Icon name="bolt" />Let AI manage</button>
          <Tasks ctx={ctx} rows={issues.filter((i) => i.release === r.name)} field="release" value={r.name} issues={issues} open={open} />
          <textarea key={r.notes} className="input min-h-16" aria-label="Release notes" placeholder="Release notes..." defaultValue={r.notes}
            onBlur={(e) => { if (e.target.value !== r.notes) save({ id: r.id, notes: e.target.value }); }} />
        </article>
      ))}
    </div>
  );
}

export function Sprints({ ctx, issues, open, ask }: PageProps) {
  const [name, setName] = useState("");
  const names = [...new Set(issues.map((i) => i.sprint).filter(Boolean))].sort().reverse();
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <input className="sel w-48" placeholder="New sprint name" aria-label="New sprint name" value={name} onChange={(e) => setName(e.target.value)} />
        {name.trim() && <Picker title="First task" options={issues.map((i) => [i.id, `${i.ref} ${i.title}`])}
          onPick={(id) => ctx.act("update_issue", { id, sprint: name.trim() }).then(() => setName("")).catch(() => {})} trigger={<><Icon name="plus" />Start with a task</>} />}
        <button className="chipbtn ml-auto" onClick={() => ask("Plan the next two week sprint for this project: pick the most important open tasks and set their sprint field with update_issue.")}><Icon name="bolt" />Plan with AI</button>
      </div>
      {!names.length && <Empty small kind="upcoming" text="No sprints yet" hint="Name one above, or plan it with AI." />}
      {names.map((sprint) => {
        const rows = issues.filter((i) => i.sprint === sprint);
        const done = rows.filter((i) => i.status === "done").length;
        return (
          <section key={sprint} className="space-y-1 rounded-xl border border-line bg-bg p-4">
            <h3 className="font-medium">{sprint}</h3>
            <Progress label={`${done} of ${rows.length} tasks done`} value={done} max={rows.length} />
            <Tasks ctx={ctx} rows={rows} field="sprint" value={sprint} issues={issues} open={open} />
          </section>
        );
      })}
    </div>
  );
}

export function MediaGrid({ ctx, items, open }: { ctx: Ctx; items: any[]; open?: (id: number) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
      {items.map((m) => (
        <figure key={m.id} className="overflow-hidden rounded-xl border border-line bg-bg">
          {m.kind === "audio" ? <audio controls className="w-full p-2" src={`/api/media/${m.id}`} />
            : m.kind === "video"
            ? <video className="aspect-video w-full bg-black" controls preload="metadata" src={`/api/media/${m.id}`} />
            : <a href={`/api/media/${m.id}`} target="_blank" rel="noreferrer"><img className="aspect-video w-full bg-black object-contain" src={`/api/media/${m.id}`} alt={m.caption || m.name} /></a>}
          <figcaption className="flex items-center gap-2 p-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-fg">{m.caption || m.name}</span>
              {m.ref && open && <button className="cursor-pointer font-mono text-xs text-mut hover:text-fg" onClick={() => open(m.issue_id)}>{m.ref}</button>}
            </span>
            <button className="iconbtn" aria-label={`Delete ${m.name}`} onClick={async () => { if (await sure(`Delete ${m.name} from the app?`)) ctx.act("delete_attachment", { id: m.id }).catch(() => {}); }}><Icon name="trash" /></button>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function Media({ ctx, project, open }: { ctx: Ctx; project: Project; open: (id: number) => void }) {
  const items = useRows("list_attachments", project.id, ctx);
  return (
    <div className="space-y-3 p-6">
      {!items.length && <p className="text-mut">No images or videos yet. Connect your AI, then ask it to attach a preview or screenshot from the project folder.</p>}
      <MediaGrid ctx={ctx} items={items} open={open} />
    </div>
  );
}
