"use client";
// Planning by time, and the changelog.
import { useEffect, useState } from "react";
import { fromLinear } from "@/lib/csv";
import { rpc, shortDate, type Ctx, type Issue, type Project } from "./api";
import { Empty, Icon, PriorityIcon, StatusIcon, toast } from "./ui";

const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString("en-CA"); };
const TEMPLATES: Record<string, [string, string[]]> = {
  saas: ["SaaS app", ["Define the problem and target user", "Set up auth and accounts", "Design the database", "Build the core feature", "Add billing", "Write the landing page", "Run the launch list"]],
  website: ["Website", ["Write the page copy", "Design the home page", "Build responsive pages", "Add contact form", "SEO titles, descriptions and sitemap", "Set up hosting and domain"]],
  youtube: ["YouTube", ["Choose the niche and audience", "List ten video ideas", "Write the first script", "Record and edit", "Make the thumbnail", "Publish and share"]],
};

export function Planning({ ctx, project, issues, open, ask }: { ctx: Ctx; project: Project; issues: Issue[]; open: (id: number) => void; ask: (text: string) => void }) {
  const live = issues.filter((i) => !["done", "canceled", "duplicate"].includes(i.status));
  const today = iso(0), week = iso(7), next = iso(14);
  // [title, what belongs, the due date a drop gives it]
  const columns: [string, (i: Issue) => boolean, string | null][] = [
    ["Overdue", (i) => !!i.due && i.due < today, null], ["This week", (i) => i.due >= today && i.due < week, iso(3)],
    ["Next week", (i) => i.due >= week && i.due < next, iso(10)], ["Later", (i) => i.due >= next, iso(30)], ["Not planned", (i) => !i.due, ""],
  ];
  const [busy, setBusy] = useState(false);
  const [want, setWant] = useState("");
  const bring = async (list: object[]) => {
    if (!list.length) return toast("Nothing to import", "failed");
    setBusy(true);
    await ctx.act("import_issues", { project_id: project.id, issues: list }).then((r) => toast(`Added ${r.added}, skipped ${r.skipped} already here`, "success")).catch(() => {});
    setBusy(false);
  };

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">Planning</h2>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-mut" title="A local Ollama model gives new tasks a priority, labels and a first step">
          <input type="checkbox" checked={!!project.auto_triage} onChange={() => ctx.act("update_project", { id: project.id, auto_triage: !project.auto_triage }).catch(() => {})} />Auto-sort new tasks with Ollama
        </label>
        <button className="chipbtn" onClick={() => ask(`Plan the next three weeks of ${project.name}: give the important open tasks a due date with update_issue (field due), so the week is realistic. Create missing tasks. Explain the plan briefly.`)}><Icon name="bolt" />Plan with AI</button>
      </div>
      <form className="flex gap-2 rounded-2xl border border-line bg-raised p-2 focus-within:border-smoke" onSubmit={(e) => {
        e.preventDefault();
        ask(`${want.trim()}\n\nThis is about planning ${project.name}. Create or change tasks with create_issue and update_issue, and give them due dates (field due, YYYY-MM-DD). Then say briefly what you planned.`);
        setWant("");
      }}>
        <input className="min-w-0 flex-1 bg-transparent px-2 outline-none" aria-label="Tell the AI what to plan" placeholder="Tell the AI what to plan, e.g. ship the login page by Friday" value={want} onChange={(e) => setWant(e.target.value)} />
        <button className="btn py-1" disabled={!want.trim()}>Plan it</button>
      </form>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
        {columns.map(([title, match, drop]) => {
          const rows = live.filter(match);
          return (
            <section key={title} className="min-h-40 space-y-2 rounded-2xl border border-line bg-bg p-2" onDragOver={(e) => drop !== null && e.preventDefault()}
              onDrop={(e) => { const id = Number(e.dataTransfer.getData("text/issue")); if (id && drop !== null) ctx.act("update_issue", { id, due: drop }).catch(() => {}); }}>
              <h3 className={`flex px-1 font-medium ${title === "Overdue" && rows.length ? "text-coral" : ""}`}>{title}<span className="ml-auto text-mut">{rows.length}</span></h3>
              {rows.map((i) => (
                <button key={i.id} data-issue={i.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/issue", String(i.id))} onClick={() => open(i.id)} className="card w-full cursor-grab p-2 text-left hover:border-smoke">
                  <span className="line-clamp-2 text-fg">{i.title}</span>
                  <span className="mt-1 flex items-center gap-1 text-xs text-mut"><StatusIcon status={i.status} size={11} /><PriorityIcon priority={i.priority} />{i.ref} {shortDate(i.due)}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-bg p-4">
        <span className="mr-auto"><b className="text-fg">Start from a template</b> <span className="text-mut">or bring tasks from elsewhere</span></span>
        {Object.entries(TEMPLATES).map(([key, [label, titles]]) => <button key={key} className="chipbtn" disabled={busy} onClick={() => bring(titles.map((title) => ({ title, status: "backlog" })))}>{label}</button>)}
        <button className="chipbtn" disabled={busy} onClick={() => rpc("github_issues", { project_id: project.id }).then(bring).catch(ctx.fail)}>Import GitHub issues</button>
        <label className="chipbtn cursor-pointer">Import Linear CSV
          <input type="file" accept=".csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; f?.text().then((t) => bring(fromLinear(t))); }} />
        </label>
      </section>
    </div>
  );
}

type PR = { number: number; title: string; url: string; createdAt: string };

export function Changelog({ ctx, project, issues, open, ask }: { ctx: Ctx; project: Project; issues: Issue[]; open: (id: number) => void; ask: (text: string) => void }) {
  const [prs, setPrs] = useState<PR[]>([]);
  useEffect(() => { rpc("pr_list", { project_id: project.id, state: "merged" }).then((r) => setPrs(r.prs)).catch(() => setPrs([])); }, [project.id]);
  const done = issues.filter((i) => i.status === "done").sort((a, b) => b.updated.localeCompare(a.updated));
  const days = [...new Set(done.map((i) => i.updated.slice(0, 10)))];
  const notes = [`# ${project.name}: what's new`, ...prs.map((p) => `- ${p.title} (#${p.number})`), ...done.map((i) => `- ${i.title}`)].join("\n");
  const from = `Merged pull requests:\n${prs.slice(0, 30).map((p) => `- ${p.title}`).join("\n") || "(none)"}\nFinished tasks:\n${done.slice(0, 40).map((i) => `- ${i.title}`).join("\n")}`;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">Changelog</h2>
        <button className="chipbtn" onClick={() => navigator.clipboard.writeText(notes).then(() => toast("Release notes copied", "success")).catch(ctx.fail)}>Copy notes</button>
        <button className="chipbtn" onClick={() => ask(`Write release notes for ${project.name} in plain language, grouped into New, Improved and Fixed. Save them as a document with save_document.\n${from}`)}><Icon name="bolt" />Release notes with AI</button>
        <button className="chipbtn" onClick={() => ask(`Write launch posts for X, Reddit and LinkedIn announcing these changes of ${project.name}. Save each with save_marketing: kind content, channel the platform, status planned, full post in notes.\n${from}`)}>✨ Launch posts</button>
      </div>
      {!prs.length && !done.length && <Empty kind="done" text="Nothing shipped yet" hint="Merged pull requests and finished tasks show here." />}
      {!!prs.length && (
        <section className="space-y-1 rounded-2xl border border-line bg-bg p-4">
          <h3 className="font-semibold">Merged pull requests</h3>
          {prs.map((p) => <a key={p.number} className="flex gap-2 hover:text-fg" href={p.url} target="_blank" rel="noreferrer"><span className="text-violet">#{p.number}</span><span className="min-w-0 flex-1 truncate">{p.title}</span><span className="text-xs text-mut">{shortDate(p.createdAt.slice(0, 10))}</span></a>)}
        </section>
      )}
      {days.map((day) => (
        <section key={day} className="space-y-1 border-l-2 border-line pl-4">
          <h3 className="text-xs font-medium text-mut">{shortDate(day)}</h3>
          {done.filter((i) => i.updated.startsWith(day)).map((i) => <button key={i.id} data-issue={i.id} className="flex w-full cursor-pointer gap-2 text-left hover:text-fg" onClick={() => open(i.id)}><span className="text-green">✓</span><span className="min-w-0 flex-1">{i.title}</span><span className="text-xs text-mut">{i.ref}</span></button>)}
        </section>
      ))}
    </div>
  );
}

