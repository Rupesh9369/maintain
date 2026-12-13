"use client";
// "Write this for me": asks the chosen agent for a title, text and tags, and hands them back to the form.
import { useState } from "react";
import { Loader } from "@/components/ui/loader";
import { chat, rpc, shapeOf, type Ctx, type Project } from "./api";
import { ModelChips, useChoice } from "./Compose";
import { toast } from "./ui";

export type Written = { title: string; body: string; extra: string };
type Props = { ctx: Ctx; project: Project; channel: string; current: Written; onWrite: (w: Written) => void };

export function AiWrite(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="chipbtn" aria-expanded={open} onClick={() => setOpen(!open)}>✨ AI</button>
      {open && <Writer {...props} onWrite={(w) => { props.onWrite(w); setOpen(false); }} />}
    </>
  );
}

function Writer({ ctx, project, channel, current, onWrite }: Props) {
  const choice = useChoice();
  const [want, setWant] = useState("");
  const [busy, setBusy] = useState(false);
  async function write() {
    setBusy(true);
    const shape = shapeOf(channel);
    const content = `Write a ${channel} post for the project "${project.name}". ${project.summary}
What the user wants: ${want.trim() || "your best post about this project"}
Already written (improve it if present): title "${current.title}", text "${current.body.slice(0, 2000)}"
"${shape.title}" goes in title${shape.titleMax ? ` (at most ${shape.titleMax} characters)` : ""}, "${shape.body}" in body${shape.bodyMax ? ` (at most ${shape.bodyMax} characters)` : ""}${shape.extra ? `, "${shape.extra}" in extra` : ""}.
Do not use any tool. Reply with only this JSON: {"title":"...","body":"...","extra":"..."}`;
    const messages = [{ role: "user", content }];
    const persona = "You are a sharp marketing writer. Plain, concrete language.";
    try {
      const r = choice.agent === "ollama"
        ? await chat.send({ model: choice.model, messages, context: { workspace_id: ctx.wsId, project_id: project.id, persona } })
        : await rpc("agent_chat", { project_id: project.id, agent: choice.agent, model: choice.model, messages, persona });
      const json = /\{[\s\S]*\}/.exec(r.reply)?.[0];
      const out = json ? JSON.parse(json) : null;
      if (!out?.body && !out?.title) throw new Error("The AI did not return a post. Try again or pick another model.");
      onWrite({ title: String(out.title || current.title).slice(0, shape.titleMax ?? 300), body: String(out.body || current.body), extra: String(out.extra || current.extra) });
    } catch (e) {
      toast((e as Error).message, "failed");
    }
    setBusy(false);
  }
  return (
    <div className="order-last w-full space-y-2 rounded-xl border border-violet/50 bg-bg p-2">
      <input autoFocus className="w-full bg-transparent px-1 outline-none" aria-label="Tell the AI what to write" placeholder={`Tell the AI, e.g. a ${channel} post about the new release`} value={want}
        onChange={(e) => setWant(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!busy && choice.model) write(); } }} />
      <div className="flex flex-wrap items-center gap-1">
        <ModelChips choice={choice} />
        <span className="ml-auto" />
        {busy ? <Loader variant="text-shimmer" text="Writing..." /> : <button type="button" className="btn py-1" disabled={!choice.model} onClick={write}>Write</button>}
      </div>
    </div>
  );
}
