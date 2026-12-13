"use client";
// The month calendar shared by issues and the marketing planner, and the date field built on it.
import { useId, useRef, useState } from "react";
import { shortDate } from "./api";

export const iso = (d: Date) => d.toLocaleDateString("en-CA");
export type CalItem = { key: string | number; date: string; node: React.ReactNode };

function useMonth(start?: string) {
  const [month, setMonth] = useState(() => { const d = start ? new Date(`${start}T00:00`) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const first = new Date(month);
  first.setDate(1 - ((month.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, n) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + n));
  return { month, days, shift: (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)), today: () => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)) };
}

function Head({ cal }: { cal: ReturnType<typeof useMonth> }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <button type="button" className="btn2 py-0.5" aria-label="Previous month" onClick={() => cal.shift(-1)}>‹</button>
      <span className="flex-1 text-center font-medium text-fg">{cal.month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
      <button type="button" className="btn2 py-0.5 text-xs" onClick={cal.today}>Today</button>
      <button type="button" className="btn2 py-0.5" aria-label="Next month" onClick={() => cal.shift(1)}>›</button>
    </div>
  );
}
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Items sit on their date; drop one on a day to move it. `drag` is the data type the items carry. */
export function MonthGrid({ items, drag, move }: { items: CalItem[]; drag: string; move: (id: number, date: string) => void }) {
  const cal = useMonth();
  const [over, setOver] = useState("");
  const today = iso(new Date());
  return (
    <div className="month flex h-full min-h-[34rem] flex-col p-2">
      <Head cal={cal} />
      <div className="grid grid-cols-7 text-xs text-mut">{WEEK.map((d) => <span key={d} className="px-1">{d}</span>)}</div>
      <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden rounded-lg border border-line bg-line">
        {cal.days.map((d) => {
          const day = iso(d);
          return (
            <div key={day} onDragOver={(e) => { e.preventDefault(); setOver(day); }} onDragLeave={() => setOver("")}
              onDrop={(e) => { e.preventDefault(); setOver(""); const id = Number(e.dataTransfer.getData(drag)); if (id) move(id, day); }}
              className={`min-h-0 space-y-0.5 overflow-y-auto p-1 ${over === day ? "bg-hover" : "bg-panel"}`}>
              <span className={`text-xs ${day === today ? "rounded-full bg-accent px-1.5 text-bg" : d.getMonth() === cal.month.getMonth() ? "text-mut" : "text-ash"}`}>{d.getDate()}</span>
              {items.filter((i) => i.date === day).map((i) => <div key={i.key}>{i.node}</div>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Our own date picker, in place of the browser's grey popup. Inside a form it posts `name`. */
export function DateField({ value, onChange, name, label }: { value?: string; onChange?: (v: string) => void; name?: string; label: string }) {
  const [own, setOwn] = useState("");
  const picked = value ?? own;
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const cal = useMonth(picked);
  const pick = (v: string) => { box.current?.hidePopover(); setOwn(v); onChange?.(v); };
  return (
    <>
      <button type="button" className="sel flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap" aria-label={label} onClick={(e) => {
        const el = box.current!;
        const r = e.currentTarget.getBoundingClientRect();
        el.togglePopover();
        el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`;
        el.style.top = `${r.bottom + el.offsetHeight + 8 > innerHeight ? Math.max(8, r.top - el.offsetHeight - 4) : r.bottom + 4}px`;
      }}>📅 {picked ? shortDate(picked) : label}</button>
      {name && <input type="hidden" name={name} value={picked} />}
      <div ref={box} id={id} popover="auto" className="menu w-72 p-3">
        <Head cal={cal} />
        <div className="grid grid-cols-7 text-center text-[11px] text-ash">{WEEK.map((d) => <span key={d}>{d.slice(0, 2)}</span>)}</div>
        <div className="grid grid-cols-7 gap-0.5">
          {cal.days.map((d) => (
            <button type="button" key={iso(d)} onClick={() => pick(iso(d))} aria-pressed={iso(d) === picked}
              className={`cursor-pointer rounded-md py-1 text-xs hover:bg-hover aria-pressed:bg-accent aria-pressed:text-bg ${iso(d) === iso(new Date()) ? "border border-violet" : ""} ${d.getMonth() === cal.month.getMonth() ? "text-mist" : "text-ash"}`}>{d.getDate()}</button>
          ))}
        </div>
        {picked && <button type="button" className="mt-2 cursor-pointer text-xs text-mut hover:text-fg" onClick={() => pick("")}>Clear date</button>}
      </div>
    </>
  );
}
