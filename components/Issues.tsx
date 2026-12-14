"use client";
import { useEffect, useState } from "react";
import { rpc, shortDate, STATUS, TYPE, type Ctx, type Issue, PICK_TYPES } from "./api";
import { SIZES } from "./Insights";
import { TimeTracker, type TimeLog } from "./AskProject";
import { MediaGrid } from "./Saas";
import { Avatar, Icon, memberOptions, Picker, PriorityIcon, prioritiesFor, priorityName, StatusIcon, statusOptions } from "./ui";

const groupName = (s: string) => (s === "done" ? "Completed" : STATUS[s]);

function Time({ ctx, id }: { ctx: Ctx; id: number }) {
  const [log, setLog] = useState<TimeLog>({ running: null, total: 0, entries: [] });
  useEffect(() => { rpc<TimeLog>("time_log", { issue_id: id }).then(setLog).catch(ctx.fail); }, [id, ctx.version]);
  return <TimeTracker ctx={ctx} issueId={id} log={log} />;
}

function BlockedBy({ ctx, issue, save }: { ctx: Ctx; issue: Issue; save: (patch: object) => void }) {
  const [others, setOthers] = useState<Issue[]>([]);
  useEffect(() => { rpc<Issue[]>("list_issues", { project_id: issue.project_id }).then(setOthers).catch(ctx.fail); }, [issue.project_id, ctx.version]);
  const blockers = (issue.blocked_by ?? "").split(",").filter(Boolean).map(Number);
  return (
    <div className="space-y-1">
      {blockers.map((id) => (
        <p key={id} className="flex items-center gap-1 px-2 text-xs text-coral">
          <span className="min-w-0 flex-1 truncate">⛔ {others.find((o) => o.id === id)?.ref ?? id} {others.find((o) => o.id === id)?.title}</span>
          <button className="iconbtn size-5" aria-label="Remove blocker" onClick={() => save({ blocked_by: blockers.filter((x) => x !== id).join(",") })}><Icon name="close" size={10} /></button>
        </p>
      ))}
      <Picker title="Blocked by" className="nav" options={others.filter((o) => o.id !== issue.id && !blockers.includes(o.id) && !["done", "canceled", "duplicate"].includes(o.status)).map((o) => [o.id, `${o.ref} ${o.title}`])}
        onPick={(v) => save({ blocked_by: [...blockers, v].join(",") })} trigger={<span className="text-mut">+ Blocked by...</span>} />
    </div>
  );
}

const Tags = ({ i }: { i: Issue }) => (
  <>
    {i.type !== "task" && <span className={`pill ${i.type === "bug" ? "bg-coral/15 text-coral" : ""}`}>{TYPE[i.type]}</span>}
    {i.labels.split(",").filter((l) => l.trim()).map((l, n) => <span key={n} className="pill">{l.trim()}</span>)}
    {i.sprint && <span className="pill">{i.sprint}</span>}
    {!!i.estimate && <span className="pill">{SIZES[i.estimate]}</span>}
    {i.repeat && <span className="pill" title={`Repeats ${i.repeat}`}>↻</span>}
    {i.blocked_by && <span className="pill bg-coral/15 text-coral">Blocked</span>}
  </>
);

export const drag = (id: number) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { e.stopPropagation(); e.dataTransfer.setData("text/issue", String(id)); } });
/** Drop on a row puts the issue before it; drop on the group puts it last. */
const dropZone = (ctx: Ctx, status: string, key: string, setOver: (k: string) => void, before?: number) => ({
  onDragOver: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(key); },
  onDragLeave: () => setOver(""),
  onDrop: (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver("");
    const id = Number(e.dataTransfer.getData("text/issue"));
    if (id && id !== before) ctx.act("move_issue", { id, status, before_id: before }).catch(() => {});
  },
});

type ListProps = { ctx: Ctx; issues: Issue[]; open: (id: number) => void; selected: number[]; select: (ids: number[]) => void; create: (status: string) => void };

export function List({ ctx, issues, open, selected, select, create }: ListProps) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [over, setOver] = useState("");
  const update = (id: number, patch: object) => ctx.act("update_issue", { id, ...patch }).catch(() => {});
  return (
    <div className="px-2 py-1">
      {Object.keys(STATUS).map((status) => {
        const rows = issues.filter((i) => i.status === status);
        return rows.length > 0 && (
          <section key={status} {...dropZone(ctx, status, status, setOver)} className={`rounded-md ${over === status ? "outline outline-smoke" : ""}`}>
            <div className="mb-1 flex items-center gap-2 rounded-md bg-hover px-3 py-1.5">
              <button className="flex flex-1 cursor-pointer items-center gap-2 text-left font-medium text-fg" aria-expanded={!closed[status]} onClick={() => setClosed({ ...closed, [status]: !closed[status] })}>
                <span className="text-ash">{closed[status] ? "▸" : "▾"}</span><StatusIcon status={status} />{groupName(status)}<span className="text-mut">{rows.length}</span>
              </button>
              <button className="iconbtn size-5" aria-label={`New ${STATUS[status]} issue`} onClick={() => create(status)}><Icon name="plus" /></button>
            </div>
            {!closed[status] && rows.map((i) => {
              const on = selected.includes(i.id);
              return (
                <div key={i.id} data-issue={i.id} {...drag(i.id)} {...dropZone(ctx, status, status, setOver, i.id)} className={`group flex cursor-grab items-center gap-2.5 rounded-md px-3 py-1.5 ${on ? "bg-violet/20" : "hover:bg-hover"}`}>
                  <input type="checkbox" aria-label={`Select ${i.ref}`} checked={on} className={on ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"}
                    onChange={() => select(on ? selected.filter((x) => x !== i.id) : [...selected, i.id])} />
                  <Picker title="Priority" className="iconbtn size-5" value={i.priority} options={prioritiesFor(i.type)} onPick={(v) => update(i.id, { priority: v })} trigger={<PriorityIcon priority={i.priority} />} />
                  <span className="w-16 shrink-0 font-mono text-xs text-mut max-sm:hidden">{i.ref}</span>
                  <Picker title="Change status" className="iconbtn size-5" value={i.status} options={statusOptions} onPick={(v) => update(i.id, { status: v })} trigger={<StatusIcon status={i.status} />} />
                  <button className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left" onClick={() => open(i.id)}>
                    <span className="truncate font-medium text-fg">{i.title}</span>
                    <span className="flex gap-1 max-sm:hidden"><Tags i={i} /></span>
                  </button>
                  {i.due && <span className="text-xs text-mut">Due {shortDate(i.due)}</span>}
                  <Picker title="Assign to" className="iconbtn size-5" value={i.assignee_id} options={memberOptions(ctx.members)} onPick={(v) => update(i.id, { assignee_id: v })}
                    trigger={i.assignee ? <Avatar name={i.assignee} /> : <span className="size-4 rounded-full border border-dashed border-ash" />} />
                  <span className="w-12 shrink-0 text-right text-xs text-mut max-sm:hidden">{shortDate(i.created)}</span>
                  <button className="iconbtn size-5 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`${i.deleted ? "Restore" : "Delete"} ${i.ref}`} title={i.deleted ? "Restore" : "Delete"}
                    onClick={() => ctx.act(i.deleted ? "restore_issue" : "trash_issue", { id: i.id }).catch(() => {})}><Icon name={i.deleted ? "up" : "trash"} /></button>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function Board({ ctx, issues, open }: { ctx: Ctx; issues: Issue[]; open: (id: number) => void }) {
  const [over, setOver] = useState("");
  return (
    <div className="flex h-full gap-3 overflow-x-auto p-3">
      {Object.keys(STATUS).map((status) => {
        const rows = issues.filter((i) => i.status === status);
        return (
          <section key={status} {...dropZone(ctx, status, status, setOver)} className={`flex min-w-44 flex-1 flex-col gap-2 overflow-y-auto rounded-xl border bg-bg p-2 ${over === status ? "border-smoke" : "border-line"}`}>
            <h3 className="flex items-center gap-2 px-1 font-medium"><StatusIcon status={status} />{STATUS[status]} <span className="text-mut">{rows.length}</span></h3>
            {rows.map((i) => (
              <button key={i.id} data-issue={i.id} {...drag(i.id)} {...dropZone(ctx, status, status, setOver, i.id)} onClick={() => open(i.id)} className="card shrink-0 cursor-grab p-3 text-left hover:border-smoke">
                <div className="font-mono text-xs text-mut">{i.ref}</div>
                <div className="mb-1 text-fg">{i.title}</div>
                <div className="flex flex-wrap items-center gap-1"><PriorityIcon priority={i.priority} /><Tags i={i} /></div>
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function IssuePage({ ctx, id, back, open, build, addSub, ask }: {
  ctx: Ctx; id: number; back: () => void; open: (id: number) => void; build: (i: Issue, how: "local" | "copy") => void; addSub: (i: Issue) => void; ask: (i: Issue) => void;
}) {
  const [i, setIssue] = useState<any>(null);
  const [copied, setCopied] = useState("");
  useEffect(() => { rpc("get_issue", { id }).then(setIssue).catch(ctx.fail); }, [id, ctx.version]);
  if (!i || i.id !== id) return null;

  const save = (patch: object) => ctx.act("update_issue", { id, ...patch }).catch(() => {});
  const text = (field: string) => ({
    defaultValue: i[field],
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { if (e.target.value !== i[field]) save({ [field]: e.target.value }); },
  });
  const prop = "chipbtn w-full justify-start border-transparent bg-transparent";

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <button className="cursor-pointer text-mut hover:text-fg" onClick={back}>Issues</button>
        <span className="text-ash">›</span>
        <span className="font-mono text-xs text-mut">{i.ref}</span>
        <span className="truncate font-medium text-fg">{i.title}</span>
        {i.deleted && <span className="pill">in trash</span>}
        <button className="iconbtn" aria-label={i.deleted ? "Restore issue" : "Move to trash"} title={i.deleted ? "Restore" : "Move to trash"}
          onClick={() => ctx.act(i.deleted ? "restore_issue" : "trash_issue", { id }).catch(() => {})}><Icon name="trash" /></button>
        <span className="ml-auto text-xs text-mut" aria-live="polite">{copied}</span>
        <button className="iconbtn" aria-label="Copy ID and title" title="Copy ID and title"
          onClick={() => navigator.clipboard.writeText(`${i.ref} ${i.title}`).then(() => setCopied("Copied")).catch(ctx.fail)}><Icon name="link" /></button>
        <button className="chipbtn" onClick={() => ask(i)}><Icon name="play" />Agent</button>
      </div>

      <div className="split-end flex min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl min-w-0 space-y-3 p-8">
          <input key={`${id}-title-${i.title}`} {...text("title")} className="w-full bg-transparent text-2xl font-semibold tracking-[-0.012em] text-fg outline-none" aria-label="Title" />
          <textarea key={`${id}-description-${i.description}`} {...text("description")} className="min-h-28 w-full resize-y bg-transparent text-sm outline-none" placeholder="Add description..." aria-label="Description" />

          {i.subtasks.map((s: Issue) => (
            <button key={s.id} data-issue={s.id} className="nav" onClick={() => open(s.id)}>
              <span className="flex items-center gap-2"><StatusIcon status={s.status} /><span className="font-mono text-xs text-mut">{s.ref}</span>{s.title}</span>
            </button>
          ))}
          <button className="cursor-pointer text-mut hover:text-fg" onClick={() => addSub(i)}>+ Add sub-issues</button>

          <MediaGrid ctx={ctx} items={i.attachments} />

          <h4 className="border-t border-line pt-4 text-sm font-semibold">Activity</h4>
          <p className="text-xs text-mut">{i.creator ?? "Someone"} created the issue · {shortDate(i.created)}</p>
          {i.comments.map((c: any) => (
            <div key={c.id} className="card p-3">
              <div className="text-xs text-mut">{c.name}{c.source !== "ui" && ` via ${c.source}`} · {c.created} UTC</div>
              <div className="whitespace-pre-wrap wrap-anywhere">{c.body}</div>
            </div>
          ))}
          <form className="card flex items-end gap-2 p-2" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const body = String(new FormData(form).get("v")).trim();
            if (body) ctx.act("add_comment", { issue_id: id, body }).then(() => form.reset()).catch(() => {});
          }}>
            <textarea name="v" className="min-h-12 w-full resize-none bg-transparent p-1 outline-none" placeholder="Leave a comment..." aria-label="Comment" />
            <button className="iconbtn bg-hover" aria-label="Post comment"><Icon name="up" /></button>
          </form>
        </div>

        <aside className="w-52 shrink-0 space-y-0.5 p-4">
          <div className="mb-4 flex">
            <button className="btn2 flex flex-1 items-center gap-1.5 rounded-r-none py-1" onClick={() => build(i, "local")}><Icon name="play" />Build</button>
            <Picker title="Build with" className="btn2 rounded-l-none border-l-0 px-2 py-1" trigger={<Icon name="chevron" />}
              options={[["local", "Local AI (Ollama)", <Icon key="o" name="play" />], ["copy", "Claude or other agent: copy prompt", <Icon key="c" name="link" />]]}
              onPick={(v) => build(i, v as "local" | "copy")} />
          </div>
          <p className="px-2 pb-1 text-xs text-mut">Properties</p>
          <Picker title="Change status" className={prop} value={i.status} options={statusOptions} onPick={(v) => save({ status: v })} trigger={<><StatusIcon status={i.status} />{STATUS[i.status]}</>} />
          <Picker title="Set priority" className={prop} value={i.priority} options={prioritiesFor(i.type)} onPick={(v) => save({ priority: v })} trigger={<><PriorityIcon priority={i.priority} />{i.priority ? priorityName(i.type, i.priority) : "Set priority"}</>} />
          <Picker title="Size" className={prop} value={i.estimate} options={Object.entries(SIZES).map(([v, l]) => [Number(v), l])} onPick={(v) => save({ estimate: v })} trigger={SIZES[i.estimate]} />
          <Picker title="Repeat" className={prop} value={i.repeat} options={[["", "Does not repeat"], ["daily", "Every day"], ["weekly", "Every week"], ["monthly", "Every month"]]} onPick={(v) => save({ repeat: v })} trigger={i.repeat ? `↻ ${i.repeat}` : "Does not repeat"} />
          <BlockedBy ctx={ctx} issue={i} save={save} />
          <Time ctx={ctx} id={i.id} />
          <Picker title="Assign to" className={prop} value={i.assignee_id} options={memberOptions(ctx.members)} onPick={(v) => save({ assignee_id: v })}
            trigger={i.assignee ? <><Avatar name={i.assignee} size={14} />{i.assignee}</> : "Assign"} />
          <Picker title="Type" className={prop} value={i.type} options={PICK_TYPES} onPick={(v) => save({ type: v })} trigger={TYPE[i.type]} />
          <label className="block px-2 pt-3 text-xs text-mut">Due date<input type="date" className="sel mt-1 w-full" value={i.due} onChange={(e) => save({ due: e.target.value })} /></label>
          <label className="block px-2 pt-2 text-xs text-mut">Labels<input key={`${id}-labels-${i.labels}`} {...text("labels")} className="sel mt-1 w-full" placeholder="Add label" /></label>
          <label className="block px-2 pt-2 text-xs text-mut">Release<input key={`${id}-release-${i.release}`} {...text("release")} className="sel mt-1 w-full" placeholder="v1.0" /></label>
          <label className="block px-2 pt-2 text-xs text-mut">Sprint<input key={`${id}-sprint-${i.sprint}`} {...text("sprint")} className="sel mt-1 w-full" placeholder="Sprint 1" /></label>
          <p className="px-2 pt-3 text-xs text-mut">Project</p>
          <p className="flex items-center gap-2 px-2"><Icon name="box" />{i.project_name}</p>
        </aside>
      </div>
    </div>
  );
}
