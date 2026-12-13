"use client";
import { useState } from "react";
import { STATUS, TYPE, type Ctx, PICK_TYPES } from "./api";
import { Avatar, Icon, memberOptions, Picker, PriorityIcon, prioritiesFor, priorityName, StatusIcon, statusOptions } from "./ui";

export type Draft = { title: string; description: string };
export type ComposerMode = "issue" | "chat" | "code";

export function Composer(p: {
  ctx: Ctx; mode: ComposerMode; defaults: { project_id?: number; status?: string; type?: string; parent_id?: number };
  draft: Draft; setDraft: (d: Draft) => void; close: () => void; newProject: () => void;
  created: (id: number, build: boolean) => void; ask: (text: string, projectId: number) => void;
}) {
  const { ctx, draft } = p;
  const [mode, setMode] = useState(p.mode);
  const [big, setBig] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    project_id: p.defaults.project_id || ctx.projects[0]?.id || 0, status: p.defaults.status ?? "backlog", type: p.defaults.type ?? "task",
    priority: 0, assignee_id: ctx.me as number | "", labels: "", due: "",
  });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const [extra, setExtra] = useState<"labels" | "due" | "link" | "">("");
  const [link, setLink] = useState("");
  const project = ctx.projects.find((x) => x.id === f.project_id);
  const assignee = ctx.members.find((m) => m.id === f.assignee_id);

  async function createIssue(title: string, description: string, status: string, build: boolean) {
    if (!title.trim() || !f.project_id || busy) return;
    setBusy(true);
    try {
      const made = await ctx.act("create_issue", {
        ...f, title, status, parent_id: p.defaults.parent_id,
        description: link.trim() ? `${description}\n\nLink: ${link.trim()}`.trim() : description,
      });
      p.created(made.id, build);
    } catch {
      setBusy(false);
    }
  }
  const submit = (build: boolean) => createIssue(draft.title, draft.description, build ? "in_progress" : f.status, build);
  const send = () => {
    const t = text.trim();
    if (!t) return;
    if (mode === "chat") p.ask(t, f.project_id);
    else createIssue(t.split("\n")[0].slice(0, 200), t, "in_progress", true);
  };

  const projectPicker = (
    <Picker title="Project" value={f.project_id} onPick={(v) => set({ project_id: Number(v) })}
      options={ctx.projects.map((x) => [x.id, x.name, <Icon key={x.id} name="box" />])}
      trigger={<><Icon name="box" />{project?.name ?? "Project"}</>} />
  );

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && p.close()}
      onKeyDown={(e) => {
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === "b") { e.preventDefault(); submit(true); }
        else if ((e.ctrlKey || e.metaKey) && k === "enter") { e.preventDefault(); mode === "issue" ? submit(false) : send(); }
      }}>
      <div role="dialog" aria-label={`New ${mode}`} className={`w-full rounded-2xl border border-smoke bg-panel p-1.5 ${big ? "max-w-5xl" : "max-w-3xl"}`}>
        <div className="flex items-center gap-1 px-1 pb-1.5">
          {([["issue", "Issue", "compose"], ["chat", "Chat", "chat"], ["code", "Code", "code"]] as const).map(([id, label, icon]) => (
            <button key={id} className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 font-medium ${mode === id ? "bg-hover text-fg" : "text-mut hover:text-fg"}`} onClick={() => setMode(id)}>
              <Icon name={icon} /> {label}
            </button>
          ))}
          <button className="iconbtn ml-auto" aria-label={big ? "Make smaller" : "Expand"} onClick={() => setBig(!big)}><Icon name="expand" /></button>
          <button className="iconbtn" aria-label="Close" onClick={p.close}><Icon name="close" /></button>
        </div>

        <div className="rounded-xl border border-line bg-raised p-4">
          {!ctx.projects.length ? (
            <p className="py-6 text-mut">You need a project first. <button className="cursor-pointer text-fg underline" onClick={p.newProject}>Create one</button></p>
          ) : mode === "issue" ? (
            <>
              <input autoFocus className="w-full bg-transparent text-lg text-fg outline-none" placeholder="Issue title" aria-label="Issue title"
                value={draft.title} onChange={(e) => p.setDraft({ ...draft, title: e.target.value })} />
              <textarea className={`mt-2 w-full resize-none bg-transparent outline-none ${big ? "min-h-72" : "min-h-20"}`} placeholder="Add description..." aria-label="Description"
                value={draft.description} onChange={(e) => p.setDraft({ ...draft, description: e.target.value })} />
              {extra === "labels" && <input autoFocus className="input mb-2" placeholder="Labels, separated by commas" aria-label="Labels" value={f.labels} onChange={(e) => set({ labels: e.target.value })} />}
              {extra === "due" && <input autoFocus type="date" className="input mb-2" aria-label="Due date" value={f.due} onChange={(e) => set({ due: e.target.value })} />}
              {extra === "link" && <input autoFocus type="url" className="input mb-2" placeholder="https://..." aria-label="Link" value={link} onChange={(e) => setLink(e.target.value)} />}
              <div className="flex flex-wrap items-center gap-1.5">
                {projectPicker}
                <Picker title="Status" value={f.status} options={statusOptions} onPick={(v) => set({ status: String(v) })} trigger={<><StatusIcon status={f.status} />{STATUS[f.status]}</>} />
                <Picker title="Priority" value={f.priority} options={prioritiesFor(f.type)} onPick={(v) => set({ priority: Number(v) })} trigger={<><PriorityIcon priority={f.priority} />{f.priority ? priorityName(f.type, f.priority) : "Priority"}</>} />
                <Picker title="Assignee" value={f.assignee_id} options={memberOptions(ctx.members)} onPick={(v) => set({ assignee_id: v ? Number(v) : "" })}
                  trigger={assignee ? <><Avatar name={assignee.name} size={14} />{assignee.name}</> : "Assignee"} />
                <Picker title="Type" value={f.type} options={PICK_TYPES} onPick={(v) => set({ type: String(v) })} trigger={TYPE[f.type]} />
                <button className="chipbtn" onClick={() => setExtra("labels")}><Icon name="tag" />{f.labels || "Labels"}</button>
                <Picker title="More" options={[["due", f.due ? `Due ${f.due}` : "Set due date", <Icon key="d" name="calendar" />], ["link", "Add link...", <Icon key="l" name="link" />]]}
                  onPick={(v) => setExtra(v as "due" | "link")} trigger={<Icon name="dots" />} />
                <span className="ml-auto flex">
                  <button className="btn rounded-r-none" disabled={!draft.title.trim() || busy} onClick={() => submit(false)}>Create issue</button>
                  <Picker title="Create options" className="btn rounded-l-none border-l border-bg/30 px-2" trigger={<Icon name="chevron" />}
                    options={[["build", "Create issue & build  (Ctrl ⇧ B)", <Icon key="b" name="play" />]]} onPick={() => submit(true)} />
                </span>
              </div>
            </>
          ) : (
            <>
              <textarea autoFocus className={`w-full resize-none bg-transparent text-base text-fg outline-none ${big ? "min-h-72" : "min-h-28"}`}
                placeholder={mode === "chat" ? "Ask your AI..." : "What would you like to build?"} aria-label={mode === "chat" ? "Message" : "What to build"}
                value={text} onChange={(e) => setText(e.target.value)} />
              <div className="flex flex-wrap items-center gap-1.5">
                {mode === "code" && (
                  <>
                    <span className="chipbtn cursor-default" title="Folder linked to the project">{project?.folder || "No folder linked"}</span>
                  </>
                )}
                {projectPicker}
                <button className="iconbtn ml-auto bg-hover" aria-label="Send" title="Send (Ctrl Enter)" disabled={!text.trim() || busy} onClick={send}><Icon name="up" /></button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
