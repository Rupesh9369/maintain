"use client";
// A small right-click menu for anything that is not an issue.
import { useEffect, useRef } from "react";

export type MenuItem = { label: string; run: () => void; danger?: boolean };
export type Menu = { x: number; y: number; title: string; items: MenuItem[] };

export function ContextMenu({ menu, close }: { menu: Menu; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showPopover();
    el.style.left = `${Math.max(8, Math.min(menu.x, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(menu.y, innerHeight - el.offsetHeight - 8))}px`;
    el.querySelector("button")?.focus();
  }, [menu]);
  return (
    <div ref={ref} popover="auto" role="menu" aria-label={menu.title} className="menu w-52" onToggle={(e) => { if (e.newState === "closed") close(); }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <p className="truncate px-3 py-1 text-xs text-mut">{menu.title}</p>
      {menu.items.map((i) => (
        <button key={i.label} role="menuitem" className={`nav py-1.5 ${i.danger ? "text-coral" : ""}`} onClick={() => { close(); i.run(); }}>{i.label}</button>
      ))}
    </div>
  );
}
