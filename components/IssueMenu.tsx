"use client";
import { useEffect, useRef, useState } from "react";
import { TYPE, type Ctx, type Issue } from "./api";
import { Icon, memberOptions, priorityOptions, statusOptions, type Option } from "./ui";

export type MenuAt = { x: number; y: number; issue: Issue };

/** Right-click menu for any issue row, card or calendar chip. */
export function IssueMenu({ ctx, at, close, open, build, notify }: {
  ctx: Ctx; at: MenuAt; close: () => void; open: (id: number) => void; build: (i: Issue) => void; notify: (m: string) => void;
}) {
  const i = at.issue;
  const menu = useRef<HTMLDivElement>(null);
  const [sub, setSub] = useState("");

  useEffect(() => {
    const el = menu.current!;
    el.showPopover();
    el.style.left = `${Math.max(8, Math.min(at.x, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(at.y, innerHeight - el.offsetHeight - 8))}px`;
    el.querySelector("button")?.focus();
  }, [at]);

  const act = (action: string, args: object, done?: string) => {
    close();
    ctx.act(action, args).then(() => done && notify(done)).catch(() => {});
  };
  const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA");
  const fields: Record<string, [string, Option[], string | number | null, string]> = {
    status: ["Status", statusOptions, i.status, "update_issue"],
    priority: ["Priority", priorityOptions, i.priority, "update_issue"],
    type: ["Type", Object.entries(TYPE), i.type, "update_issue"],
    assignee_id: ["Assign to", memberOptions(ctx.members), i.assignee_id, "update_issue"],
    due: ["Due date", [[day(0), "Today"], [day(1), "Tomorrow"], [day(7), "Next week"], ["", "No date"]], i.due, "update_issue"],
  };
  const item = (label: React.ReactNode, onClick: () => void, key: string | number, side?: React.ReactNode, danger?: boolean) => (
    <button key={key} role="menuitem" className={`nav py-1.5 ${danger ? "text-coral" : ""}`} onClick={onClick} onMouseEnter={() => setSub("")}>
      <span className="flex items-center gap-2">{label}</span><span className="text-xs text-mut">{side}</span>
    </button>
  );
  // open the side list to the left when there is no room on the right
  const flip = at.x + 420 > innerWidth;

  return (
    <div ref={menu} popover="auto" role="menu" aria-label={`Actions for ${i.ref}`} className="menu w-52 overflow-visible"
      onToggle={(e) => { if (e.newState === "closed") close(); }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <p className="truncate px-3 py-1 text-xs text-mut">{i.ref} · {i.title}</p>
      {item(<><Icon name="expand" />Open</>, () => { close(); open(i.id); }, "open")}
      {Object.entries(fields).map(([key, [label, options, value, action]]) => (
        <div key={key} className="relative" onMouseEnter={() => setSub(key)}>
          <button role="menuitem" aria-haspopup="menu" aria-expanded={sub === key} className={`nav py-1.5 ${sub === key ? "nav-on" : ""}`} onClick={() => setSub(sub === key ? "" : key)}
            onKeyDown={(e) => { if (e.key === "ArrowRight") setSub(key); if (e.key === "ArrowLeft") setSub(""); }}>
            <span>{label}</span><span className="text-xs text-mut">›</span>
          </button>
          {sub === key && (
            <div role="menu" aria-label={label} className={`absolute top-0 z-10 max-h-72 w-48 overflow-y-auto rounded-xl border border-line bg-raised p-1 shadow-card ${flip ? "right-full mr-1" : "left-full ml-1"}`}>
              {options.map(([v, text, icon]) => (
                <button key={v} role="menuitem" className="nav py-1.5" onClick={() => act(action, { id: i.id, [key]: v })}>
                  <span className="flex items-center gap-2">{icon}{text}</span><span className="text-xs text-mut">{String(v) === String(value ?? "") ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      {i.status !== "done" && item(<><Icon name="review" />Mark done</>, () => act("update_issue", { id: i.id, status: "done" }), "done")}
      <hr />
      {item(<><Icon name="play" />Build with AI</>, () => { close(); build(i); }, "build")}
      {item(<><Icon name="plus" />Duplicate</>, () => act("create_issue", { project_id: i.project_id, title: `${i.title} (copy)`, description: i.description, type: i.type, priority: i.priority, labels: i.labels, status: "todo" }, "Duplicated"), "duplicate")}
      {item(<><Icon name="link" />Copy ID and title</>, () => { close(); navigator.clipboard.writeText(`${i.ref} ${i.title}`).then(() => notify("Copied")).catch(ctx.fail); }, "copy")}
      <hr />
      {i.deleted
        ? item(<><Icon name="up" />Restore</>, () => act("restore_issue", { id: i.id }), "restore")
        : item(<><Icon name="trash" />Delete</>, () => act("trash_issue", { id: i.id }, `${i.ref} moved to Trash`), "delete", "Del", true)}
    </div>
  );
}
