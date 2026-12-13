"use client";
import { useEffect, useRef, useState } from "react";
import { rpc, type Ctx, type Issue } from "./api";
import { Icon, memberOptions, priorityOptions, StatusIcon, statusOptions, type IconName, type Option } from "./ui";

export type Command = { group: string; label: string; icon: IconName; keys?: string; run: () => void };
export type PickKind = "assign" | "status" | "priority" | "labels";

/** Ctrl+K: commands, issue search, and the pickers for the selected issues. */
export function Palette({ ctx, targets, start, commands, open, openProject, close }: {
  ctx: Ctx; targets: Issue[]; start?: PickKind; commands: Command[]; open: (id: number) => void; openProject: (id: number, tab?: string) => void; close: () => void;
}) {
  const [step, setStep] = useState<PickKind | undefined>(start);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<any>(null);
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!query.trim() || step) return setFound(null);
    let stale = false;
    const t = setTimeout(() => rpc("search", { workspace_id: ctx.wsId, query }).then((r) => { if (!stale) setFound(r); }).catch(ctx.fail), 150);
    return () => { stale = true; clearTimeout(t); };
  }, [query, step]);

  const apply = (patch: object) => {
    close();
    Promise.all(targets.map((t) => ctx.act("update_issue", { id: t.id, ...patch }))).catch(() => {});
  };
  const go = (next: PickKind) => () => { setStep(next); setQuery(""); setAt(0); };
  const picks = (options: Option[], field: string) =>
    options.map((o) => ({ group: "", label: o[1], node: o[2], keys: "", run: () => apply({ [field]: o[0] }) }));

  const name = targets.length === 1 ? `${targets[0].ref} ${targets[0].title}` : `${targets.length} issues`;
  const mine = targets.every((t) => t.assignee_id === ctx.me);
  const issueCommands: Command[] = targets.length ? [
    { group: name, label: "Assign to...", icon: "members", keys: "A", run: go("assign") },
    { group: name, label: mine ? "Un-assign from me" : "Assign to me", icon: "members", keys: "I", run: () => apply({ assignee_id: mine ? "" : ctx.me }) },
    { group: name, label: "Change status...", icon: "issues", keys: "S", run: go("status") },
    { group: name, label: "Set priority...", icon: "filter", keys: "P", run: go("priority") },
    { group: name, label: "Add labels...", icon: "tag", keys: "L", run: go("labels") },
  ] : [];

  const q = query.toLowerCase();
  const results = (group: string, rows: any[] | undefined, row: (x: any) => [string, React.ReactNode, () => void]) =>
    (rows ?? []).slice(0, 8).map((x) => {
      const [label, node, go] = row(x);
      return { group, label, node, keys: "", run: () => { close(); go(); } };
    });
  const items =
    step === "status" ? picks(statusOptions, "status") :
    step === "priority" ? picks(priorityOptions, "priority") :
    step === "assign" ? picks(memberOptions(ctx.members), "assignee_id") :
    step === "labels" ? (query.trim() ? [{ group: "", label: `Set labels to "${query}"`, node: <Icon name="tag" />, keys: "Enter", run: () => apply({ labels: query }) }] : []) :
    [
      ...[...issueCommands, ...commands].map((c) => ({ ...c, node: <Icon name={c.icon} />, keys: c.keys ?? "" })),
      ...results("Issues", found?.issues, (i) => [`${i.ref} ${i.title}`, <StatusIcon status={i.status} />, () => open(i.id)]),
      ...results("Found projects", found?.projects, (p) => [p.name, <Icon name="box" />, () => openProject(p.id)]),
      ...results("Documents", found?.documents, (d) => [d.title, <Icon name="doc" />, () => openProject(d.project_id ?? ctx.projects[0]?.id, "documents")]),
      ...results("Comments", found?.comments, (c) => [`${c.ref} ${c.body}`, <Icon name="chat" />, () => open(c.issue_id)]),
      ...results("Files", found?.files, (f) => [`${f.path} · ${f.project_name}`, <Icon name="code" />, () => openProject(f.project_id, "files")]),
    ];
  const searched = ["Issues", "Found projects", "Documents", "Comments", "Files"];
  const shown = step === "labels" ? items : items.filter((i) => searched.includes(i.group) || i.label.toLowerCase().includes(q));
  const current = Math.min(at, Math.max(0, shown.length - 1));
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [current]);

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label="Command menu" className="spotlight w-full max-w-2xl overflow-hidden rounded-2xl border border-smoke">
        <div className="flex items-center gap-3 border-b border-line px-5 text-mut">
        <Icon name="search" size={20} />
        <input autoFocus className="w-full bg-transparent py-4 text-lg text-fg outline-none" aria-label="Command or search"
          placeholder={step === "labels" ? "Type labels, separated by commas" : step ? "Choose..." : "Search anything or type a command..."} value={query}
          onChange={(e) => { setQuery(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAt((current + 1) % (shown.length || 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setAt((current - 1 + shown.length) % (shown.length || 1)); }
            else if (e.key === "Enter") { e.preventDefault(); shown[current]?.run(); }
            else if (e.key === "Backspace" && !query && step) setStep(undefined);
          }} />
        <kbd className="pill">Esc</kbd>
        </div>
        <div ref={list} role="listbox" className="max-h-96 overflow-y-auto p-1">
          {shown.map((item, i) => (
            <div key={i}>
              {item.group && item.group !== shown[i - 1]?.group && <p className="truncate px-2 pt-2 pb-1 text-xs text-mut">{item.group}</p>}
              <button role="option" aria-selected={i === current} className={`nav py-1.5 ${i === current ? "nav-on" : ""}`} onMouseMove={() => setAt(i)} onClick={item.run}>
                <span className="flex min-w-0 items-center gap-2">{item.node}<span className="truncate">{item.label}</span></span>
                <span className="text-xs text-mut">{item.keys}</span>
              </button>
            </div>
          ))}
          {!shown.length && step !== "labels" && <p className="p-3 text-mut">No results</p>}
        </div>
      </div>
    </div>
  );
}
