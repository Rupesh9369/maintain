"use client";
// AI automations of a project: a gallery of ready ones, a short chat-like setup, and the ones you have.
import { useEffect, useState } from "react";
import { ArrowUp, Bug, CalendarDays, FileText, Megaphone, MessageSquare, Package, ShieldAlert, Sparkles, X, type LucideIcon } from "lucide-react";
import { rpc, type Ctx, type Project } from "./api";
import { ModelChips, useChoice } from "./Compose";
import { Voice } from "./ComposerExtras";
import { Badge, Empty, Icon, sure, toast } from "./ui";

const TRIGGERS: [string, string][] = [
  ["new_bug", "When a new error is filed"], ["new_security", "When a security issue is filed"], ["new_request", "When a team request arrives"], ["new_feature", "When a feature is added"],
  ["in_review", "When something goes to review"], ["rejected", "When a review is rejected"], ["daily", "Every day"], ["weekly", "Every week"], ["manual", "Only when I press Run"],
];
const triggerName = (t: string) => TRIGGERS.find((x) => x[0] === t)?.[1] ?? t;

type Template = { name: string; tab: string; about: string; trigger: string; action: string; edit: boolean; icon: LucideIcon; color: string; instructions: string };
const TEMPLATES: Template[] = [
  { name: "Autofix errors", tab: "Engineering", about: "Investigates a new error and fixes it when the cause is clear.", trigger: "new_bug", action: "Fix the code", edit: true, icon: Bug, color: "#22d3ee",
    instructions: "Investigate the error. If the cause is clear, fix it with the smallest change, then set the issue to in_review. If it is not clear, leave the code alone and write what you found." },
  { name: "Rework rejected reviews", tab: "Engineering", about: "Reads why you rejected the work and does it again.", trigger: "rejected", action: "Redo and resubmit", edit: true, icon: Sparkles, color: "#8b8cf8",
    instructions: "Read the rejection reason in the comments, fix exactly that, then set the issue to in_review." },
  { name: "Review helper", tab: "Triage", about: "Checks work waiting for review and tells you what is wrong or ready.", trigger: "in_review", action: "Write a review", edit: false, icon: MessageSquare, color: "#6366f1",
    instructions: "Compare the work with what the issue asked for. List problems with file and line, or say it is ready to approve." },
  { name: "Triage new requests", tab: "Triage", about: "Sets priority and labels, and spots duplicates.", trigger: "new_request", action: "Sort it", edit: false, icon: Megaphone, color: "#f97316",
    instructions: "Set a sensible priority and labels with update_issue. If another issue already asks for the same thing, say which one." },
  { name: "Weekly wrap", tab: "Reporting", about: "Summarizes what got done this week.", trigger: "weekly", action: "Write a summary", edit: false, icon: CalendarDays, color: "#d0d6e0",
    instructions: "Summarize what was finished in the last seven days, what is still open and what is at risk. Keep it short." },
  { name: "Project hygiene", tab: "Reporting", about: "Finds stale work, missing details and overdue tasks.", trigger: "weekly", action: "List what to tidy", edit: false, icon: Package, color: "#27a644",
    instructions: "List stale, overdue and vague issues and suggest the next step for each. Do not delete anything." },
  { name: "Security alerts", tab: "Security", about: "Looks into a reported security issue and says how bad it is.", trigger: "new_security", action: "Assess the risk", edit: false, icon: ShieldAlert, color: "#eb5757",
    instructions: "Find the affected code, explain how it could be abused and how serious it is, and propose a fix. Raise the priority if it is serious." },
  { name: "Keep the stack up to date", tab: "Support", about: "Records the tech stack and features of the project.", trigger: "weekly", action: "Update the page", edit: false, icon: FileText, color: "#518bdb",
    instructions: "Call list_facts and scan_stack, read the project, and use save_fact to record the tech stack (kind stack), the features it has (kind feature) and important assets (kind asset). Update what changed." },
];
const TABS = ["Featured", "Engineering", "Triage", "Reporting", "Security", "Support"];

type Bot = { id: number; name: string; trigger: string; instructions: string; ai: string; model: string; can_edit: number; enabled: number; last_run: string; last_result: string };
type Draft = { name: string; trigger: string; instructions: string; edit: boolean };

/** The setup reads like a chat: one question at a time, answered with a click or your own words. */
function Setup({ ctx, project, draft, close }: { ctx: Ctx; project: Project; draft: Draft; close: () => void }) {
  const choice = useChoice();
  const [d, setD] = useState(draft);
  const [where, setWhere] = useState(0);
  const [step, setStep] = useState(0);
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const target = ctx.projects.find((p) => p.id === where);
  const publish = () => {
    setBusy(true);
    ctx.act("save_ai_automation", { project_id: where, name: d.name, trigger: d.trigger, instructions: d.instructions, ai: choice.agent, model: choice.model, can_edit: d.edit, enabled: true })
      .then(() => { toast(`"${d.name}" is on`, "success"); close(); }).catch(() => setBusy(false));
  };
  const addExtra = () => { if (extra.trim()) { setD({ ...d, instructions: `${d.instructions}\n${extra.trim()}` }); setExtra(""); toast("Added to the instructions", "success"); } };
  const said = (text: React.ReactNode) => <p className="max-w-xl text-sm text-mist">{text}</p>;
  const reply = (text: string, back: number) => <button type="button" title="Change" onClick={() => setStep(back)} className="ml-auto block cursor-pointer rounded-2xl bg-raised px-3 py-1.5 text-fg">{text}</button>;
  const option = (label: string, run: () => void, hint?: string) => (
    <button type="button" key={label} className="nav py-2" onClick={run}><span>{label}</span>{hint && <span className="text-xs text-mut">{hint}</span>}</button>
  );

  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col gap-4 p-6">
      <div className="flex items-center gap-2"><h2 className="mr-auto font-semibold">{d.name}</h2><button className="iconbtn" aria-label="Close setup" onClick={close}><X size={14} /></button></div>
      {said("I wrote the instructions for you. A few details depend on your project, so I will ask about those, and then you can switch it on.")}
      {said("Which project should this run in?")}
      {step > 0 && reply(target?.name ?? "", 0)}
      {step > 0 && said("When should it run?")}
      {step > 1 && reply(triggerName(d.trigger), 1)}
      {step > 1 && said("May it change the project's files, or only report?")}
      {step > 2 && reply(d.edit ? "It may edit files" : "Only report", 2)}
      {step > 2 && (
        <>
          {said("Check the instructions and pick the AI. Nothing runs until you switch it on.")}
          <input className="input" aria-label="Automation name" value={d.name} maxLength={60} onChange={(e) => setD({ ...d, name: e.target.value })} />
          <textarea className="input min-h-32 leading-6" aria-label="Instructions" value={d.instructions} onChange={(e) => setD({ ...d, instructions: e.target.value })} />
          {d.edit && <p className="text-xs text-coral">It will edit files by itself whenever it runs. It cannot run commands. Check changes in Files and Reviews.</p>}
          <div className="flex flex-wrap items-center gap-1"><ModelChips choice={choice} />
            <button className="btn ml-auto" disabled={busy || !choice.model || !d.name.trim() || !d.instructions.trim()} onClick={publish}>Switch on</button>
          </div>
        </>
      )}

      <div className="mt-auto rounded-3xl border border-line bg-bg p-3">
        {step === 0 && <>{option(project.name, () => { setWhere(project.id); setStep(1); }, "This project")}{ctx.projects.filter((p) => p.id !== project.id).map((p) => option(p.name, () => { setWhere(p.id); setStep(1); }))}</>}
        {step === 1 && <div className="max-h-56 overflow-y-auto">{TRIGGERS.map(([v, l]) => option(l, () => { setD({ ...d, trigger: v }); setStep(2); }, v === draft.trigger ? "Suggested" : undefined))}</div>}
        {step === 2 && <>{option("Yes, let it edit files", () => { setD({ ...d, edit: true }); setStep(3); }, draft.edit ? "Suggested" : undefined)}{option("No, only report", () => { setD({ ...d, edit: false }); setStep(3); }, draft.edit ? undefined : "Suggested")}</>}
        <div className="relative mt-2 flex items-center gap-2 rounded-full border border-line bg-raised px-3 py-1">
          <input className="min-w-0 flex-1 bg-transparent py-1 outline-none" aria-label="Something else" placeholder="Something else..." value={extra} onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addExtra(); } }} />
          <Voice onText={(t) => setExtra((v) => (v ? `${v} ${t}` : t))} onError={(m) => toast(m, "failed")} />
          <button className="iconbtn size-7 rounded-full" aria-label="Add to instructions" disabled={!extra.trim()} onClick={addExtra}><ArrowUp size={14} /></button>
        </div>
      </div>
    </div>
  );
}

export function AutomationsPage({ ctx, project }: { ctx: Ctx; project: Project }) {
  const [bots, setBots] = useState<Bot[] | null>(null);
  const [tab, setTab] = useState("Featured");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ask, setAsk] = useState("");
  const [running, setRunning] = useState(0);
  useEffect(() => { rpc<Bot[]>("list_ai_automations", { project_id: project.id }).then(setBots).catch(ctx.fail); }, [project.id, ctx.version]);
  if (draft) return <Setup ctx={ctx} project={project} draft={draft} close={() => setDraft(null)} />;

  const start = (t?: Template) => setDraft(t ? { name: t.name, trigger: t.trigger, instructions: t.instructions, edit: t.edit } : { name: "My automation", trigger: "manual", instructions: ask.trim(), edit: false });
  const runNow = (b: Bot) => {
    setRunning(b.id);
    ctx.act("run_ai_automation", { id: b.id }).catch(() => {}).finally(() => setRunning(0));
  };
  const cards = TEMPLATES.filter((t) => tab === "Featured" || t.tab === tab);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-end gap-3">
        <div className="mr-auto"><h2 className="text-xl font-semibold">Create a new automation</h2><p className="text-mut">Let AI do the repeat work in {project.name}.</p></div>
        <button className="chipbtn" onClick={() => start()}>Start fresh</button>
      </div>
      <form className="rounded-2xl border border-line bg-raised p-3 shadow-card focus-within:border-smoke" onSubmit={(e) => { e.preventDefault(); start(); }}>
        <textarea className="min-h-16 w-full resize-none bg-transparent px-1 text-base outline-none" aria-label="Describe the automation" placeholder="Describe what you want automated" value={ask} onChange={(e) => setAsk(e.target.value)} />
        <div className="flex justify-end"><button className="grid size-8 cursor-pointer place-items-center rounded-full bg-accent text-bg disabled:opacity-40" aria-label="Set it up" disabled={!ask.trim()}><Icon name="up" /></button></div>
      </form>

      {!!bots?.length && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-mut">My automations</h3>
          {bots.map((b) => (
            <article key={b.id} className="space-y-2 rounded-2xl border border-line bg-bg p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-fg">{b.name}</span>
                <Badge status={running === b.id || b.last_result === "Running..." ? "in progress" : b.last_result.startsWith("Failed") ? "failed" : b.enabled ? "live" : "stopped"} />
                <span className="text-xs text-mut">{triggerName(b.trigger)} · {b.can_edit ? "may edit files" : "report only"}</span>
                <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs text-mut"><input type="checkbox" checked={!!b.enabled} onChange={() => ctx.act("save_ai_automation", { id: b.id, enabled: !b.enabled }).catch(() => {})} />On</label>
                <button className="chipbtn" disabled={!!running} onClick={() => runNow(b)}><Icon name="play" />{running === b.id ? "Running..." : "Run now"}</button>
                <button className="iconbtn" aria-label={`Delete ${b.name}`} onClick={async () => { if (await sure(`Delete the automation "${b.name}"?`)) ctx.act("delete_ai_automation", { id: b.id }).catch(() => {}); }}><Icon name="trash" /></button>
              </div>
              {b.last_result && <details className="text-xs text-mut"><summary className="cursor-pointer">Last run {b.last_run} UTC</summary><p className="mt-1 whitespace-pre-wrap wrap-anywhere">{b.last_result}</p></details>}
            </article>
          ))}
        </section>
      )}
      {bots && !bots.length && <Empty small kind="upcoming" text="No automations yet" hint="Pick one below, or describe your own." />}

      <div role="group" aria-label="Kind" className="flex flex-wrap gap-1">
        {TABS.map((t) => <button key={t} className={`chip ${tab === t ? "chip-on" : ""}`} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((t) => (
          <button key={t.name} className="cursor-pointer space-y-2 rounded-2xl border border-line bg-bg p-4 text-left transition-colors hover:border-smoke hover:bg-raised" onClick={() => start(t)}>
            <t.icon size={16} aria-hidden style={{ color: t.color }} />
            <p className="font-medium text-fg">{t.name}</p>
            <p className="text-mut">{t.about}</p>
            <p className="text-xs text-mut">{triggerName(t.trigger)} → {t.action}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
