"use client";
import { useEffect, useMemo, useState } from "react";
import hljs from "highlight.js/lib/common";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import "highlight.js/styles/github-dark.css";
import { rpc, type Ctx, type Project } from "./api";
import { ChevronRight, File as FileIcon, FileCode, FileCog, FileImage, FileText, Folder, FolderOpen, Sheet } from "lucide-react";
import { Empty, Icon } from "./ui";

type Entry = { name: string; dir: boolean; path: string };
type Change = { state: string; path: string; added: number; removed: number };
const STATE: Record<string, [string, string]> = { A: ["new", "text-green"], M: ["changed", "text-accent"], D: ["deleted", "text-coral"] };

const ICONS: [RegExp, typeof FileIcon, string][] = [
  [/\.(tsx?|jsx?|mjs|cjs|py|go|rs|java|cs?|cpp|php|rb|sh|ps1|sql)$/i, FileCode, "text-violet"], [/\.(json|ya?ml|toml|xml|ini|env)$/i, FileCog, "text-accent"],
  [/\.(md|mdx|txt|pdf|docx?)$/i, FileText, "text-mist"], [/\.(png|jpe?g|gif|webp|svg|ico)$/i, FileImage, "text-green"], [/\.(csv|tsv|xlsx?)$/i, Sheet, "text-green"],
];
const FileMark = ({ name }: { name: string }) => {
  const [, Art, color] = ICONS.find(([re]) => re.test(name)) ?? [null, FileIcon, "text-mut"];
  return <Art aria-hidden size={14} className={`shrink-0 ${color}`} />;
};

function Tree({ projectId, path, version, changes, current, filter, pick, onError }: {
  projectId: number; path: string; version: number; changes: Change[]; current: string; filter: string; pick: (p: string) => void; onError: (e: Error) => void;
}) {
  const [items, setItems] = useState<Entry[] | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => { rpc("list_files", { project_id: projectId, path }).then(setItems).catch(onError); }, [projectId, path, version]);
  if (!items) return <p className="animate-pulse px-3 py-1 text-xs text-ash">Loading...</p>;
  // the filter narrows what is loaded; folders stay so you can look inside them
  const shown = items.filter((e) => e.name !== ".maintain-uploads").filter((e) => e.dir || e.name.toLowerCase().includes(filter.toLowerCase())).sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
  if (!shown.length) return path ? <p className="px-3 py-1 text-xs text-ash">{filter ? "No match" : "Empty folder"}</p> : <Empty small kind={filter ? "results" : "files"} text={filter ? "No results found" : "No files yet"} />;
  return (
    <ul className={path ? "ml-3.5 border-l border-line pl-1" : ""}>
      {shown.map((e) => {
        const change = changes.find((c) => c.path === e.path);
        const inside = e.dir && changes.some((c) => c.path.startsWith(e.path + "/"));
        return (
          <li key={e.path}>
            <button className={`nav !justify-start gap-1.5 ${current === e.path ? "nav-on" : ""}`} aria-expanded={e.dir ? !!open[e.path] : undefined}
              onClick={() => (e.dir ? setOpen({ ...open, [e.path]: !open[e.path] }) : pick(e.path))}>
              {e.dir ? <><ChevronRight aria-hidden size={12} className={`shrink-0 text-ash transition-transform ${open[e.path] ? "rotate-90" : ""}`} />{open[e.path] ? <FolderOpen aria-hidden size={14} className="shrink-0 text-accent" /> : <Folder aria-hidden size={14} className="shrink-0 text-accent" />}</>
                : <><span className="w-3 shrink-0" /><FileMark name={e.name} /></>}
              <span className={`min-w-0 flex-1 truncate text-left ${change ? STATE[change.state]?.[1] ?? "" : ""}`}>{e.name}</span>
              {change && <span className={`text-[11px] ${STATE[change.state]?.[1]}`}>{change.state}</span>}
              {inside && <span className="size-1.5 shrink-0 rounded-full bg-accent" />}
            </button>
            {e.dir && open[e.path] && <Tree projectId={projectId} path={e.path} version={version} changes={changes} current={current} filter={filter} pick={pick} onError={onError} />}
          </li>
        );
      })}
    </ul>
  );
}

function Code({ path, text }: { path: string; text: string }) {
  // highlight.js escapes the source, so the HTML it returns is safe to insert
  const html = useMemo(() => {
    const ext = path.split(".").pop()!.toLowerCase();
    const language = hljs.getLanguage(ext) ? ext : "";
    if (language) return hljs.highlight(text, { language }).value;
    return text.length < 100_000 ? hljs.highlightAuto(text).value : text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  }, [path, text]);
  return (
    <div className="flex font-mono text-xs leading-5">
      <pre aria-hidden className="shrink-0 border-r border-line px-3 py-3 text-right text-ash select-none">{text.split("\n").map((_, i) => i + 1).join("\n")}</pre>
      <pre className="min-w-0 flex-1 p-3"><code className="hljs !bg-transparent !p-0" dangerouslySetInnerHTML={{ __html: html }} /></pre>
    </div>
  );
}

/** Unified diff with added lines in green and removed lines in red. */
function Diff({ text }: { text: string }) {
  const lines = text.split("\n");
  const from = lines.findIndex((l) => l.startsWith("@@"));
  if (from < 0) return <p className="p-4 text-mut">{text ? "A binary or empty file changed." : "No changes to this file."}</p>;
  // line numbers come from each "@@ -old +new @@" header and count on from there
  let before = 0, after = 0;
  const rows = lines.slice(from).filter((l, i, all) => i < all.length - 1 || l).map((l) => {
    const head = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l);
    if (head) { before = Number(head[1]); after = Number(head[2]); return { l, a: "", b: "" }; }
    if (l.startsWith("+")) return { l, a: "", b: after++ };
    if (l.startsWith("-")) return { l, a: before++, b: "" };
    if (l.startsWith("\\")) return { l, a: "", b: "" };
    return { l, a: before++, b: after++ };
  });
  return (
    <div className="min-w-max py-2 font-mono text-xs leading-5">
      {rows.map(({ l, a, b }, i) => (
        <div key={i} className={`flex ${l.startsWith("+") ? "bg-green/15 text-green" : l.startsWith("-") ? "bg-coral/15 text-coral" : l.startsWith("@@") ? "text-violet" : "text-mut"}`}>
          <span aria-hidden className="w-12 shrink-0 pr-2 text-right text-ash select-none">{a}</span>
          <span aria-hidden className="w-12 shrink-0 border-r border-line pr-2 text-right text-ash select-none">{b}</span>
          <span className="px-3 whitespace-pre">{l || " "}</span>
        </div>
      ))}
    </div>
  );
}

export function Files({ ctx, project }: { ctx: Ctx; project: Project }) {
  const [path, setPath] = useState("");
  const [content, setContent] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [changes, setChanges] = useState<Change[]>([]);
  const [diff, setDiff] = useState("");
  const [mode, setMode] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const saveFile = (file: string, content: string) => ctx.act("write_file", { project_id: project.id, path: file, content }).then(() => { setEditing(null); setContent(content); }).catch(() => {});
  const markdown = /\.(md|markdown|mdx)$/i.test(path);
  const change = changes.find((c) => c.path === path);
  const added = diff.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).length;
  const removed = diff.split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---")).length;
  const fail = (e: Error) => ctx.fail(e);

  useEffect(() => { rpc("changed_files", { project_id: project.id }).then(setChanges).catch(fail); }, [project.id, ctx.version]);
  useEffect(() => {
    if (!path) return;
    let stale = false;
    rpc("read_file", { project_id: project.id, path }).then((r) => { if (!stale) { setContent(r.content); setProblem(""); } })
      .catch((e) => { if (!stale) { setContent(null); setProblem(e.message); } });
    rpc("file_diff", { project_id: project.id, path }).then((r) => { if (!stale) setDiff(r.diff); }).catch(fail);
    return () => { stale = true; };
  }, [project.id, path, ctx.version]);

  const pick = (p: string) => { setPath(p); setContent(null); setDiff(""); setMode(""); setEditing(null); };
  const newFile = () => {
    const name = prompt("New file path inside the project folder, e.g. notes/todo.md")?.trim();
    if (name) ctx.act("write_file", { project_id: project.id, path: name, content: "" }).then(() => { pick(name); setMode("code"); setEditing(""); }).catch(() => {});
  };
  const modes = [...(markdown ? ["preview"] : []), "code", ...(change ? ["changes"] : [])];
  const shown = modes.includes(mode) ? mode : change?.state === "D" ? "changes" : modes[0];

  return (
    <div className="split flex h-full">
      <div className="w-80 shrink-0 overflow-auto border-r border-line p-2">
        {changes.length > 0 && (
          <div className="mb-2 rounded-md border border-line bg-bg p-1">
            <div className="flex items-center justify-between px-2 py-1 text-xs text-mut">
              <span>{changes.length} changed <span className="text-green">+{changes.reduce((n, c) => n + c.added, 0)}</span> <span className="text-coral">−{changes.reduce((n, c) => n + c.removed, 0)}</span></span>
              <button className="cursor-pointer hover:text-fg" onClick={() => ctx.act("mark_seen", { project_id: project.id }).catch(() => {})}>Mark all seen</button>
            </div>
            <div className="max-h-44 overflow-y-auto">
              {changes.map((c) => (
                <button key={c.path} className={`nav ${path === c.path ? "nav-on" : ""}`} onClick={() => { pick(c.path); setMode("changes"); }}>
                  <span className="min-w-0 truncate" title={c.path}>{c.path}</span>
                  <span className="shrink-0 font-mono text-[11px]"><span className="text-green">+{c.added}</span> <span className="text-coral">−{c.removed}</span></span>
                  <span className={`shrink-0 text-[11px] ${STATE[c.state]?.[1]}`}>{STATE[c.state]?.[0] ?? c.state}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <input className="input mb-1 py-1 text-xs" type="search" placeholder="Filter files..." aria-label="Filter files" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button className="nav text-mut" onClick={newFile}><span>+ New file</span></button>
        <Tree projectId={project.id} path="" version={ctx.version} changes={changes} current={path} filter={filter} pick={pick} onError={fail} />
      </div>

      <div className="min-w-0 flex-1 overflow-auto">
        {!path ? <p className="p-6 text-mut">Select a file. Changes since you last pressed “Mark all seen” show in colour.</p> : (
          <>
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-side px-4 py-1.5">
              <Icon name="doc" /><span className="min-w-0 truncate text-mut">{path}</span>
              {change && <span className="font-mono text-xs"><span className="text-green">+{added}</span> <span className="text-coral">−{removed}</span></span>}
              {content !== null && shown === "code" && (editing === null
                ? <button className="btn2 ml-auto py-0 text-xs" onClick={() => setEditing(content)}>Edit</button>
                : <span className="ml-auto flex gap-1"><button className="btn2 py-0 text-xs" onClick={() => setEditing(null)}>Cancel</button><button className="btn py-0 text-xs" onClick={() => saveFile(path, editing)}>Save</button></span>)}
              <span role="group" aria-label="View" className="ml-auto flex rounded-full border border-line p-0.5">
                {modes.map((m) => <button key={m} aria-pressed={shown === m} onClick={() => setMode(m)} className="cursor-pointer rounded-full px-2.5 text-xs capitalize text-mut aria-pressed:bg-hover aria-pressed:text-fg">{m}</button>)}
              </span>
            </div>
            {shown === "changes" ? <Diff text={diff} />
              : problem ? <p className="p-4 text-mut">{problem}</p>
              : content === null ? <p className="p-4 text-mut">Loading...</p>
              : shown === "preview" ? <div className="prose-md mx-auto max-w-3xl p-6"><Markdown remarkPlugins={[gfm]}>{content}</Markdown></div>
              : editing !== null ? <textarea autoFocus aria-label="File text" spellCheck={false} className="h-[calc(100%-2.5rem)] w-full resize-none bg-transparent p-3 font-mono text-xs leading-5 outline-none" value={editing} onChange={(e) => setEditing(e.target.value)} />
              : <Code path={path} text={content} />}
          </>
        )}
      </div>
    </div>
  );
}
