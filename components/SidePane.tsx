"use client";
// Documents and files opened beside the Workbench chat.
import { useEffect, useState } from "react";
import { rpc, type Ctx, type Project } from "./api";
import { Files } from "./Files";
import { DocEditor } from "./Pages";
import { Icon, Picker } from "./ui";

export type PaneTab = { key: string; kind: "doc" | "files"; id?: number; projectId: number; title: string };

export function SidePane({ ctx, project, tabs, active, open, pick, close }: {
  ctx: Ctx; project?: Project; tabs: PaneTab[]; active?: PaneTab; open: (tab: PaneTab) => void; pick: (key: string) => void; close: (key?: string) => void;
}) {
  const [docs, setDocs] = useState<any[]>([]);
  const wanted = active?.projectId ?? project?.id;
  useEffect(() => {
    if (wanted) rpc("list_documents", { workspace_id: ctx.wsId, project_id: wanted }).then(setDocs).catch(ctx.fail);
  }, [wanted, ctx.version]);
  if (!project) return null;

  async function choose(value: string | number) {
    if (value === "files") return open({ key: `files-${project!.id}`, kind: "files", projectId: project!.id, title: `${project!.name} files` });
    const id = value === "new" ? (await ctx.act("save_document", { workspace_id: ctx.wsId, project_id: project!.id, title: "New document" })).id : Number(value);
    open({ key: `doc-${id}`, kind: "doc", id, projectId: project!.id, title: docs.find((d) => d.id === id)?.title ?? "New document" });
  }
  const add = (className: string, label: React.ReactNode) => (
    <Picker title="Open" className={className} trigger={label} onPick={(v) => choose(v).catch(() => {})}
      options={[["new", "New document", <Icon key="n" name="plus" />], ["files", "Project files", <Icon key="f" name="code" />], ...docs.map((d) => [d.id, d.title, <Icon key={d.id} name="doc" />] as [number, string, React.ReactNode])]} />
  );
  if (!active) return <div className="flex shrink-0 items-start border-l border-line p-2">{add("iconbtn", <Icon name="doc" />)}</div>;

  const doc = docs.find((d) => d.id === active.id);
  const of = ctx.projects.find((p) => p.id === active.projectId) ?? project;
  return (
    <section aria-label="Open documents and files" className="flex w-1/2 min-w-0 shrink-0 flex-col border-l border-line">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-line p-1.5">
        {tabs.map((t) => (
          <span key={t.key} className={`flex shrink-0 items-center rounded-md ${t.key === active.key ? "bg-hover text-fg" : "text-mut"}`}>
            <button className="flex max-w-48 cursor-pointer items-center gap-1.5 py-1 pl-2" onClick={() => pick(t.key)}><Icon name={t.kind === "doc" ? "doc" : "code"} /><span className="truncate">{t.kind === "doc" ? docs.find((d) => d.id === t.id)?.title ?? t.title : t.title}</span></button>
            <button className="iconbtn size-5" aria-label={`Close ${t.title}`} onClick={() => close(t.key)}><Icon name="close" size={11} /></button>
          </span>
        ))}
        {add("iconbtn", <Icon name="plus" />)}
        <button className="iconbtn ml-auto" aria-label="Close side view" onClick={() => close()}><Icon name="close" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {active.kind === "files" ? <Files key={of.id} ctx={ctx} project={of} />
          : doc ? <div className="px-8 py-8"><DocEditor key={doc.id} ctx={ctx} doc={doc} /></div>
          : <p className="p-6 text-mut">Loading...</p>}
      </div>
    </section>
  );
}
