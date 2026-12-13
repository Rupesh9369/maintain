"use client";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { FileText, Plus } from "lucide-react";
import gfm from "remark-gfm";
import { PRIORITY, rpc, STATUS, TYPE, type Ctx } from "./api";
import { Empty, Icon, sure } from "./ui";

function useList(action: string, ctx: Ctx, projectId: number) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { rpc(action, { workspace_id: ctx.wsId, project_id: projectId }).then(setRows).catch(ctx.fail); }, [ctx.wsId, projectId, ctx.version]);
  return rows;
}
const options = (o: [string | number, string][]) => o.map(([v, l]) => <option key={v} value={v}>{l}</option>);
const form = (ctx: Ctx, action: string, projectId: number) => (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const el = e.currentTarget;
  ctx.act(action, { workspace_id: ctx.wsId, project_id: projectId, ...Object.fromEntries(new FormData(el)) }).then(() => el.reset()).catch(() => {});
};

/** ==text== is shown highlighted. */
export const DocView = ({ body }: { body: string }) => (
  <Markdown remarkPlugins={[gfm]} components={{ a: ({ href, children }) => (href === "#mark" ? <mark className="rounded bg-accent/80 px-1 text-bg">{children}</mark> : <a href={href} target="_blank" rel="noreferrer">{children}</a>) }}>
    {body.replace(/==([^=\n]+)==/g, "[$1](#mark)")}
  </Markdown>
);

export function DocEditor({ ctx, doc }: { ctx: Ctx; doc: any }) {
  const [body, setBody] = useState<string>(doc.body);
  const [writing, setWriting] = useState(!doc.body);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setBody(doc.body), [doc.body]);
  // the box grows with the text, so the page scrolls instead of the box
  useEffect(() => { const el = area.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }, [body, writing]);
  const save = () => { if (body !== doc.body) ctx.act("save_document", { id: doc.id, body }).catch(() => {}); };
  return (
    <>
      <FileText aria-hidden size={28} strokeWidth={1.5} className="mb-4 text-mut" />
      <input key={doc.title} className="w-full bg-transparent text-3xl font-semibold tracking-[-0.012em] text-fg outline-none" aria-label="Title" defaultValue={doc.title === "New document" ? "" : doc.title} placeholder="New document"
        onBlur={(e) => { const title = e.target.value.trim(); if (title && title !== doc.title) ctx.act("save_document", { id: doc.id, title }).catch(() => {}); }} />
      <p className="mt-2 mb-6 text-xs text-ash">Last saved {doc.updated} UTC</p>
      {writing || !body ? (
        <textarea ref={area} autoFocus={writing && !!doc.body} rows={1} className="min-h-[20rem] w-full resize-none overflow-hidden bg-transparent text-[15px] leading-7 outline-none" aria-label="Text" placeholder="Start writing..." value={body}
          onFocus={() => setWriting(true)} onChange={(e) => setBody(e.target.value)} onBlur={() => { save(); setWriting(!body); }} />
      ) : (
        <div role="button" tabIndex={0} aria-label="Edit text" className="prose-md min-h-[20rem] cursor-text text-[15px] leading-7" onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) setWriting(true); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setWriting(true); } }}><DocView body={body} /></div>
      )}
    </>
  );
}

export function Documents({ ctx, projectId, onOpen, beside }: { ctx: Ctx; projectId: number; onOpen: (doc: { id: number; title: string } | null) => void; beside: (id: number) => void }) {
  const docs = useList("list_documents", ctx, projectId);
  const [id, setId] = useState(0);
  const recent = [...docs].sort((a, b) => b.updated.localeCompare(a.updated));
  const doc = docs.find((d) => d.id === id) ?? recent[0];
  useEffect(() => { onOpen(doc ? { id: doc.id, title: doc.title } : null); if (doc && !id) setId(doc.id); }, [doc?.id, doc?.title]);
  const create = () => ctx.act("save_document", { workspace_id: ctx.wsId, project_id: projectId, title: "New document" }).then((d) => setId(d.id)).catch(() => {});

  if (!doc) return <Empty kind="documents" text="No documents yet" action="Create document" onAction={create} />;
  return (
    <div className="split flex h-full">
      <nav aria-label="Recent documents" className="w-52 shrink-0 overflow-y-auto border-r border-line p-2">
        <button className="nav !justify-start gap-2 text-mut" onClick={create}><Plus size={14} />New document</button>
        <p className="mt-3 px-2 pb-1 text-[11px] font-medium text-ash">Recent</p>
        {recent.map((d) => (
          <button key={d.id} className={`nav !justify-start gap-2 ${d.id === doc.id ? "nav-on" : ""}`} onClick={() => setId(d.id)}>
            <FileText size={14} className="shrink-0" /><span className="min-w-0 truncate">{d.title}</span>
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="flex justify-end gap-2 px-4 py-2">
          <button className="chipbtn" onClick={() => beside(doc.id)}>Open beside chat</button>
          <button className="iconbtn" aria-label="Delete document" onClick={async () => { if (await sure(`Permanently delete "${doc.title}"?`)) ctx.act("delete_document", { id: doc.id }).then(() => setId(0)).catch(() => {}); }}><Icon name="trash" /></button>
        </div>
        <div className="mx-auto max-w-2xl px-8 pt-6 pb-20" key={doc.id}><DocEditor ctx={ctx} doc={doc} /></div>
      </div>
    </div>
  );
}

export function Views({ ctx, projectId, apply }: { ctx: Ctx; projectId: number; apply: (v: any) => void }) {
  const views = useList("list_views", ctx, projectId);
  return (
    <div className="max-w-2xl space-y-3 p-4">
      <p className="text-mut">A view is a saved filter over this project's issues.</p>
      {views.map((v) => (
        <div key={v.id} className="card flex items-center gap-2 p-3">
          <button className="flex flex-1 cursor-pointer items-center gap-2 text-left text-fg" onClick={() => apply(v)}>
            <Icon name="views" />{v.name}
            <span className="text-xs text-mut">{[STATUS[v.status], TYPE[v.type], v.priority === "" ? "" : PRIORITY[Number(v.priority)]].filter(Boolean).join(" · ") || "All issues"}</span>
          </button>
          <button className="iconbtn" aria-label={`Delete view ${v.name}`} onClick={() => ctx.act("delete_view", { id: v.id }).catch(() => {})}><Icon name="close" /></button>
        </div>
      ))}
      <form className="flex flex-wrap gap-2" onSubmit={form(ctx, "create_view", projectId)}>
        <input name="name" required className="input max-w-48" placeholder="View name" aria-label="View name" />
        <select name="status" className="sel" aria-label="Status"><option value="">Any status</option>{options(Object.entries(STATUS))}</select>
        <select name="type" className="sel" aria-label="Type"><option value="">Any type</option>{options(Object.entries(TYPE))}</select>
        <select name="priority" className="sel" aria-label="Priority"><option value="">Any priority</option>{options(PRIORITY.map((l, i) => [i, l]))}</select>
        <button className="btn py-1">Save view</button>
      </form>
    </div>
  );
}

const ACTIONS: Record<string, string> = { priority: "set priority", assignee_id: "assign to", label: "add label", comment: "add comment" };

export function Automations({ ctx, projectId }: { ctx: Ctx; projectId: number }) {
  const rules = useList("list_automations", ctx, projectId);
  const [action, setAction] = useState("label");
  const shown = (r: any) =>
    r.action === "priority" ? PRIORITY[Number(r.value)] : r.action === "assignee_id" ? ctx.members.find((m) => String(m.id) === r.value)?.name ?? "no one" : r.value;
  return (
    <div className="max-w-2xl space-y-3 p-4">
      <p className="text-mut">When an issue moves to a status, do something automatically. This also applies when an AI agent moves it.</p>
      {rules.map((r) => (
        <div key={r.id} className="card flex items-center gap-2 p-3">
          <Icon name="bolt" />
          <span className="flex-1"><span className="text-fg">{r.name}</span> <span className="text-xs text-mut">When {STATUS[r.on_status]}: {ACTIONS[r.action]} “{shown(r)}”</span></span>
          <button className="iconbtn" aria-label={`Delete automation ${r.name}`} onClick={() => ctx.act("delete_automation", { id: r.id }).catch(() => {})}><Icon name="close" /></button>
        </div>
      ))}
      <form className="card flex flex-wrap items-center gap-2 p-3" onSubmit={form(ctx, "create_automation", projectId)}>
        <input name="name" required className="input max-w-48" placeholder="Automation name" aria-label="Automation name" />
        <span className="text-mut">When status is</span>
        <select name="on_status" className="sel" aria-label="Trigger status" defaultValue="done">{options(Object.entries(STATUS))}</select>
        <select name="action" className="sel" aria-label="Action" value={action} onChange={(e) => setAction(e.target.value)}>{options(Object.entries(ACTIONS))}</select>
        {action === "priority" ? <select name="value" className="sel" aria-label="Priority">{options(PRIORITY.map((l, i) => [i, l]))}</select>
          : action === "assignee_id" ? <select name="value" className="sel" aria-label="Member">{options(ctx.members.map((m) => [m.id, m.name]))}</select>
          : <input name="value" required className="input max-w-48" placeholder={action === "label" ? "Label" : "Comment text"} aria-label="Value" />}
        <button className="btn py-1">Create</button>
      </form>
    </div>
  );
}
