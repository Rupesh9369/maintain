"use client";
import { useEffect, useState } from "react";
import { HEALTH, ICONS, PRIORITY, PROJECT_STATUS, rpc, shortDate, type Ctx, type Project } from "./api";
import { Avatar, Mark, StatusIcon, Icon, memberOptions, Picker, PriorityIcon, priorityOptions, type Option } from "./ui";

const projectStatusOptions: Option[] = Object.entries(PROJECT_STATUS);
const percent = (p: Project) => (p.total ? Math.round((p.done / p.total) * 100) : 0);

/** Everything about the project at a glance; each tile opens its page. */
function Summary({ ctx, project, goto }: { ctx: Ctx; project: Project; goto: (tab: string) => void }) {
  const [s, setSummary] = useState<any>(null);
  useEffect(() => { rpc("project_summary", { project_id: project.id }).then(setSummary).catch(ctx.fail); }, [project.id, ctx.version]);
  if (!s) return null;
  const count = (want: (r: { type: string; status: string }) => boolean) => s.issues.filter(want).reduce((n: number, r: any) => n + r.n, 0);
  const live = (r: { status: string }) => !["done", "canceled", "duplicate"].includes(r.status);
  const tiles: [string, number, string][] = [
    ["Errors", count((r) => r.type === "bug" && live(r)), "errors"],
    ["To do", count((r) => r.type === "task" && live(r)), "todo"],
    ["Features", count((r) => r.type === "feature" && live(r)), "features"],
    ["Backlog", count((r) => r.status === "backlog"), "backlog"],
    ["In review", count((r) => r.status === "in_review"), "reviews"],
    ["Done", count((r) => r.status === "done"), "done"],
    ["Releases", s.releases, "releases"],
    ["Marketing", s.marketing, "marketing"],
    ["Documents", s.documents, "documents"],
    ["Media", s.media, "media"],
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-1 gap-y-1 border-y border-line py-2">
        {tiles.map(([label, n, tab]) => (
          <button key={label} onClick={() => goto(tab)} className="flex cursor-pointer items-baseline gap-1.5 rounded-md px-2 py-1 hover:bg-hover">
            <span className={`text-sm font-medium ${n ? "text-fg" : "text-ash"}`}>{n}</span><span className="text-xs text-mut">{label}</span>
          </button>
        ))}
      </div>
      {s.release && <p className="text-mut">Next release: <span className="text-fg">{s.release.name}</span> {shortDate(s.release.date)}</p>}
      {s.recent.length > 0 && (
        <div>
          <h3 className="pb-1 text-xs font-medium text-mut">Recently updated</h3>
          {s.recent.map((i: any) => (
            <button key={i.id} data-issue={i.id} className="nav" onClick={() => goto("issues")}>
              <span className="flex min-w-0 items-center gap-2"><StatusIcon status={i.status} /><span className="font-mono text-xs text-mut">{i.ref}</span><span className="truncate">{i.title}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-line bg-raised p-3">
    <h3 className="mb-2 text-xs font-medium text-mut">{title}</h3>
    {children}
  </section>
);

export function ProjectOverview({ ctx, project: p, seeActivity, top, goto }: { ctx: Ctx; project: Project; seeActivity: () => void; top: React.ReactNode; goto: (tab: string) => void }) {
  const [updates, setUpdates] = useState<any[]>([]);
  const [stones, setStones] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    Promise.all([rpc("list_updates", { project_id: p.id }), rpc("list_milestones", { project_id: p.id }), rpc("list_activity", { project_id: p.id })])
      .then(([u, m, a]) => { setUpdates(u); setStones(m); setActivity(a.slice(0, 5)); }).catch(ctx.fail);
  }, [p.id, ctx.version]);

  const save = (patch: object) => ctx.act("update_project", { id: p.id, ...patch }).catch(() => {});
  const text = (field: "name" | "summary" | "description" | "labels") => ({
    defaultValue: p[field],
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { if (e.target.value !== p[field]) save({ [field]: e.target.value }); },
  });
  const date = (field: "start" | "target", label: string) => (
    <input type="date" aria-label={label} title={label} className="sel" value={p[field]} onChange={(e) => save({ [field]: e.target.value })} />
  );
  const status = (className?: string) => <Picker title="Status" className={className} value={p.status} options={projectStatusOptions} onPick={(v) => save({ status: v })} trigger={PROJECT_STATUS[p.status]} />;
  const prio = (className?: string) => (
    <Picker title="Priority" className={className} value={p.priority} options={priorityOptions} onPick={(v) => save({ priority: v })} trigger={<><PriorityIcon priority={p.priority} />{PRIORITY[p.priority]}</>} />
  );
  const lead = (className?: string) => (
    <Picker title="Lead" className={className} value={p.lead_id} options={memberOptions(ctx.members)} onPick={(v) => save({ lead_id: v })}
      trigger={p.lead ? <><Avatar name={p.lead} size={14} />{p.lead}</> : "Lead"} />
  );
  const submit = (action: string, extra: object, done?: () => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    ctx.act(action, { ...extra, ...Object.fromEntries(new FormData(form)) }).then(() => { form.reset(); done?.(); }).catch(() => {});
  };
  const row = "flex items-center justify-between gap-2 py-0.5 text-mut";
  const prop = "chipbtn border-transparent bg-transparent";

  return (
    <div className="flex items-start gap-4 p-4">
      <div className="mx-auto min-w-0 max-w-3xl flex-1 space-y-4 p-4">
        <Picker title="Icon" className="grid size-9 cursor-pointer place-items-center rounded-lg bg-violet/20 text-lg text-violet" value={p.icon}
          options={ICONS.map((i) => [i, i ? `${i}  icon` : "Default"])} onPick={(v) => save({ icon: v })} trigger={<Mark icon={p.icon} size={18} />} />
        <input key={`${p.id}-name-${p.name}`} {...text("name")} className="w-full bg-transparent text-2xl font-semibold tracking-[-0.012em] text-fg outline-none" aria-label="Project name" />
        <input key={`${p.id}-summary-${p.summary}`} {...text("summary")} className="w-full bg-transparent text-base outline-none" placeholder="Add a short summary..." aria-label="Summary" />
        <div className="flex flex-wrap items-center gap-1.5">
          {status()}{prio()}{lead()}{date("start", "Start date")}<span className="text-ash">→</span>{date("target", "Target date")}
          {p.labels.split(",").filter((l) => l.trim()).map((l, i) => <span key={i} className="chipbtn cursor-default">{l.trim()}</span>)}
        </div>

        {top}
        <Summary ctx={ctx} project={p} goto={goto} />

        {writing ? (
          <form className="card space-y-2 p-3" onSubmit={submit("add_update", { project_id: p.id }, () => setWriting(false))}>
            <textarea name="body" required autoFocus className="input min-h-24" placeholder="What changed?" aria-label="Project update" />
            <div className="flex justify-between">
              <select name="health" className="sel" aria-label="Health">{Object.entries(HEALTH).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <span className="flex gap-2"><button type="button" className="btn2 py-1" onClick={() => setWriting(false)}>Cancel</button><button className="btn py-1">Post update</button></span>
            </div>
          </form>
        ) : (
          <button className="w-full cursor-pointer rounded-xl border border-line p-4 text-mut hover:bg-hover" onClick={() => setWriting(true)}>
            {updates.length ? "Write a project update" : "Write first project update"}
          </button>
        )}
        {updates.map((u) => (
          <div key={u.id} className="card p-3">
            <div className="text-xs text-mut">{u.name} · {HEALTH[u.health]} · {shortDate(u.created)}</div>
            <div className="whitespace-pre-wrap">{u.body}</div>
          </div>
        ))}

        <h3 className="pt-3 text-xs font-medium text-mut">Description</h3>
        <textarea key={`${p.id}-description-${p.description}`} {...text("description")} className="min-h-32 w-full resize-y bg-transparent text-sm outline-none" placeholder="Add description..." aria-label="Description" />
      </div>

      <aside className="w-72 shrink-0 space-y-2">
        <Panel title="Properties">
          <div className={row}>Status {status(prop)}</div>
          <div className={row}>Priority {prio(prop)}</div>
          <div className={row}>Lead {lead(prop)}</div>
          <div className={row}>Start {date("start", "Start date")}</div>
          <div className={row}>Target {date("target", "Target date")}</div>
          <label className={row}>Labels <input key={`${p.id}-labels-${p.labels}`} {...text("labels")} className="sel w-36" placeholder="Add label" /></label>
          <div className={row}>Progress <span className="text-mist">{p.done}/{p.total} · {percent(p)}%</span></div>
        </Panel>
        <Panel title="Members and dependencies">
          {ctx.members.map((m) => {
            const ids = p.member_ids.split(",").filter(Boolean);
            const on = ids.includes(String(m.id));
            return (
              <label key={m.id} className="flex items-center gap-2 py-0.5">
                <input type="checkbox" checked={on} onChange={() => save({ member_ids: (on ? ids.filter((x) => x !== String(m.id)) : [...ids, String(m.id)]).join(",") })} />{m.name}
              </label>
            );
          })}
          {ctx.projects.length > 1 && <p className="mt-2 text-xs text-mut">Depends on</p>}
          {ctx.projects.filter((x) => x.id !== p.id).map((x) => {
            const ids = p.depends.split(",").filter(Boolean);
            const on = ids.includes(String(x.id));
            return (
              <label key={x.id} className="flex items-center gap-2 py-0.5">
                <input type="checkbox" checked={on} onChange={() => save({ depends: (on ? ids.filter((y) => y !== String(x.id)) : [...ids, String(x.id)]).join(",") })} />{x.name}
              </label>
            );
          })}
        </Panel>
        <Panel title="Milestones">
          {stones.map((s) => (
            <div key={s.id} className="group flex items-center gap-2 py-0.5">
              <input type="checkbox" aria-label={`Done: ${s.name}`} checked={!!s.done} onChange={(e) => ctx.act("save_milestone", { id: s.id, done: e.target.checked }).catch(() => {})} />
              <span className={`flex-1 ${s.done ? "text-ash line-through" : ""}`}>{s.name}</span>
              <button className="iconbtn size-5 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Delete milestone ${s.name}`}
                onClick={() => ctx.act("delete_milestone", { id: s.id }).catch(() => {})}><Icon name="close" /></button>
            </div>
          ))}
          <form onSubmit={submit("save_milestone", { project_id: p.id })}>
            <input name="name" required className="w-full bg-transparent py-1 outline-none" placeholder="+ Milestone" aria-label="New milestone" />
          </form>
        </Panel>
        <Panel title="Activity">
          {activity.map((a) => <p key={a.id} className="py-0.5 text-xs text-mut">{a.name} {a.text} · {shortDate(a.created)}</p>)}
          <button className="cursor-pointer text-xs text-mut hover:text-fg" onClick={seeActivity}>See all</button>
        </Panel>
      </aside>
    </div>
  );
}
