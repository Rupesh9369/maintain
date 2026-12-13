"use client";
import { useState, useRef } from "react";
import type { Ctx } from "./api";
import { ContextList, FileInput, ModelChips, readAttachment, useChoice, type Attach } from "./Compose";
// The second sidebar for Projects, Inbox, Reviews and project settings, plus the agent list.
import { DEFAULT_AGENT, PERSONAS, type Project } from "./api";
import AgentAvatar from "@/components/ui/agent-avatar";
import { Frame, Heading, Row } from "./Shell";
import { Icon, Mark, Logo, Maintain, sure } from "./ui";

export function ProjectsSidebar({ width, projects, open, all, newProject }: {
  width: number; projects: Project[]; open: (id: number) => void; all: () => void; newProject: () => void;
}) {
  const active = projects.filter((p) => !["completed", "canceled"].includes(p.status) && (p.status === "in_progress" || p.open > 0));
  const rows = (list: Project[]) => list.map((p) => <Row key={p.id} icon="box" mark={<Mark icon={p.icon} />} label={p.name} badge={p.open} onClick={() => open(p.id)} />);
  return (
    <Frame width={width}>
      <p className="px-2 pb-2 font-semibold text-fg">Projects</p>
      <Row icon="views" label="All projects" on onClick={all} />
      <Heading>Active · {active.length}</Heading>
      {active.length ? rows(active) : <p className="px-2 text-xs text-ash">No active projects</p>}
      <Heading>Other projects</Heading>
      {rows(projects.filter((p) => !active.includes(p)))}
      <Row icon="plus" label="New project" onClick={newProject} />
    </Frame>
  );
}

/** Messages from your AI, newest first. */
export function InboxSidebar({ width, items, seen, picked, pick }: { width: number; items: any[]; seen: number; picked: number; pick: (id: number) => void }) {
  return (
    <Frame width={width}>
      <p className="px-2 pb-2 font-semibold text-fg">Inbox</p>
      {!items.length && <p className="px-2 text-mut">No messages yet. Your AI's notes arrive here.</p>}
      {items.map((m) => (
        <button key={m.id} onClick={() => pick(m.id)} className={`mb-1 flex w-full cursor-pointer gap-2 rounded-lg p-2 text-left hover:bg-hover ${picked === m.id ? "bg-hover" : ""}`}>
          <Logo size={32} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1"><span className="truncate font-medium text-fg">{m.ref} {m.title}</span>{m.id > seen && <span className="size-1.5 shrink-0 rounded-full bg-violet" />}</span>
            <span className="block truncate text-xs text-mut">{m.body}</span>
          </span>
        </button>
      ))}
    </Frame>
  );
}

export function WorkbenchSidebar({ width, fresh, children }: { width: number; fresh: () => void; children: React.ReactNode }) {
  return (
    <Frame width={width}>
      <div className="flex items-center justify-between pb-2 pl-2">
        <span className="font-semibold text-fg">Workbench</span>
        <button className="iconbtn" aria-label="New chat" onClick={fresh}><Icon name="compose" /></button>
      </div>
      {children}
    </Frame>
  );
}

export function ReviewSidebar({ width, projects, counts, picked, pick }: {
  width: number; projects: Project[]; counts: Record<number, number>; picked: number; pick: (id: number) => void;
}) {
  return (
    <Frame width={width}>
      <p className="px-2 pb-2 font-semibold text-fg">Reviews</p>
      <Row icon="review" label="All reviews" on={!picked} badge={Object.values(counts).reduce((a, b) => a + b, 0)} onClick={() => pick(0)} />
      <Heading>By project</Heading>
      {projects.map((p) => <Row key={p.id} icon="box" mark={<Mark icon={p.icon} />} label={p.name} on={picked === p.id} badge={counts[p.id]} onClick={() => pick(p.id)} />)}
    </Frame>
  );
}

export const PROJECT_SETTINGS: [string, string, "home" | "views" | "bolt" | "trash"][] = [["general", "General", "home"], ["status", "Status and dates", "views"], ["ai", "AI connection", "bolt"], ["danger", "Delete project", "trash"]];

export function ProjectSettingsSidebar({ width, project, tab, open, back }: { width: number; project: Project; tab: string; open: (tab: string) => void; back: () => void }) {
  return (
    <Frame width={width}>
      <button className="nav mb-2 text-mut" onClick={back}><span>‹ Back to project</span></button>
      <p className="flex items-center gap-2 px-2 pb-2 font-semibold text-fg"><Mark icon={project.icon} /><span className="truncate">{project.name}</span></p>
      {PROJECT_SETTINGS.map(([id, label, icon]) => <Row key={id} icon={icon} label={label} on={tab === id} onClick={() => open(id)} />)}
    </Frame>
  );
}

/** The project's agents: built in ones plus the ones you build. */
/** The project's agents, and one box to build your own. */
/** The project's agents, and one box to build your own, prefilled with a good starting prompt. */
export function AgentsGrid({ ctx, projectId, custom, chat, build, remove }: {
  ctx: Ctx; projectId: number;
  custom: { id: number; name: string; icon: string; instructions: string }[]; chat: (id: string) => void;
  build: (data: object) => Promise<unknown>; remove: (id: number) => void;
}) {
  const [name, setName] = useState("");
  const choice = useChoice();
  const [files, setFiles] = useState<Attach[]>([]);
  const [showContext, setShowContext] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const add = (a: Attach) => setFiles((list) => [...list.filter((x) => x.label !== a.label), a]);
  const cards = [...PERSONAS.map((p) => ({ id: p.id, name: p.name, about: p.about, own: 0 })), ...custom.map((a) => ({ id: `custom-${a.id}`, name: a.name, about: a.instructions, own: a.id }))];
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center gap-6 p-6">
      <div>
        <div className="mb-3 flex flex-col items-center gap-2 text-center"><Maintain size={130} /><h2 className="text-xl font-semibold">Build an agent</h2><p className="text-mut">Name it, adjust the prompt, and it is ready to chat.</p></div>
        <form className="rounded-2xl border border-line bg-raised p-3 shadow-card focus-within:border-smoke" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const { folder, ...fields } = Object.fromEntries(new FormData(form));
          const context = files.map((f) => `--- ${f.label} ---\n${f.text}`).join("\n\n");
          build({ ...fields, ai: choice.agent, model: choice.model, context }).then(() => { form.reset(); setName(""); setFiles([]); setShowContext(false); }).catch(() => {});
        }}>
          <div className="flex items-center gap-3 px-1 pb-1">
            {/* the picture the new agent will have, drawn from its name as you type */}
            <AgentAvatar seed={name.trim() || "New agent"} size={40} />
            <input name="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 bg-transparent py-1 text-base font-semibold text-fg outline-none" placeholder="Agent name, e.g. Support lead" aria-label="Agent name" />
          </div>
          <textarea name="instructions" required className="min-h-32 w-full resize-y border-t border-line bg-transparent px-1 pt-2 leading-6 outline-none" defaultValue={DEFAULT_AGENT} aria-label="Prompt" />
          {files.length > 0 && (
            <div className="flex flex-wrap gap-1 px-1 pb-2">
              {files.map((f) => <button key={f.label} type="button" className="chipbtn" aria-label={`Remove ${f.label}`} onClick={() => setFiles(files.filter((x) => x !== f))}>📎 {f.label} ✕</button>)}
            </div>
          )}
          {showContext && <div className="mb-2 w-fit rounded-xl border border-line bg-bg p-1"><ContextList ctx={ctx} projectId={projectId} attach={add} /></div>}
          <div className="flex flex-wrap items-center gap-1 border-t border-line pt-2">
            <button type="button" className="chipbtn" onClick={() => input.current?.click()}>📎 Files</button>
            <button type="button" className="chipbtn" aria-expanded={showContext} onClick={() => setShowContext(!showContext)}>Context</button>
            <ModelChips choice={choice} />
            <button className="btn ml-auto flex items-center gap-1.5 rounded-full py-1.5">Build agent<Icon name="up" /></button>
          </div>
          <FileInput input={input} add={(f) => readAttachment(f, projectId, choice.agent === "ollama").then((a) => a && add(a))} />
        </form>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-2">
        {cards.map((p) => (
          <div key={p.id} className="group flex items-center rounded-xl border border-line hover:bg-hover">
            <button onClick={() => chat(p.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 p-3 text-left">
              <AgentAvatar seed={p.name} size={36} className="shrink-0" />
              <span className="min-w-0"><span className="block font-medium text-fg">{p.name}</span><span className="block truncate text-xs text-mut">{p.about}</span></span>
            </button>
            {!!p.own && <button className="iconbtn mr-2 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Delete agent ${p.name}`} onClick={async () => { if (await sure(`Really delete the agent "${p.name}"?`)) remove(p.own); }}><Icon name="trash" /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}
