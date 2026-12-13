"use client";
// Charts, the roadmap timeline and saved views.
import { useEffect, useState } from "react";
import { PRIORITY, rpc, shortDate, STATUS, type Ctx, type Issue, type Project } from "./api";
import { Empty, Icon, StatusIcon, sure } from "./ui";
import { duration } from "./AskProject";

export const SIZES: Record<number, string> = { 0: "No size", 1: "XS", 2: "S", 3: "M", 5: "L", 8: "XL" };
const DAY = 86_400_000;
const points = (list: Issue[]) => list.reduce((n, i) => n + (i.estimate || 1), 0);
const day = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`);
const card = "space-y-3 rounded-2xl border border-line bg-bg p-4";

export function Insights({ ctx, project, issues }: { ctx: Ctx; project: Project; issues: Issue[] }) {
  const [time, setTime] = useState<{ id: number; ref: string; title: string; seconds: number; ai: number }[]>([]);
  useEffect(() => { rpc("time_report", { project_id: project.id }).then(setTime).catch(ctx.fail); }, [project.id, ctx.version]);
  const counted = issues.filter((i) => !["canceled", "duplicate"].includes(i.status));
  if (!counted.length) return <Empty kind="upcoming" text="Nothing to chart yet" hint="Add tasks and give them a size." />;
  const finished = counted.filter((i) => i.status === "done");
  const doneAt = (i: Issue) => day(i.done_at || i.updated);
  // the last eight weeks, oldest first; each ends on `end`
  const today = day(new Date().toISOString());
  const weeks = Array.from({ length: 8 }, (_, n) => {
    const end = today - (7 - n) * 7 * DAY;
    const inWeek = finished.filter((i) => doneAt(i) > end - 7 * DAY && doneAt(i) <= end);
    return { end, done: points(inWeek), scope: points(counted.filter((i) => day(i.created) <= end)), total: points(finished.filter((i) => doneAt(i) <= end)) };
  });
  const velocity = Math.round(weeks.slice(-4).reduce((n, w) => n + w.done, 0) / 4);
  const left = points(counted) - points(finished);
  const stats: [string, string | number][] = [["Points open", left], ["Done this week", weeks[7].done], ["Weekly average", velocity], ["Weeks to finish", velocity ? Math.ceil(left / velocity) : "—"]];
  const top = Math.max(1, ...weeks.map((w) => w.scope));
  const best = Math.max(1, ...weeks.map((w) => w.done));
  const line = (key: "scope" | "total") => weeks.map((w, n) => `${(n / 7) * 300},${100 - (w[key] / top) * 95}`).join(" ");
  const label = (t: number) => shortDate(new Date(t).toISOString().slice(0, 10));

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <h2 className="text-xl font-semibold">Insights</h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
        {stats.map(([name, n]) => <div key={name} className="rounded-2xl border border-line bg-bg p-3"><p className="text-2xl font-medium text-fg">{n}</p><p className="text-xs text-mut">{name}</p></div>)}
      </div>
      <section className={card}>
        <h3 className="font-semibold">Weekly progress <span className="text-xs font-normal text-mut">points finished</span></h3>
        <div className="flex h-36 items-end gap-2">
          {weeks.map((w) => (
            <div key={w.end} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs text-mut">{w.done || ""}</span>
              <div className="w-full rounded-t-md bg-violet" style={{ height: `${(w.done / best) * 75}%`, minHeight: 2 }} />
              <span className="truncate text-[10px] text-ash">{label(w.end)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className={card}>
        <h3 className="font-semibold">Burn-up <span className="text-xs font-normal"><span className="text-mut">— all work</span> <span className="text-green">— finished</span></span></h3>
        <svg viewBox="0 0 300 102" preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label={`${weeks[7].total} of ${weeks[7].scope} points finished`}>
          <polyline points={line("scope")} fill="none" stroke="#8a8f98" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <polyline points={line("total")} fill="none" stroke="#27a644" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
      </section>
      <section className={card}>
        <h3 className="font-semibold">Open work by size</h3>
        {Object.entries(SIZES).map(([size, name]) => {
          const n = counted.filter((i) => i.status !== "done" && (i.estimate || 0) === Number(size)).length;
          return <p key={size} className="flex items-center gap-2 text-xs"><span className="w-14 text-mut">{name}</span><span className="h-2 rounded-full bg-accent" style={{ width: `${(n / counted.length) * 70}%` }} /><span className="text-mut">{n}</span></p>;
        })}
        <p className="text-xs text-ash">A task without a size counts as one point.</p>
      </section>
      <section className={card}>
        <h3 className="font-semibold">Time spent <span className="text-xs font-normal text-mut">{duration(time.reduce((n, t) => n + t.seconds, 0))}, of which AI {duration(time.reduce((n, t) => n + t.ai, 0))}</span></h3>
        {!time.length && <p className="text-mut">Start a timer on a task, or let an AI run on it.</p>}
        {time.slice(0, 10).map((t) => <p key={t.id} className="flex gap-2 text-xs"><span className="text-mut">{t.ref}</span><span className="min-w-0 flex-1 truncate">{t.title}</span><span className="text-fg">{duration(t.seconds)}</span></p>)}
      </section>
    </div>
  );
}

export function Roadmap({ ctx, project, issues, open }: { ctx: Ctx; project: Project; issues: Issue[]; open: (id: number) => void }) {
  const [releases, setReleases] = useState<{ id: number; name: string; date: string }[]>([]);
  const [shift, setShift] = useState(0);
  useEffect(() => { rpc("list_releases", { project_id: project.id }).then(setReleases).catch(ctx.fail); }, [project.id, ctx.version]);
  const today = day(new Date().toISOString());
  const start = today - (14 - shift * 28) * DAY, span = 84 * DAY;
  const at = (t: number) => `${Math.max(0, Math.min(100, ((t - start) / span) * 100))}%`;
  const inside = (t: number) => t >= start && t <= start + span;
  const dated = issues.filter((i) => i.due && !["canceled", "duplicate"].includes(i.status)).sort((a, b) => a.due.localeCompare(b.due))
    .filter((i) => day(i.due) >= start && Math.min(day(i.created), day(i.due)) <= start + span);
  const lane = (label: React.ReactNode, children: React.ReactNode, key: string) => (
    <div key={key} className="flex items-center border-b border-line">
      <div className="w-44 shrink-0 truncate px-3 py-1.5">{label}</div>
      <div className="relative h-8 min-w-0 flex-1">{inside(today) && <span aria-hidden className="absolute inset-y-0 w-px bg-accent" style={{ left: at(today) }} />}{children}</div>
    </div>
  );
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">Roadmap</h2>
        <button className="btn2 py-0.5" aria-label="Earlier" onClick={() => setShift(shift - 1)}>‹</button>
        <button className="btn2 py-0.5 text-xs" onClick={() => setShift(0)}>Today</button>
        <button className="btn2 py-0.5" aria-label="Later" onClick={() => setShift(shift + 1)}>›</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <div className="min-w-[38rem]">
          <div className="flex border-b border-line bg-bg text-[11px] text-mut">
            <div className="w-44 shrink-0 px-3 py-1">12 weeks</div>
            <div className="relative h-6 flex-1">{Array.from({ length: 6 }, (_, n) => <span key={n} className="absolute top-1" style={{ left: `${(n / 6) * 100}%` }}>{shortDate(new Date(start + n * 14 * DAY).toISOString().slice(0, 10))}</span>)}</div>
          </div>
          {releases.filter((r) => r.date && inside(day(r.date))).map((r) => lane(<span className="font-medium text-fg">◆ {r.name}</span>,
            <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-violet" title={`${r.name}: ${shortDate(r.date)}`} style={{ left: at(day(r.date)) }} />, `r${r.id}`))}
          {dated.map((i) => {
            const from = Math.min(day(i.created), day(i.due));
            return lane(<button data-issue={i.id} className="flex w-full cursor-pointer items-center gap-1.5 text-left hover:text-fg" onClick={() => open(i.id)}><StatusIcon status={i.status} size={11} /><span className="truncate">{i.title}</span></button>,
              <button data-issue={i.id} aria-label={`${i.title}, due ${i.due}`} title={`${i.title} · due ${shortDate(i.due)}`} onClick={() => open(i.id)}
                className={`absolute top-1.5 h-5 min-w-2 cursor-pointer rounded-full ${i.status === "done" ? "bg-green/60" : day(i.due) < today ? "bg-coral/70" : i.type === "feature" ? "bg-violet/70" : "bg-smoke"}`}
                style={{ left: at(from), width: `calc(${at(day(i.due) + DAY)} - ${at(from)})` }} />, `i${i.id}`);
          })}
        </div>
      </div>
      {!dated.length && <Empty small kind="upcoming" text="Nothing dated in these weeks" hint="Give tasks a due date, or releases a date." />}
    </div>
  );
}

export type Filter = { status: string; type: string; priority: string };

/** Filters for All issues, and the ones you saved. */
export function SavedViews({ ctx, project, filter, set }: { ctx: Ctx; project: Project; filter: Filter; set: (f: Filter) => void }) {
  const [views, setViews] = useState<(Filter & { id: number; name: string })[]>([]);
  useEffect(() => { rpc("list_views", { workspace_id: ctx.wsId, project_id: project.id }).then(setViews).catch(ctx.fail); }, [project.id, ctx.version]);
  const active = !!(filter.status || filter.type || filter.priority);
  return (
    <>
      <select className="sel" aria-label="Filter by status" value={filter.status} onChange={(e) => set({ ...filter, status: e.target.value })}>
        <option value="">Any status</option>{Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <select className="sel" aria-label="Filter by priority" value={filter.priority} onChange={(e) => set({ ...filter, priority: e.target.value })}>
        <option value="">Any priority</option>{PRIORITY.map((l, v) => <option key={v} value={v}>{l}</option>)}
      </select>
      {views.map((v) => {
        const on = v.status === filter.status && v.type === filter.type && v.priority === filter.priority;
        return (
          <span key={v.id} className="flex items-center">
            <button className={`chip ${on ? "chip-on" : ""}`} aria-pressed={on} onClick={() => set(on ? { status: "", type: "", priority: "" } : { status: v.status, type: v.type, priority: v.priority })}><Icon name="views" />{v.name}</button>
            <button className="iconbtn size-5" aria-label={`Delete view ${v.name}`} onClick={async () => { if (await sure(`Delete the saved view "${v.name}"?`)) ctx.act("delete_view", { id: v.id }).catch(() => {}); }}><Icon name="close" size={10} /></button>
          </span>
        );
      })}
      {active && <button className="chipbtn" onClick={() => {
        const name = prompt("Name this view")?.trim();
        if (name) ctx.act("create_view", { workspace_id: ctx.wsId, project_id: project.id, name, ...filter }).catch(() => {});
      }}>Save view</button>}
      {active && <button className="cursor-pointer text-xs text-mut hover:text-fg" onClick={() => set({ status: "", type: "", priority: "" })}>Clear</button>}
    </>
  );
}
