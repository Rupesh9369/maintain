"use client";
// Three project pages: stack & features, cancelled work, and tech debt.
import { useEffect, useState } from "react";
import { PRIORITY, rpc, shortDate, type Ctx, type Issue, type Project } from "./api";
import { Empty, Icon, PriorityIcon, Progress, sure, useStored } from "./ui";
import { List } from "./Issues";
import { Table } from "./Work";

type Fact = { id: number; kind: string; name: string; detail: string };
type Scan = { file: string; items: { name: string; version: string; dev: boolean }[] }[];
const KINDS: [string, string, string][] = [["stack", "Tech stack", "e.g. Next.js"], ["feature", "Features", "e.g. Kanban board"]];
const card = "space-y-3 rounded-2xl border border-line bg-bg p-4";

export function StackPage({ ctx, project, ask, summary, goto }: { ctx: Ctx; project: Project; ask: (text: string) => void; summary?: boolean; goto?: () => void }) {
  const [facts, setFacts] = useState<Fact[]>([]);
  const [scan, setScan] = useState<Scan>([]);
  useEffect(() => { rpc<Fact[]>("list_facts", { project_id: project.id }).then(setFacts).catch(ctx.fail); }, [project.id, ctx.version]);
  // read straight from the project's own files, so it is never out of date
  useEffect(() => { if (project.folder) rpc<Scan>("scan_stack", { project_id: project.id }).then(setScan).catch(() => setScan([])); }, [project.id, project.folder, ctx.version]);
  const of = (kind: string) => facts.filter((f) => f.kind === kind);
  const packages = scan.flatMap((s) => s.items);

  if (summary) return (
    <div className="mx-auto max-w-5xl px-6 pt-4">
      <button className="block w-full cursor-pointer rounded-2xl border border-line bg-bg p-4 text-left hover:border-smoke" onClick={goto}>
        <p className="flex items-center gap-2 font-medium text-fg">Stack & features<span className="ml-auto text-xs text-mut">{packages.length} packages · {of("feature").length} features →</span></p>
        <span className="mt-2 flex flex-wrap gap-1">
          {(of("stack").length ? of("stack").map((f) => f.name) : packages.filter((p) => !p.dev).map((p) => p.name)).slice(0, 14).map((n) => <span key={n} className="pill">{n}</span>)}
          {!facts.length && !packages.length && <span className="text-mut">Nothing recorded yet.</span>}
        </span>
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="flex items-center gap-2">
        <p className="mr-auto text-mut">What {project.name} is built with and what it can do.</p>
        <button className="chipbtn" onClick={() => ask("Document this project: call list_facts and scan_stack, read the code, then use save_fact for the tech stack (kind stack: frontend, backend, database, hosting), every user-facing feature (kind feature) and assets such as APIs, services and design files (kind asset). Update entries that changed.")}><Icon name="bolt" />Fill with AI</button>
      </div>
      {KINDS.map(([kind, title, hint]) => (
        <section key={kind} className={card}>
          <h3 className="font-semibold">{title} <span className="text-mut">{of(kind).length || ""}</span></h3>
          {!of(kind).length && <p className="text-mut">Nothing yet. Add one, or let the AI fill it.</p>}
          {of(kind).map((f) => (
            <div key={f.id} className="group flex items-start gap-2">
              <span aria-hidden className="text-violet">◆</span>
              <p className="min-w-0 flex-1 wrap-anywhere"><span className="font-medium text-fg">{f.name}</span> <span className="text-mut">{f.detail}</span></p>
              <button className="iconbtn size-5 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Remove ${f.name}`} onClick={async () => { if (await sure(`Remove "${f.name}"?`, "Remove")) ctx.act("delete_fact", { id: f.id }).catch(() => {}); }}><Icon name="close" /></button>
            </div>
          ))}
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            ctx.act("save_fact", { project_id: project.id, kind, ...Object.fromEntries(new FormData(form)) }).then(() => form.reset()).catch(() => {});
          }}>
            <input className="input w-48 shrink-0" name="name" required maxLength={80} placeholder={hint} aria-label={`${title} name`} />
            <input className="input" name="detail" maxLength={500} placeholder="Note (optional)" aria-label={`${title} note`} />
            <button className="btn2 shrink-0">Add</button>
          </form>
        </section>
      ))}
      {scan.map((s) => (
        <section key={s.file} className={card}>
          <h3 className="font-semibold">Packages <span className="text-xs font-normal text-mut">from {s.file} · {s.items.length}</span></h3>
          <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {s.items.map((p) => <p key={p.name} className="flex gap-2"><span className="min-w-0 truncate text-fg">{p.name}</span>{p.dev && <span className="pill">dev</span>}<span className="ml-auto shrink-0 font-mono text-xs text-mut">{p.version}</span></p>)}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Rejected work waits here with the reason, until you send it back. */
export function Cancelled({ ctx, issues, open }: { ctx: Ctx; issues: Issue[]; open: (id: number) => void }) {
  const [view, setView] = useStored("cancelledView", "reasons");
  const [selected, setSelected] = useState<number[]>([]);
  const [reasons, setReasons] = useState<Record<number, string>>({});
  useEffect(() => {
    Promise.all(issues.map((i) => rpc("get_issue", { id: i.id }).then((full) => [i.id, full.comments.at(-1)?.body ?? ""] as const)))
      .then((all) => setReasons(Object.fromEntries(all))).catch(ctx.fail);
  }, [issues.map((i) => `${i.id}${i.updated}`).join()]);
  if (!issues.length) return <Empty kind="done" text="Nothing cancelled" hint="Work you reject in Reviews waits here." />;
  return (
    <div className="space-y-2 p-4">
      <span role="group" aria-label="Layout" className="flex w-fit rounded-full border border-line p-0.5">
        {["reasons", "list", "table"].map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className="cursor-pointer rounded-full px-2.5 text-xs capitalize text-mut aria-pressed:bg-hover aria-pressed:text-fg">{v}</button>)}
      </span>
      {view === "list" && <List ctx={ctx} issues={issues} open={open} selected={selected} select={setSelected} create={() => {}} />}
      {view === "table" && <Table ctx={ctx} issues={issues} open={open} />}
      {view === "reasons" && issues.map((i) => (
        <article key={i.id} data-issue={i.id} className="space-y-2 rounded-2xl border border-line bg-bg p-4">
          <button className="block w-full cursor-pointer text-left font-medium text-fg" onClick={() => open(i.id)}><span className="font-mono text-xs text-mut">{i.ref}</span> {i.title}</button>
          {reasons[i.id] && <p className="border-l-2 border-coral pl-3 text-mut whitespace-pre-wrap wrap-anywhere">{reasons[i.id]}</p>}
          <div className="flex gap-2">
            <button className="btn2 py-1" onClick={() => ctx.act("update_issue", { id: i.id, status: "todo" }).catch(() => {})}>Back to To do</button>
            <button className="btn2 py-1" onClick={() => ctx.act("update_issue", { id: i.id, status: "in_progress" }).catch(() => {})}>Start again</button>
          </div>
        </article>
      ))}
    </div>
  );
}

type Bucket = [string, string, number[], number];
// [name, colour, priorities shown in it, the priority a drop gives]
const BOARDS = {
  debt: { about: "Shortcuts in the code that work today and cost you later.", add: "+ Add debt", done: "Debt paid off", buckets: [["Fix now", "#eb5757", [5, 1, 2], 2], ["Fix soon", "#d9a441", [3], 3], ["Some day", "#8a8f98", [4, 0, 6], 4]] as Bucket[],
    scan: "for technical debt: duplication, missing error handling, outdated packages, risky shortcuts and TODO comments. Create at most 10 issues with type debt" },
  security: { about: "Weaknesses that could expose your users or your data.", add: "+ Report an issue", done: "Security issues fixed", buckets: [["Critical", "#eb5757", [5, 1], 5], ["High", "#d97757", [2], 2], ["Medium", "#d9a441", [3], 3], ["Low", "#8a8f98", [4, 0, 6], 4]] as Bucket[],
    scan: "for security problems: exposed secrets, missing authorization, injection, XSS, unsafe uploads, missing rate limits and vulnerable packages. Create at most 10 issues with type security" },
};

export function RiskBoard({ kind, ctx, project, issues, open, add, ask, checklist }: { kind: keyof typeof BOARDS; ctx: Ctx; project: Project; issues: Issue[]; open: (id: number) => void; add: () => void; ask: (text: string) => void; checklist?: () => void }) {
  const board = BOARDS[kind];
  const live = issues.filter((i) => !["done", "canceled", "duplicate"].includes(i.status));
  const fixed = issues.filter((i) => i.status === "done").length;
  const [checks, setChecks] = useState<{ done: boolean; category: string }[]>([]);
  useEffect(() => {
    if (kind === "security") rpc<{ done: boolean; category: string }[]>("launch_checklist", { project_id: project.id }).then((all) => setChecks(all.filter((c) => /security|Accounts|Database/i.test(c.category)))).catch(ctx.fail);
  }, [kind, project.id, ctx.version]);
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-mut">{board.about}</p>
        <button className="btn2 py-1" onClick={add}>{board.add}</button>
        <button className="chipbtn" onClick={() => ask(`Scan the code of ${project.name} ${board.scan}, each with file and line in the description, and priority ${board.buckets.map((b) => `${b[3]} (${b[0].toLowerCase()})`).join(", ")}. Skip ones already listed.`)}><Icon name="bolt" />Scan with AI</button>
      </div>
      <Progress label={`${board.done}: ${fixed} of ${fixed + live.length}`} value={fixed} max={fixed + live.length} />
      {kind === "security" && checks.length > 0 && (
        <button className="block w-full cursor-pointer rounded-2xl border border-line bg-bg p-4 text-left hover:border-smoke" onClick={checklist}>
          <Progress label={`Security checklist: ${checks.filter((c) => c.done).length} of ${checks.length} done →`} value={checks.filter((c) => c.done).length} max={checks.length} />
        </button>
      )}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))]">
        {board.buckets.map(([label, color, priorities, drop]) => {
          const rows = live.filter((i) => priorities.includes(i.priority));
          return (
            <section key={label} className="min-h-40 space-y-2 rounded-2xl border border-line bg-bg p-2" onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { const id = Number(e.dataTransfer.getData("text/issue")); if (id) ctx.act("update_issue", { id, priority: drop }).catch(() => {}); }}>
              <h3 className="flex items-center gap-2 px-1 font-medium"><span aria-hidden className="size-2 rounded-full" style={{ background: color }} />{label}<span className="ml-auto text-mut">{rows.length}</span></h3>
              {rows.map((i) => (
                <button key={i.id} data-issue={i.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/issue", String(i.id))} onClick={() => open(i.id)} className="card w-full cursor-grab p-2 text-left hover:border-smoke">
                  <span className="line-clamp-2 text-fg">{i.title}</span>
                  <span className="mt-1 flex items-center gap-1 text-xs text-mut"><PriorityIcon priority={i.priority} />{i.ref} · {PRIORITY[i.priority]}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
