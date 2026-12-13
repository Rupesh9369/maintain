"use client";
// The pieces every "talk to an AI" box shares: choosing agent, model and effort, attaching files, picking context.
import { useEffect, useRef, useState } from "react";
import { ChevronRight, FileText, Folder } from "lucide-react";
import { ACCEPT, attachKind } from "@/lib/chatfiles";
import { chat, rpc, type Ctx, type Issue } from "./api";
import { byLevel, Effort, splitModel } from "./ComposerExtras";
import { FolderField } from "./FolderField";
import { OllamaModels } from "./OllamaModels";
import { Icon, Picker, toast, upload, useStored } from "./ui";

export type Model = { id: string; name: string };
export type Attach = { label: string; text: string };
export const AGENTS: Record<string, string> = { claude: "Claude", antigravity: "Antigravity", opencode: "OpenCode", ollama: "Ollama" };
// our own marks, not the vendors' logos
const AGENT_MARK: Record<string, [string, string]> = { claude: ["✳", "#d97757"], antigravity: ["▲", "#518bdb"], opencode: ["⌘", "#d0d6e0"], ollama: ["◉", "#8a8f98"] };
export const AgentMark = ({ id }: { id: string }) => <span aria-hidden style={{ color: AGENT_MARK[id]?.[1] }}>{AGENT_MARK[id]?.[0]}</span>;

/** The chosen agent and model. `own` is a custom agent's saved choice, which leaves the app-wide one alone. */
export function useChoice(own?: { ai?: string; model?: string }) {
  const [available, setAvailable] = useState<Record<string, Model[]> | null>(null);
  const [shared, setShared] = useStored("agent", "claude");
  const [picked, setPicked] = useStored<Record<string, string>>("agentModels", {});
  const [mine, setMine] = useState({ ai: own?.ai ?? "", model: own?.model ?? "" });
  const reload = () => {
    Promise.all([
      rpc<Record<string, Model[]>>("agent_models").catch(() => ({})),
      chat.models().then((m: string[]) => m.map((id) => ({ id, name: id }))).catch(() => [] as Model[]),
    ]).then(([cli, ollama]) => setAvailable({ claude: [], antigravity: [], opencode: [], ...cli, ollama }));
  };
  useEffect(reload, []);
  const agent = mine.ai || shared;
  const models = available?.[agent] ?? [];
  const wanted = mine.ai ? mine.model : picked[agent];
  const model = models.find((m) => m.id === wanted)?.id ?? models[0]?.id ?? "";
  return {
    available, agent, model, models, reload,
    setAgent: (ai: string) => (mine.ai ? setMine({ ai, model: "" }) : setShared(ai)),
    setModel: (id: string) => (mine.ai ? setMine({ ai: mine.ai, model: id }) : setPicked({ ...picked, [agent]: id })),
  };
}

function GetModels({ changed }: { changed: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  return (
    <>
      <button type="button" className="chipbtn" onClick={(e) => {
        setShown(true);
        const el = box.current!;
        const r = e.currentTarget.getBoundingClientRect();
        el.togglePopover();
        // below the button; above it only when there is hardly any room underneath
        const below = innerHeight - r.bottom - 14;
        const height = Math.min(420, below >= 200 ? below : r.top - 14);
        el.style.height = `${height}px`;
        el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`;
        el.style.top = `${below >= 200 ? r.bottom + 6 : Math.max(8, r.top - height - 6)}px`;
      }}>⬇ Get models</button>
      <div ref={box} popover="auto" className="menu w-[min(32rem,94vw)] overflow-y-auto p-4">{shown && <OllamaModels changed={changed} />}</div>
    </>
  );
}

/** Agent, model and (when the model has levels) effort. */
export function ModelChips({ choice, onPick }: { choice: ReturnType<typeof useChoice>; onPick?: () => void }) {
  const { agent, model, models, available } = choice;
  // one entry per model in the picker; its effort levels go on the slider
  const parts = models.map((m) => ({ ...m, ...splitModel(m.name) }));
  const current = parts.find((m) => m.id === model);
  const efforts = parts.filter((m) => m.base === current?.base && m.level).sort(byLevel);
  const pickBase = (base: string) => {
    const same = parts.filter((m) => m.base === base);
    choice.setModel((same.find((m) => m.level === current?.level) ?? same.find((m) => m.level === "medium") ?? same[0]).id);
  };
  return (
    <>
      <Picker title="Agent" value={agent} options={Object.entries(AGENTS).map(([id, label]) => [id, label, <AgentMark key={id} id={id} />])} onPick={(v) => { choice.setAgent(String(v)); onPick?.(); }}
        trigger={<><AgentMark id={agent} />{AGENTS[agent]}<Icon name="chevron" /></>} />
      <Picker title="Model" className="chipbtn !shrink min-w-0" value={current?.base ?? ""} options={[...new Set(parts.map((m) => m.base))].map((b) => [b, b])} onPick={(v) => pickBase(String(v))}
        trigger={<><span className="truncate">{current?.base ?? (available ? "Not available" : "Loading...")}</span><Icon name="chevron" /></>} />
      {efforts.length > 1 && <Effort options={efforts} value={model} onPick={choice.setModel} />}
      {agent === "ollama" && <GetModels changed={choice.reload} />}
    </>
  );
}

/** Text files travel inside the message; PDFs and pictures are saved where the agent can open them. */
export async function readAttachment(f: File, projectId: number, local: boolean): Promise<Attach | null> {
  const no = (message: string) => { toast(message, "failed"); return null; };
  const kind = attachKind(f.name);
  if (!kind) return no(`${f.name}: this kind of file cannot be added. Use text, code, CSV, XML, PDF or images.`);
  if (kind === "text") {
    if (f.size > 100_000) return no(`${f.name}: text files must be under 100 KB`);
    const text = await f.text();
    return text.includes("\0") ? no(`${f.name} is not a text file`) : { label: f.name, text };
  }
  if (local) return no("Ollama cannot open pictures or PDFs. Pick another agent.");
  try {
    const data = await upload<{ path: string }>(`/api/upload?chat=${projectId}&name=${encodeURIComponent(f.name)}`, f);
    return { label: f.name, text: `The user attached this file. It is saved in your folder at ${data.path}. Open it with your own file reading tool.` };
  } catch (e) {
    return no((e as Error).message);
  }
}
export const FileInput = ({ input, add }: { input: React.RefObject<HTMLInputElement | null>; add: (f: File) => void }) => (
  <input ref={input} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { const files = [...(e.target.files ?? [])].slice(0, 10); e.target.value = ""; files.forEach(add); }} />
);

const live = (i: Issue) => !["done", "canceled", "duplicate"].includes(i.status);
const FOLDERS: [string, (i: Issue) => boolean][] = [
  ["To do", (i) => i.type === "task" && live(i)], ["Features", (i) => (i.type === "feature" || i.type === "request") && live(i)], ["Errors", (i) => (i.type === "bug" || i.type === "incident") && live(i)],
  ["Backlog", (i) => i.status === "backlog"], ["Reviews", (i) => i.status === "in_review"], ["Tech debt", (i) => i.type === "debt" && live(i)], ["Security", (i) => i.type === "security" && live(i)], ["Done", (i) => i.status === "done"],
];
const line = (i: Issue) => `Issue id ${i.id} ${i.ref}: ${i.title} (status ${i.status})`;

/** Context as folders: project, then To do, Errors and so on, then the things inside. */
export function ContextList({ ctx, projectId, attach, back }: { ctx: Ctx; projectId?: number; attach: (a: Attach) => void; back?: () => void }) {
  const [pid, setPid] = useState(projectId ?? 0);
  const [folder, setFolder] = useState("");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [docs, setDocs] = useState<{ id: number; title: string; body: string }[]>([]);
  const project = ctx.projects.find((p) => p.id === pid);
  useEffect(() => { setPid(projectId ?? 0); setFolder(""); }, [projectId]);
  useEffect(() => { if (pid) rpc<Issue[]>("list_issues", { project_id: pid }).then(setIssues).catch(ctx.fail); }, [pid, ctx.version]);
  useEffect(() => { rpc("list_documents", { workspace_id: ctx.wsId }).then(setDocs).catch(ctx.fail); }, [ctx.wsId, ctx.version]);

  const row = (key: string | number, label: string, hint: React.ReactNode, run: () => void, mark?: React.ReactNode) => (
    <button type="button" key={key} className="nav !justify-start gap-2 py-1.5" onClick={run}>{mark}<span className="min-w-0 flex-1 truncate text-left">{label}</span><span className="shrink-0 text-xs text-mut">{hint}</span></button>
  );
  const top = (label: string, run?: () => void) => <button type="button" className="nav !justify-start text-mut" onClick={run}><span>{run ? "‹ " : ""}{label}</span></button>;
  const folderMark = <Folder size={14} className="shrink-0 text-accent" aria-hidden />;
  const docMark = <FileText size={14} className="shrink-0 text-mut" aria-hidden />;
  const into = <ChevronRight size={12} aria-hidden />;
  const addIssue = (i: Issue) => rpc("get_issue", { id: i.id }).then((full) => attach({ label: i.ref, text: `${line(i)}\n${full.description}` })).catch(ctx.fail);

  let list: React.ReactNode;
  if (folder === "Another folder") {
    list = (
      <>
        {top(folder, () => setFolder(""))}
        {/* not a form of its own: this list also sits inside the agent builder's form */}
        <div className="space-y-2 p-1">
          <FolderField />
          <button type="button" className="btn w-full py-1" onClick={(e) => {
            const path = (e.currentTarget.parentElement!.querySelector("input[name=folder]") as HTMLInputElement).value;
            rpc("folder_context", { path }).then((r) => attach({ label: path.split(/[\\/]/).filter(Boolean).pop() ?? path, text: r.text })).catch((x) => toast(x.message, "failed"));
          }}>Add as context</button>
        </div>
      </>
    );
  } else if (folder === "Documents") {
    list = <>{top(folder, () => setFolder(""))}{docs.map((d) => row(d.id, d.title, "", () => attach({ label: d.title, text: `Document id ${d.id} "${d.title}"\n${d.body}` }), docMark))}{!docs.length && <p className="px-3 py-1 text-mut">Nothing here</p>}</>;
  } else if (folder && project) {
    const rows = issues.filter(FOLDERS.find((f) => f[0] === folder)![1]);
    list = (
      <>
        {top(folder, () => setFolder(""))}
        {rows.length > 1 && row("all", `Add all ${rows.length}`, "", () => attach({ label: `${project.name}: ${folder}`, text: rows.map(line).join("\n") }), folderMark)}
        {rows.map((i) => row(i.id, `${i.ref} ${i.title}`, "", () => addIssue(i), docMark))}
        {!rows.length && <p className="px-3 py-1 text-mut">Nothing here</p>}
      </>
    );
  } else if (project) {
    list = (
      <>
        {top(project.name, projectId ? back : () => setPid(0))}
        {row("p", "Whole project", "", () => attach({ label: project.name, text: `Project id ${project.id} "${project.name}" (${project.status}): ${project.summary}\n${project.description}` }), docMark)}
        {FOLDERS.map(([name, match]) => [name, issues.filter(match).length] as const).filter(([, n]) => n).map(([name, n]) => row(name, name, <span className="flex items-center gap-1">{n}{into}</span>, () => setFolder(name), folderMark))}
        {row("d", "Documents", into, () => setFolder("Documents"), folderMark)}
        {row("f", "Another folder...", into, () => setFolder("Another folder"), folderMark)}
      </>
    );
  } else {
    list = (
      <>
        {top("Context", back)}
        {ctx.projects.map((p) => row(p.id, p.name, into, () => setPid(p.id), folderMark))}
        {row("d", "Documents", into, () => setFolder("Documents"), folderMark)}
        {row("f", "Another folder...", into, () => setFolder("Another folder"), folderMark)}
      </>
    );
  }
  return <div className="max-h-72 w-72 overflow-y-auto">{list}</div>;
}
