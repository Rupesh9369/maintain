"use client";
// The pre-launch checklist, laid out like Documents: topics and files down the side, the page beside them.
import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { Accessibility, Activity, Brain, ChevronRight, CreditCard, Database, FileText, FlaskConical, Gauge, LayoutList, ListPlus, Lock, Scale, Search, ShieldAlert, ShieldCheck, Sparkles, Wallet, type LucideIcon } from "lucide-react";
import { rpc, type Ctx, type Project } from "./api";
import { Empty, Icon, Progress, useStored } from "./ui";

type Row = { key: string; category: string; title: string; done: boolean; files: string[] };
type Detail = { sources: { ref: string; file: string; title: string; text: string }[] };

// each topic's mark and colour
const TOPIC: Record<string, [LucideIcon, string]> = {
  Security: [ShieldCheck, "#eb5757"], "Accounts & sign-in": [Lock, "#d97757"], Database: [Database, "#518bdb"], Payments: [CreditCard, "#27a644"],
  "Advanced security": [ShieldAlert, "#d670d6"], "AI safety & cost": [Wallet, "#d9a441"], Reliability: [Activity, "#27a644"], "Performance & scaling": [Gauge, "#e4f222"],
  Testing: [FlaskConical, "#8b8cf8"], "Privacy & legal": [Scale, "#d0d6e0"], "UX & polish": [Accessibility, "#d670d6"], "SEO & AI search": [Search, "#518bdb"],
  "Working with AI": [Sparkles, "#8b8cf8"], "Product psychology": [Brain, "#d97757"],
};
/** "14-hacker-attacks-ai-app-audit.md" reads as "Hacker attacks ai app audit". */
const fileTitle = (name: string) => {
  const words = name.replace(/\.md$/, "").replace(/^(\d+-)+/, "").replace(/-/g, " ").replace(/\b(ai|ui|ux|seo|gdpr|eula|dmca|rls|oauth|env|api)\b/g, (w) => w.toUpperCase());
  return words[0].toUpperCase() + words.slice(1);
};
const count = (rows: Row[]) => rows.filter((r) => r.done).length;

const Text = ({ md }: { md: string }) => <div className="prose-md text-sm wrap-anywhere"><Markdown remarkPlugins={[gfm]}>{md}</Markdown></div>;

/** A progress circle with the percentage inside. */
const Ring = ({ value, max, size = 76 }: { value: number; max: number; size?: number }) => {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label={`${pct}% done`} className="shrink-0">
      <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-line)" strokeWidth="3" />
      <circle cx="18" cy="18" r="15.9" fill="none" stroke={pct === 100 ? "var(--color-green)" : "var(--color-accent)"} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${pct} 100`} transform="rotate(-90 18 18)" />
      <text x="18" y="21" textAnchor="middle" fill="var(--color-fg)" fontSize="8.5" fontWeight="600">{pct}%</text>
    </svg>
  );
};

function Item({ ctx, project, row, file, toggle }: { ctx: Ctx; project: Project; row: Row; file?: string; toggle: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [open, setOpen] = useState(false);
  const expand = () => {
    setOpen(!open);
    if (!detail) rpc<Detail>("launch_item", { project_id: project.id, key: row.key }).then(setDetail).catch(ctx.fail);
  };
  // on a file's page, that file's wording comes first
  const sources = [...(detail?.sources ?? [])].sort((a, b) => Number(b.file === file) - Number(a.file === file));
  return (
    <li className={`rounded-xl border transition-colors ${open ? "border-smoke bg-raised" : "border-line bg-bg hover:border-smoke"}`}>
      <div className="flex items-center gap-3 px-3 py-2.5">
        <input type="checkbox" className="size-[18px] shrink-0 cursor-pointer" checked={row.done} onChange={toggle} aria-label={row.title} />
        <button className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left" aria-expanded={open} onClick={expand}>
          <span className={`min-w-0 flex-1 ${row.done ? "text-ash line-through" : "text-fg"}`}>{row.title}</span>
          {row.files.length > 1 && <span className="pill">{row.files.length} files</span>}
          <ChevronRight size={14} aria-hidden className={`shrink-0 text-ash transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        {row.key.startsWith("own:") && <button className="iconbtn size-6" aria-label={`Delete ${row.title}`} onClick={() => ctx.act("delete_marketing", { id: Number(row.key.slice(4)) }).catch(() => {})}><Icon name="close" /></button>}
      </div>
      {open && (
        <div className="space-y-4 border-t border-line px-4 py-3 sm:px-11">
          {!detail ? <p className="animate-pulse text-mut">Loading...</p> : sources.map((s) => (
            <section key={s.ref}><p className="mb-1.5 text-xs font-medium text-violet">{s.title} {s.file && <span className="font-normal text-ash">· {fileTitle(s.file)}</span>}</p><Text md={s.text} /></section>
          ))}
        </div>
      )}
    </li>
  );
}

export function LaunchChecklist({ ctx, project, ask }: { ctx: Ctx; project: Project; ask: (text: string) => void }) {
  const [wish, setWish] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  // "all", "own", "topic:<name>" or "file:<name>"
  const [page, setPage] = useStored("launchPage", "all");
  const [doc, setDoc] = useState("");
  const [tab, setTab] = useState<"Checklist" | "Document">("Checklist");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState("all");
  const file = page.startsWith("file:") ? page.slice(5) : "";
  const topic = page.startsWith("topic:") ? page.slice(6) : "";
  useEffect(() => { rpc<Row[]>("launch_checklist", { project_id: project.id }).then(setRows).catch(ctx.fail); }, [project.id, ctx.version]);
  useEffect(() => { rpc<string[]>("launch_docs", { project_id: project.id }).then(setFiles).catch(ctx.fail); }, [project.id]);
  useEffect(() => {
    setDoc("");
    if (file) rpc<{ text: string }>("launch_doc", { project_id: project.id, name: file }).then((r) => setDoc(r.text)).catch(ctx.fail);
  }, [file, project.id]);

  const toggle = (row: Row) => {
    setRows((list) => list!.map((r) => (r.key === row.key ? { ...r, done: !r.done } : r)));
    ctx.act("set_launch_check", { project_id: project.id, keys: row.key, done: !row.done }).catch(() => {});
  };
  if (!rows) return <p className="animate-pulse p-6 text-mut">Loading the checklist...</p>;

  const topics = [...new Set(rows.map((r) => r.category))];
  const here = rows.filter((r) => (topic ? r.category === topic : file ? r.files.includes(file) : page === "own" ? r.key.startsWith("own:") : true));
  const shown = here.filter((r) => (show === "all" || r.done === (show === "done")) && `${r.title} ${r.category}`.toLowerCase().includes(query.toLowerCase()));
  const title = topic || (file ? fileTitle(file) : page === "own" ? "My own points" : "Launch list");
  const go = (next: string) => { setPage(next); setTab("Checklist"); setQuery(""); };
  const link = (key: string, label: string, mark: React.ReactNode, list?: Row[]) => (
    <button key={key} title={label} aria-current={page === key ? "page" : undefined} className={`nav !justify-start gap-2 ${page === key ? "nav-on" : ""}`} onClick={() => go(key)}>
      {mark}<span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {list && <span className={`shrink-0 text-[11px] ${list.length && count(list) === list.length ? "text-green" : "text-ash"}`}>{list.length && count(list) === list.length ? "✓" : `${count(list)}/${list.length}`}</span>}
    </button>
  );
  const heading = (label: string) => <p className="mt-4 px-2 pb-1 text-[11px] font-medium text-ash">{label}</p>;

  return (
    <div className="split flex h-full">
      <nav aria-label="Launch list pages" className="w-60 shrink-0 overflow-y-auto border-r border-line p-2">
        {link("all", "All points", <LayoutList size={14} aria-hidden className="shrink-0 text-accent" />, rows)}
        {link("own", "My own points", <ListPlus size={14} aria-hidden className="shrink-0 text-mut" />, rows.filter((r) => r.key.startsWith("own:")))}
        {heading("Topics")}
        {topics.filter((t) => t !== "My own").map((t) => {
          const [Mark, color] = TOPIC[t] ?? [FileText, "#8a8f98"];
          return link(`topic:${t}`, t, <Mark size={14} aria-hidden className="shrink-0" style={{ color }} />, rows.filter((r) => r.category === t));
        })}
        {heading(`Files · ${files.length}`)}
        {files.map((f) => link(`file:${f}`, fileTitle(f), <FileText size={14} aria-hidden className="shrink-0 text-mut" />, rows.filter((r) => r.files.includes(f))))}
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-4 px-8 py-6">
          <header className="flex items-center gap-4 rounded-2xl border border-line bg-gradient-to-br from-raised to-bg p-4">
            <Ring value={count(here)} max={here.length} />
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl leading-tight font-semibold tracking-[-0.012em]" title={file || undefined}>{title}</h2>
              <p className="text-mut">{`${count(here)} of ${here.length} done · ${here.length - count(here)} to go`}</p>
            </div>
            {here.length > 0 && (
              <button className="chipbtn shrink-0" onClick={() => ask(`Check this project against its launch checklist${topic ? `, category "${topic}"` : file ? `, points from the document ${file}` : ""}. Call launch_checklist (status open), read a point with launch_item, inspect the project's files, and call set_launch_check only for points you verified yourself. Then tell me what is still open and why.`)}><Icon name="bolt" />Check with AI</button>
            )}
          </header>

          <>
              {!file && (
                <section className="space-y-2 rounded-2xl border border-line bg-bg p-3">
                  <form className="flex flex-wrap gap-2" onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    ctx.act("add_launch_point", { project_id: project.id, category: topic, ...Object.fromEntries(new FormData(form)) }).then(() => form.reset()).catch(() => {});
                  }}>
                    <input name="title" required maxLength={300} className="input min-w-48 flex-1" placeholder={topic ? `Add your own point to ${topic}` : "Add your own point"} aria-label="New launch point" />
                    <button className="btn2 shrink-0">Add</button>
                  </form>
                  <form className="flex flex-wrap gap-2" onSubmit={(e) => {
                    e.preventDefault();
                    ask(`Add points to the launch checklist of ${project.name} with add_launch_point${topic ? `, category "${topic}"` : ""}. Put how to do each one in detail, and skip what launch_checklist already has. What I want: ${wish.trim()}`);
                    setWish("");
                  }}>
                    <input className="input min-w-48 flex-1" aria-label="Ask AI for launch points" placeholder="Or tell the AI, e.g. add checks for a mobile app" value={wish} onChange={(e) => setWish(e.target.value)} />
                    <button className="btn shrink-0" disabled={!wish.trim()}>✨ Add with AI</button>
                  </form>
                </section>
              )}
              <div className="flex flex-wrap gap-2">
                {file && (
                  <span role="group" aria-label="View" className="flex rounded-full border border-line p-0.5">
                    {(["Checklist", "Document"] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className="cursor-pointer rounded-full px-3 text-xs text-mut aria-pressed:bg-hover aria-pressed:text-fg">{t}</button>)}
                  </span>
                )}
                {(!file || tab === "Checklist") && (
                  <>
                    <input type="search" className="input min-w-40 flex-1" placeholder="Search these points..." aria-label="Search these points" value={query} onChange={(e) => setQuery(e.target.value)} />
                    <select className="sel" aria-label="Which points" value={show} onChange={(e) => setShow(e.target.value)}>
                      <option value="all">All</option><option value="open">Open</option><option value="done">Done</option>
                    </select>
                  </>
                )}
              </div>
              {file && tab === "Document" ? (
                <article className="rounded-2xl border border-line bg-bg px-8 py-6">{doc ? <Text md={doc} /> : <p className="animate-pulse text-mut">Loading...</p>}</article>
              ) : (
                <>
                  {!shown.length && page !== "own" && <Empty small kind={show === "open" && !query ? "done" : "results"} text={show === "open" && !query ? "All done here" : "No results found"} />}
                  {topics.filter((t) => shown.some((r) => r.category === t)).map((t) => {
                    const all = here.filter((r) => r.category === t);
                    return (
                      <section key={t} className="space-y-1.5">
                        {!topic && page !== "own" && (
                          <div className="pt-2"><Progress label={`${t} · ${count(all)}/${all.length}`} value={count(all)} max={all.length} /></div>
                        )}
                        <ul className="space-y-1.5">{shown.filter((r) => r.category === t).map((r) => <Item key={r.key} ctx={ctx} project={project} row={r} file={file} toggle={() => toggle(r)} />)}</ul>
                      </section>
                    );
                  })}
                </>
              )}
          </>
        </div>
      </div>
    </div>
  );
}
