"use client";
// Marketing home: the AI box, a dashboard of every channel, and the planner.
import { useEffect, useState } from "react";
import { channelsOf, rpc, shortDate, type Ctx, type Project } from "./api";
import { AskBox, PlatformMark } from "./Grow";
import { Badge, Empty, Icon, Progress, useStored } from "./ui";
import { DateField, MonthGrid } from "./Views";

const SAVE = "Save every post with save_marketing: kind content, channel set to the platform name, status planned, the full post in notes.";
const stage = (s: string) => (s === "idea" ? "Draft" : s === "live" || s === "done" ? "Published" : "Planning");

function useItems(ctx: Ctx, projectId: number) {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => { rpc("list_marketing", { project_id: projectId }).then(setItems).catch(ctx.fail); }, [projectId, ctx.version]);
  return items.filter((i) => i.kind !== "launch");
}

export function Marketing({ ctx, project, ask, show }: { ctx: Ctx; project: Project; ask: (text: string) => void; show: (channel: string) => void }) {
  const items = useItems(ctx, project.id);
  const channels = channelsOf(project);
  const on = (name: string) => items.filter((i) => i.channel.toLowerCase() === name.toLowerCase());
  const count = (list: any[], s: string) => list.filter((i) => stage(i.status) === s).length;
  const sum = (k: string) => items.reduce((n, i) => n + i[k], 0);
  const stats: [string, number][] = [["Total posts", items.length], ["Drafts", count(items, "Draft")], ["Planning", count(items, "Planning")], ["Published", count(items, "Published")], ["Reach", sum("reach")], ["Clicks", sum("clicks")]];

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="mx-auto max-w-2xl space-y-3 py-4">
        <h2 className="text-center text-xl font-semibold">What do you want to market?</h2>
        <AskBox placeholder="e.g. Announce our new release on X, Reddit and LinkedIn" send={(text) => ask(`${text}\n\n${SAVE}`)} />
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-xl border border-line bg-bg p-3"><div className="text-2xl font-medium text-fg">{n.toLocaleString("en-US")}</div><div className="text-xs text-mut">{label}</div></div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-left">
          <thead className="bg-bg text-xs text-mut"><tr>{["Channel", "Drafts", "Planning", "Published", ""].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {channels.map((name) => (
              <tr key={name} className="border-t border-line hover:bg-hover">
                <td className="px-3 py-1.5"><button className="flex cursor-pointer items-center gap-2 text-fg hover:underline" onClick={() => show(name)}><PlatformMark name={name} />{name}</button></td>
                <td className="px-3 text-mut">{count(on(name), "Draft")}</td>
                <td className="px-3 text-mut">{count(on(name), "Planning")}</td>
                <td className={`px-3 ${count(on(name), "Published") ? "text-green" : "text-mut"}`}>{count(on(name), "Published")}</td>
                <td className="px-3 text-right"><button className="chipbtn" onClick={() => ask(`Write a ${name} post about this project. ${SAVE}`)}>Write with AI</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <form className="flex flex-wrap gap-2" onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const name = String(new FormData(form).get("name")).trim();
        if (name && !channels.some((c) => c.toLowerCase() === name.toLowerCase()))
          ctx.act("update_project", { id: project.id, channels: [project.channels, name].filter(Boolean).join(",") }).then(() => form.reset()).catch(() => {});
      }}>
        <input name="name" required maxLength={30} className="input max-w-xs" placeholder="New channel, e.g. Podcast" aria-label="New channel name" />
        <button className="btn2 shrink-0">Add channel</button>
        <button type="button" className="chipbtn" onClick={() => ask("Suggest three more marketing channels that fit this project and add the best one with update_project (field channels, comma separated, keep the existing ones).")}><Icon name="bolt" />Let AI find one</button>
      </form>

      <label className="block text-xs text-mut">Marketing plan: audience, message, channels, goals
        <textarea key={project.marketing_plan} className="input mt-1 min-h-24 text-sm text-mist" defaultValue={project.marketing_plan}
          onBlur={(e) => { if (e.target.value !== project.marketing_plan) ctx.act("update_project", { id: project.id, marketing_plan: e.target.value }).catch(() => {}); }} />
      </label>
    </div>
  );
}

const LAYOUTS = ["list", "board", "table", "calendar"];
const COLUMNS: [string, string][] = [["Draft", "idea"], ["Planning", "planned"], ["Published", "done"]];
const BADGE: Record<string, string> = { Draft: "draft", Planning: "planning", Published: "published" };

/** Every post of every channel, as a list (default), board, table or calendar. */
export function Planner({ ctx, project, ask, show, channel, onOpen }: { ctx: Ctx; project: Project; ask: (text: string) => void; show: (channel: string) => void; channel?: string; onOpen?: (id: number) => void }) {
  const all = useItems(ctx, project.id);
  // on a channel's own page only its posts show, and a click opens the post above
  const items = channel ? all.filter((i) => i.channel.toLowerCase() === channel.toLowerCase()) : all;
  const visit = (i: any) => (onOpen ? onOpen(i.id) : show(i.channel));
  const [layout, setLayout] = useStored("plannerLayout", "list");
  const save = (id: number, patch: object) => ctx.act("save_marketing", { id, ...patch }).catch(() => {});
  const carry = (id: number) => ({ draggable: true, onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("text/post", String(id)) });
  const drop = (status: string) => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => { const id = Number(e.dataTransfer.getData("text/post")); if (id) save(id, { status }); },
  });
  const where = (i: any) => <span className="flex items-center gap-1 text-xs text-mut">{channelsOf(project).includes(i.channel) && <PlatformMark name={i.channel} size={14} />}{i.channel || "No channel"}</span>;
  const card = (i: any) => (
    <button key={i.id} {...carry(i.id)} onClick={() => visit(i)} className="card w-full cursor-grab p-2 text-left hover:border-smoke">
      <span className="line-clamp-2 text-fg">{i.title}</span>
      <span className="mt-1 flex items-center gap-1 text-xs text-mut">{where(i)}{i.date && ` · ${shortDate(i.date)}`}</span>
    </button>
  );
  const published = items.filter((i) => stage(i.status) === "Published").length;
  return (
    <div className={channel ? "space-y-4" : "space-y-4 p-6"}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">{channel ? "Posts" : "Planner"}</h2>
        <span role="group" aria-label="Layout" className="flex rounded-full border border-line p-0.5">
          {LAYOUTS.map((l) => <button key={l} aria-pressed={layout === l} onClick={() => setLayout(l)} className="cursor-pointer rounded-full px-2.5 text-xs capitalize text-mut aria-pressed:bg-hover aria-pressed:text-fg">{l}</button>)}
        </span>
        {!channel && <button className="chipbtn" onClick={() => ask(`Plan two weeks of marketing posts for this project across the best channels, with a date on each. ${SAVE}`)}><Icon name="bolt" />Plan two weeks with AI</button>}
      </div>
      {items.length > 0 && <Progress label={`${published} of ${items.length} posts published`} value={published} max={items.length} />}
      {!items.length && layout !== "calendar" && <Empty small={!!channel} kind="upcoming" text="Nothing planned yet" hint="Write a post on any channel, or let the AI plan two weeks." />}

      {layout === "list" && COLUMNS.map(([label, status]) => {
        const rows = items.filter((i) => stage(i.status) === label);
        return rows.length > 0 && (
          <section key={label} {...drop(status)}>
            <h3 className="mb-1 flex gap-2 rounded-md bg-hover px-3 py-1.5 font-medium">{label}<span className="text-mut">{rows.length}</span></h3>
            {rows.map((i) => (
              <button key={i.id} {...carry(i.id)} className="flex w-full cursor-grab items-center gap-3 rounded-md px-3 py-1.5 text-left hover:bg-hover" onClick={() => visit(i)}>
                <span className="min-w-0 flex-1 truncate text-fg">{i.title}</span>{where(i)}<span className="w-14 text-right text-xs text-mut">{shortDate(i.date)}</span>
              </button>
            ))}
          </section>
        );
      })}

      {layout === "board" && items.length > 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {COLUMNS.map(([label, status]) => (
            <section key={label} {...drop(status)} className="flex min-h-48 flex-col gap-2 rounded-xl border border-line bg-bg p-2">
              <h3 className="flex justify-between px-1 font-medium">{label}<span className="text-mut">{items.filter((i) => stage(i.status) === label).length}</span></h3>
              {items.filter((i) => stage(i.status) === label).map(card)}
            </section>
          ))}
        </div>
      )}

      {layout === "table" && items.length > 0 && (
        <table className="w-full text-left">
          <thead className="text-xs text-mut"><tr>{["Title", "Channel", "Stage", "Date"].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}</tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-t border-line hover:bg-hover">
                <td className="w-full max-w-0 px-3"><button className="block w-full cursor-pointer truncate text-left text-fg" onClick={() => visit(i)}>{i.title}</button></td>
                <td className="px-3 whitespace-nowrap">{where(i)}</td>
                <td className="px-3 py-1">
                  <select className="sel text-xs" aria-label={`Stage of ${i.title}`} value={COLUMNS.find((c) => c[0] === stage(i.status))![1]} onChange={(e) => save(i.id, { status: e.target.value })}>
                    {COLUMNS.map(([label, v]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                </td>
                <td className="px-3"><DateField value={i.date} label="Set date" onChange={(date) => save(i.id, { date })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {layout === "calendar" && (
        <MonthGrid drag="text/post" move={(id, date) => save(id, { date })} items={items.map((i) => ({
          key: i.id, date: i.date || new Date(`${String(i.created).replace(" ", "T")}Z`).toLocaleDateString("en-CA"),
          node: <button {...carry(i.id)} onClick={() => visit(i)} title={i.title} className="flex w-full cursor-pointer items-center gap-1 rounded-[4px] border border-line bg-raised px-1 text-left text-xs">
            <Badge status={BADGE[stage(i.status)]} /><span className="truncate">{i.title}</span></button>,
        }))} />
      )}
    </div>
  );
}
