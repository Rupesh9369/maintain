"use client";
import dynamic from "next/dynamic";
import AgentAvatar from "@/components/ui/agent-avatar";
import { useEffect, useId, useRef, useState } from "react";
import { CalendarX, Clapperboard, Compass, FileText, FolderOpen, FolderPlus, Inbox, ListChecks, MessageSquare, PartyPopper, SearchX, WifiOff } from "lucide-react";
import { PRIORITY, STATUS, type Member } from "./api";

const PATHS = {
  home: "M3 7.5 8 3l5 4.500V13a1 1 0 0 1-1 1H9.500v-3.500h-3V14H4a1 1 0 0 1-1-1z",
  inbox: "M2.500 9 4 3.500h8L13.500 9v3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1zM2.500 9H6l.700 1.500h2.600L10 9h3.500",
  work: "M5 2.500h6l3 5.500-1.200 2M9 13.500H5L2 8l3-5.500M7.500 7.500l6 2.500-2.600 1-1 2.600z",
  review: "M4 5.500v5M4 5.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3m0 8a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3m8 0a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3m0-3V6a2 2 0 0 0-2-2H8.500L10 2.500M8.500 4 10 5.500",
  search: "M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10m3.500-1.500L14 14",
  issues: "M2.500 5V3.500a1 1 0 0 1 1-1H5m6 0h1.500a1 1 0 0 1 1 1V5m0 6v1.500a1 1 0 0 1-1 1H11m-6 0H3.500a1 1 0 0 1-1-1V11M8 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2",
  box: "M8 2 13.500 5v6L8 14l-5.500-3V5zM2.500 5 8 8l5.500-3M8 8v6",
  trash: "M3 4.500h10M6.500 4V2.500h3V4m-5 .500.700 9h5.600l.700-9",
  compose: "M13 9v3.500a1 1 0 0 1-1 1H3.500a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1H7m5-.800L13.800 4 8 9.800l-2.300.500.500-2.300z",
  filter: "M2.500 4h11M4.500 8h7M6.500 12h3",
  display: "M2.500 5h6m3 0h2m-11 6h2m3 0h6M10 3.500v3M6 9.500v3",
  chat: "M2.500 3.500h11v7.500H7l-3 2.500V11H2.500z",
  code: "M3 4.500 7 8l-4 3.500M8.500 12H13",
  doc: "M4 2.500h5l3.500 3.500v7.500H4zM9 2.500V6h3.500",
  draft: "M9 13.500H3.500v-11h9V7M5.500 5.500h5M5.500 8H8m3.500 5.500 3-3",
  views: "M8 2.500 14 5.500 8 8.500 2 5.500zM2 8.500l6 3 6-3",
  members: "M6 7.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M2 13.500c0-2.200 1.800-3.500 4-3.500s4 1.300 4 3.500m.500-10.700a2.400 2.400 0 0 1 0 4.400M12 10.300c1.200.500 2 1.600 2 3.200",
  bolt: "M9 1.500 3.500 9H8l-1 5.500L12.500 7H8z",
  plus: "M8 3v10M3 8h10",
  dots: "M3.500 8h.01M8 8h.01M12.500 8h.01",
  close: "M4 4l8 8M12 4l-8 8",
  expand: "M9.500 2.500h4v4M13.500 2.500 9 7M6.500 13.500h-4v-4M2.500 13.500 7 9",
  calendar: "M3 3.500h10v10H3zM3 6.500h10M5.500 2v3M10.500 2v3",
  link: "M7 9a2.500 2.500 0 0 0 3.500 0l2-2A2.500 2.500 0 0 0 9 3.500l-.500.500M9 7a2.500 2.500 0 0 0-3.500 0l-2 2A2.500 2.500 0 0 0 7 12.500l.500-.500",
  tag: "M2.500 4.500h8L14 8l-3.500 3.500h-8z",
  play: "M5 3.500 12.500 8 5 12.500z",
  up: "M8 13V3M4 7l4-4 4 4",
  chevron: "M4.500 6 8 9.500 11.500 6",
  grip: "M6 4h.01M6 8h.01M6 12h.01M10 4h.01M10 8h.01M10 12h.01",
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 14 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={name === "dots" || name === "grip" ? 2 : 1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <path d={PATHS[name]} />
  </svg>
);

// Maintain's mark, in white (same drawing as app/icon.svg)
export const Logo = ({ size = 20, className = "" }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 640 640" aria-hidden fill="#fff" className={className}>
    <rect x="0" y="0" width="128" height="640" />
    <rect x="128" y="128" width="128" height="128" />
    <rect x="256" y="256" width="128" height="128" />
    <rect x="384" y="128" width="128" height="128" />
    <rect x="512" y="0" width="128" height="640" />
  </svg>
);

const Mascot3d = dynamic(() => import("@/components/ui/ai-agent-mascot"), { ssr: false });
/** The big living mascot. The box keeps its space while three.js loads. */
export const Maintain = ({ size, state, className = "" }: { size: number; state?: "idle" | "thinking" | "working"; className?: string }) => (
  <div className={`shrink-0 ${className}`} style={{ width: size, height: size }}>
    <Mascot3d size={size} state={state} showTag={false} followPointer />
  </div>
);

/** A project's icon: an uploaded picture, an emoji, or the default box. */
export const Mark = ({ icon, size = 14 }: { icon: string; size?: number }) =>
  icon.startsWith("agent:") ? <AgentAvatar seed={icon.slice(6)} size={Math.round(size * 1.15)} animated={size > 20} className="shrink-0" />
  : icon.startsWith("data:") ? <img src={icon} alt="" width={size} height={size} className="shrink-0 rounded-[3px]" />
  : icon ? <span className="shrink-0 leading-none" style={{ fontSize: size }}>{icon}</span>
  : <Icon name="box" size={size} />;

export const Avatar = ({ name, size = 18 }: { name: string; size?: number }) => (
  <span title={name} className="grid shrink-0 place-items-center rounded-full bg-violet font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.42 }}>
    {name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
  </span>
);

const STATUS_COLOR: Record<string, string> = { backlog: "#62666d", todo: "#d0d6e0", in_progress: "#f2c94c", in_review: "#27a644", done: "#6366f1", canceled: "#8a8f98", duplicate: "#8a8f98" };

export function StatusIcon({ status, size = 14 }: { status: string; size?: number }) {
  const filled = status === "done" || status === "canceled" || status === "duplicate";
  const color = STATUS_COLOR[status] ?? "#8a8f98";
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-label={STATUS[status]} role="img" className="shrink-0">
      <circle cx="8" cy="8" r="6" fill={filled ? color : "none"} stroke={color} strokeWidth="1.5" strokeDasharray={status === "backlog" ? "2 2" : undefined} />
      {status === "in_progress" && <path d="M8 4.500a3.500 3.500 0 0 1 0 7z" fill={color} />}
      {status === "in_review" && <path d="M8 4.500A3.500 3.500 0 1 1 4.500 8H8z" fill={color} />}
      {status === "done" && <path d="m5 8.200 2 2 4-4.200" fill="none" stroke="#08090a" strokeWidth="1.6" />}
      {(status === "canceled" || status === "duplicate") && <path d="m5.800 5.800 4.400 4.400m0-4.400-4.400 4.400" stroke="#08090a" strokeWidth="1.6" />}
    </svg>
  );
}

export function PriorityIcon({ priority }: { priority: number }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-label={PRIORITY[priority]} role="img" className="shrink-0 text-mut" fill="currentColor">
      {priority === 0 && <path d="M2 7.300h3v1.400H2zm4.500 0h3v1.400h-3zm4.500 0h3v1.400h-3z" />}
      {priority === 1 && <><rect x="1.500" y="1.500" width="13" height="13" rx="3" fill="#f2793d" /><path d="M7.200 4h1.600v5H7.200zm0 6.200h1.600v1.700H7.200z" fill="#08090a" /></>}
      {priority === 5 && <><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="#eb5757" /><path d="M5 4h1.6v5H5zm0 6.2h1.6v1.7H5zM9.4 4H11v5H9.4zm0 6.2H11v1.7H9.4z" fill="#08090a" /></>}
      {priority === 6 && <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2.2 2.2" />}
      {priority > 1 && priority < 5 && [0, 1, 2].map((k) => <rect key={k} x={2 + k * 4.5} y={10 - k * 3} width="3" height={4 + k * 3} rx="1" opacity={k < 5 - priority ? 1 : 0.3} />)}
    </svg>
  );
}

export type Option = [value: string | number, label: string, icon?: React.ReactNode];
export const statusOptions: Option[] = Object.entries(STATUS).map(([v, l]) => [v, l, <StatusIcon key={v} status={v} />]);
export const priorityOptions: Option[] = [0, 5, 1, 2, 3, 4, 6].map((i) => [i, PRIORITY[i], <PriorityIcon key={i} priority={i} />]);
const FEATURE_PRIORITY = ["In future", "High", "High", "Medium", "Low", "Must have", "Someday"];
export const priorityName = (type: string, p: number) => (type === "feature" ? FEATURE_PRIORITY : PRIORITY)[p];
export const prioritiesFor = (type: string): Option[] => (type !== "feature" ? priorityOptions : [5, 2, 3, 4, 0].map((i) => [i, FEATURE_PRIORITY[i], <PriorityIcon key={i} priority={i} />]));
export const memberOptions = (members: Member[]): Option[] => [["", "No one"], ...members.map((m) => [m.id, m.name, <Avatar key={m.id} name={m.name} />] as Option)];

/** A button that opens an anchored, filterable menu. Number keys pick an entry. */
export function Picker({ trigger, options, value, onPick, className = "chipbtn", title }: {
  trigger: React.ReactNode; options: Option[]; value?: string | number | null; onPick: (v: string | number) => void; className?: string; title: string;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState("");
  const shown = options.filter((o) => o[1].toLowerCase().includes(filter.toLowerCase()));
  const pick = (v: string | number) => { menu.current?.hidePopover(); onPick(v); };

  function open(e: React.MouseEvent<HTMLButtonElement>) {
    const el = menu.current!;
    if (el.matches(":popover-open")) return el.hidePopover();
    const r = e.currentTarget.getBoundingClientRect();
    setFilter("");
    el.showPopover();
    el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${r.bottom + el.offsetHeight + 8 > innerHeight ? Math.max(8, r.top - el.offsetHeight - 4) : r.bottom + 4}px`;
    el.querySelector("input")?.focus();
  }

  return (
    <>
      <button type="button" className={className} title={title} aria-label={title} aria-haspopup="menu" onClick={open}>{trigger}</button>
      <div ref={menu} id={id} popover="auto" className="menu max-h-80 overflow-y-auto">
        <input className="w-full border-b border-line bg-transparent px-2 py-1.5 outline-none" placeholder={`${title}...`} value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            const digit = !filter && /^[1-9]$/.test(e.key) ? shown[Number(e.key) - 1] : undefined;
            if (digit) { e.preventDefault(); pick(digit[0]); }
            else if (e.key === "Enter") { e.preventDefault(); if (shown[0]) pick(shown[0][0]); }
          }} />
        {shown.map((o, i) => (
          <button type="button" key={o[0]} className="nav mt-0.5" onClick={() => pick(o[0])}>
            <span className="flex min-w-0 items-center gap-2">{o[2]}<span className="truncate">{o[1]}</span></span>
            <span className="text-xs text-mut">{String(o[0]) === String(value ?? "") ? "✓ " : ""}{i < 9 && !filter ? i + 1 : ""}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Drag (or use arrow keys on) the edge of a panel to change its width. */
export function Resizer({ width, set, min, max, label }: { width: number; set: (w: number) => void; min: number; max: number; label: string }) {
  const clamp = (w: number) => set(Math.round(Math.min(max, Math.max(min, w))));
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
      className="z-10 -mx-0.5 w-1 shrink-0 cursor-col-resize touch-none hover:bg-smoke focus:bg-smoke focus:outline-none"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) clamp(e.clientX - e.currentTarget.previousElementSibling!.getBoundingClientRect().left); }}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") clamp(width - 8); if (e.key === "ArrowRight") clamp(width + 8); }} />
  );
}

/** useState that survives reloads. Only used in client-only screens. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s === null ? initial : JSON.parse(s);
    } catch {
      return initial;
    }
  });
  return [value, (next: T) => { setValue(next); localStorage.setItem(key, JSON.stringify(next)); }] as const;
}

// one picture and one line per kind of "nothing here"
const EMPTY: Record<string, [typeof Inbox, string]> = {
  projects: [FolderPlus, "A project keeps your tasks, documents and marketing together."],
  messages: [MessageSquare, "Messages from your AI arrive here."],
  issues: [ListChecks, "Create one, or ask the AI to plan the work."],
  documents: [FileText, "Write notes, specs and plans here."],
  results: [SearchX, "Try another word or clear the filter."],
  upcoming: [CalendarX, "Give something a date and it shows up here."],
  done: [PartyPopper, "Nothing is waiting for you."],
  files: [FolderOpen, "Files in the project folder show here."],
  videos: [Clapperboard, "Add an idea and move it through the stages."],
  offline: [WifiOff, "Your data is safe on this computer."],
  notfound: [Compass, "The link may be old, or it was deleted."],
};
export const Empty = ({ text, action, onAction, kind = "issues", hint, small }: { text: string; action?: string; onAction?: () => void; kind?: keyof typeof EMPTY; hint?: string; small?: boolean }) => {
  const [Art, fallback] = EMPTY[kind];
  return (
    <div className={`flex flex-col items-center justify-center text-center text-mut ${small ? "gap-1.5 p-4" : "h-full gap-3 p-10"}`}>
      <span aria-hidden className={`grid place-items-center rounded-full border border-dashed border-smoke bg-raised text-violet ${small ? "size-10" : "size-20"}`}><Art size={small ? 18 : 32} strokeWidth={1.5} /></span>
      {kind === "notfound" && !small && <p className="text-4xl font-semibold text-fg">404</p>}
      <p className={small ? "" : "text-base font-medium text-fg"}>{text}</p>
      <p className="max-w-xs text-xs">{hint ?? fallback}</p>
      {action && <button className="btn mt-1 rounded-full" onClick={onAction}>{action}</button>}
    </div>
  );
};

/** A bar with its percentage. state colours it. */
export const Progress = ({ value, max = 100, label, state }: { value: number; max?: number; label?: string; state?: "failed" | "running" }) => {
  const pct = max ? Math.round((Math.min(value, max) / max) * 100) : 0;
  return (
    <div className="space-y-1">
      {label !== undefined && <p className="flex justify-between gap-2 text-xs text-mut"><span className="min-w-0 truncate">{label}</span><span>{state === "failed" ? "Failed" : `${pct}%`}</span></p>}
      <div role="progressbar" aria-label={label ?? "Progress"} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full transition-[width] duration-300 ${state === "failed" ? "bg-coral" : pct === 100 ? "bg-green" : "bg-violet"} ${state === "running" ? "animate-pulse" : ""}`} style={{ width: `${state === "failed" ? 100 : pct}%` }} />
      </div>
    </div>
  );
};

type Up = { id: number; name: string; pct: number; failed?: boolean };
let uploads = 0;
/** PUT a file while showing its progress with the toasts (fetch cannot report upload progress). */
export function upload<T = unknown>(url: string, file: File) {
  const id = ++uploads;
  const tell = (pct: number, failed?: boolean) => window.dispatchEvent(new CustomEvent("upload", { detail: { id, name: file.name, pct, failed } }));
  return new Promise<T>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("content-type", "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && tell(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    const fail = (message: string) => { tell(0, true); reject(new Error(message)); };
    x.onerror = () => fail("Upload failed");
    x.onload = () => {
      let data: any = null;
      try { data = JSON.parse(x.responseText); } catch {}
      if (x.status >= 300) return fail(data?.error ?? "Upload failed");
      tell(100);
      resolve(data);
    };
    tell(0);
    x.send(file);
  });
}

export const Loading = () => (
  <div role="status" className="flex h-screen flex-col items-center justify-center gap-5 bg-panel text-mut">
    <Logo size={34} className="animate-pulse" />
    Loading your workspace...
  </div>
);

// ---- toasts: call toast() from anywhere; <Toasts /> is mounted once
export type ToastKind = "success" | "failed" | "info";
export const toast = (text: string, kind: ToastKind = "info") => window.dispatchEvent(new CustomEvent("toast", { detail: { text, kind } }));

export function Toasts() {
  const [list, setList] = useState<{ id: number; text: string; kind: ToastKind }[]>([]);
  const [files, setFiles] = useState<Up[]>([]);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const change = () => setOffline(!navigator.onLine);
    const progress = (e: Event) => {
      const up = (e as CustomEvent<Up>).detail;
      setFiles((l) => [...l.filter((x) => x.id !== up.id), up]);
      if (up.pct === 100 || up.failed) setTimeout(() => setFiles((l) => l.filter((x) => x.id !== up.id)), 2500);
    };
    change();
    const events: [string, EventListener][] = [["online", change], ["offline", change], ["upload", progress]];
    events.forEach(([n, f]) => window.addEventListener(n, f));
    return () => events.forEach(([n, f]) => window.removeEventListener(n, f));
  }, []);
  useEffect(() => {
    let next = 0;
    const add = (e: Event) => {
      const id = ++next;
      const item = { id, ...(e as CustomEvent<{ text: string; kind: ToastKind }>).detail };
      setList((l) => [...l.filter((x) => x.text !== item.text), item].slice(-4));
      // errors stay until dismissed
      if (item.kind !== "failed") setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4000);
    };
    window.addEventListener("toast", add);
    return () => window.removeEventListener("toast", add);
  }, []);
  return (
    <div className="toasts" aria-live="polite">
      {offline && <div className="toast" role="alert"><WifiOff size={16} className="text-coral" /><span className="flex-1">No internet connection. Your work is still saved on this computer; online AI models need the connection.</span></div>}
      {files.map((f) => <div key={f.id} className="toast block"><Progress label={`Uploading ${f.name}`} value={f.pct} state={f.failed ? "failed" : f.pct < 100 ? "running" : undefined} /></div>)}
      {list.map((t) => (
        <div key={t.id} className="toast" role={t.kind === "failed" ? "alert" : "status"}>
          <span aria-hidden className={t.kind === "failed" ? "text-coral" : t.kind === "success" ? "text-green" : "text-violet"}>{t.kind === "failed" ? "✕" : t.kind === "success" ? "✓" : "ℹ"}</span>
          <span className="min-w-0 flex-1 wrap-anywhere">{t.text}</span>
          <button className="cursor-pointer text-mut hover:text-fg" aria-label="Dismiss" onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}

/** Our own "are you sure?" box. Resolves true only when the action button is pressed. */
export function sure(message: string, action = /\bpush\b/i.test(message) ? "Push" : /disconnect|revoke/i.test(message) ? "Disconnect" : "Delete") {
  return new Promise<boolean>((resolve) => {
    const d = document.createElement("dialog");
    d.className = "ask";
    d.innerHTML = `<h2 class="mb-1 font-semibold">Are you sure?</h2><p class="mb-4 whitespace-pre-wrap wrap-anywhere text-mut"></p><form method="dialog" class="flex justify-end gap-2"><button class="btn2" value="no" autofocus>Cancel</button><button class="btn !bg-coral !text-white" value="yes"></button></form>`;
    d.querySelector("p")!.textContent = message;
    d.querySelector('[value="yes"]')!.textContent = action;
    d.onclose = () => { resolve(d.returnValue === "yes"); d.remove(); };
    document.body.append(d);
    d.showModal();
  });
}

// ---- status and file badges
const BADGES: Record<string, [string, string]> = {
  pending: ["◌", "#d9a441"], "in progress": ["◐", "#e4f222"], "in review": ["◔", "#8b8cf8"], success: ["✓", "#27a644"], failed: ["✕", "#eb5757"],
  stopped: ["■", "#8a8f98"], expired: ["⌛", "#8a8f98"], submitted: ["↑", "#518bdb"], published: ["●", "#27a644"], planning: ["◷", "#518bdb"],
  draft: ["✎", "#8a8f98"], protected: ["⛨", "#8b8cf8"], live: ["◉", "#eb5757"], "safety check failed": ["⚠", "#eb5757"],
};
const chip = (mark: string, color: string, text: string, title?: string) => (
  <span title={title} className="inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-px text-[11px] font-medium whitespace-nowrap" style={{ color, borderColor: `${color}55`, background: `${color}14` }}>
    <span aria-hidden>{mark}</span><span className="truncate">{text}</span>
  </span>
);
export const Badge = ({ status }: { status: string }) => chip(BADGES[status]?.[0] ?? "•", BADGES[status]?.[1] ?? "#8a8f98", status[0].toUpperCase() + status.slice(1));

const EXT_COLOR: Record<string, string> = { pdf: "#eb5757", doc: "#518bdb", docx: "#518bdb", txt: "#d0d6e0", md: "#8b8cf8", csv: "#27a644", json: "#d9a441", xml: "#d97757", png: "#d670d6", jpg: "#d670d6", jpeg: "#d670d6", gif: "#d670d6", webp: "#d670d6" };
export const FileBadge = ({ name }: { name: string }) => {
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return chip((ext || "dir").toUpperCase().slice(0, 4), EXT_COLOR[ext] ?? "#8a8f98", name, name);
};

/** A short burst of paper when a task is finished. */
export function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas");
  c.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:70";
  c.setAttribute("aria-hidden", "true");
  const w = (c.width = innerWidth), h = (c.height = innerHeight);
  document.body.append(c);
  const g = c.getContext("2d")!;
  const colors = ["#e4f222", "#8b8cf8", "#27a644", "#eb5757", "#518bdb", "#ffffff"];
  const bits = Array.from({ length: 160 }, (_, i) => ({ x: w / 2, y: h * 0.62, vx: (Math.random() - 0.5) * 17, vy: -7 - Math.random() * 13, r: Math.random() * 6, color: colors[i % colors.length] }));
  const started = performance.now();
  const frame = (now: number) => {
    const age = now - started;
    if (age > 1800) return c.remove();
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.min(1, (1800 - age) / 500);
    for (const b of bits) {
      b.vy += 0.38; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += 0.2;
      g.fillStyle = b.color;
      g.fillRect(b.x, b.y, 7, 4 + 5 * Math.abs(Math.sin(b.r)));
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
