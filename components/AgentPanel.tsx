"use client";
// Chat built from prompt-kit (components/ui/*).
import { useEffect, useRef, useState } from "react";
import { Copy, ArrowUp, Play, Plus, Square } from "lucide-react";
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from "@/components/ui/chat-container";
import { Loader } from "@/components/ui/loader";
import { Message, MessageAction, MessageActions, MessageContent } from "@/components/ui/message";
import { PromptInput, PromptInputActions, PromptInputTextarea } from "@/components/ui/prompt-input";
import { PromptSuggestion } from "@/components/ui/prompt-suggestion";
import { ScrollButton } from "@/components/ui/scroll-button";
import { Steps, StepsContent, StepsItem, StepsTrigger } from "@/components/ui/steps";
import { SystemMessage } from "@/components/ui/system-message";
import { Tool } from "@/components/ui/tool";
import { chat, PERSONAS, rpc, type Ctx, type Issue } from "./api";
import AgentAvatar from "@/components/ui/agent-avatar";
import { Voice } from "./ComposerExtras";
import { AGENTS, ContextList, FileInput, ModelChips, readAttachment, useChoice, type Attach } from "./Compose";
import { ConnectButton } from "./Work";
import { Badge, FileBadge, Icon, Logo, Picker, Maintain, StatusIcon, sure, toast, useStored } from "./ui";

export type ChatIssue = { id: number; ref: string; title: string };
type Run = { id: number; agent: string; model: string; status: string; output: string; created: string; branch: string };
type Call = { name: string; input: Record<string, unknown>; error?: string };
type Turn = { role: "user" | "assistant"; content: string; tools?: Call[]; at?: number; files?: string[]; extra?: string };
export type Persona = { name: string; icon: string; role: string; ai?: string; model?: string; context?: string };
const when = (at: number) => {
  const d = new Date(at), today = new Date().toDateString() === d.toDateString();
  return `${today ? "Today" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
};
const RUN_LABEL: Record<string, [string, string]> = { running: ["in progress", "in_progress"], done: ["success", "in_review"], failed: ["failed", "canceled"], stopped: ["stopped", "canceled"] };
const DONE = /^(mark( it)? )?(done|complete|completed)[.!]?$/i;

// "/" lists: a group first, then its tasks
const live = (i: Issue) => !["done", "canceled", "duplicate"].includes(i.status);
const SLASH: Record<string, [string, (i: Issue) => boolean]> = {
  errors: ["Errors", (i) => i.type === "bug" && live(i)],
  todo: ["To do", (i) => i.type === "task" && live(i)],
  features: ["Features", (i) => i.type === "feature" && live(i)],
  backlog: ["Backlog", (i) => i.status === "backlog"],
  reviews: ["In review", (i) => i.status === "in_review"],
  done: ["Done", (i) => i.status === "done"],
  requests: ["Team requests", (i) => i.type === "request" && live(i)],
  incidents: ["Incidents", (i) => i.type === "incident" && live(i)],
  debt: ["Tech debt", (i) => i.type === "debt" && live(i)],
  security: ["Security", (i) => i.type === "security" && live(i)],
  all: ["All tasks", () => true],
};

export function AgentPanel({ ctx, projectId, issue, first, persona, custom, screen, thread, full, close, expand, titled, menu, onProject, mascot, inProject }: {
  ctx: Ctx; projectId?: number; issue?: ChatIssue; first?: string; persona?: string; custom?: Persona; screen?: string; thread?: string; full?: boolean;
  close: () => void; expand?: () => void; titled?: (title: string, projectId: number) => void; menu?: React.ReactNode; onProject?: (id: number) => void; mascot?: React.ReactNode; inProject?: boolean;
}) {
  const who: Persona | undefined = custom ?? PERSONAS.find((p) => p.id === persona);
  const [attached, setAttached] = useState<Attach[]>([]);
  const [menuView, setMenuView] = useState<"" | "context" | "connect">("");
  const [code, setCode] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const addMenu = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(projectId ?? 0);
  const choice = useChoice(custom);
  const { available, agent, model } = choice;
  // each agent keeps its own conversation
  const [turns, setStored] = useStored<Turn[]>(`chat:${ctx.wsId}:${thread ?? `${projectId ?? 0}:${persona ?? ""}:${issue?.id ?? 0}`}`, []);
  const setTurns = (next: Turn[]) => setStored(next.slice(-30));
  const [runs, setRuns] = useState<Run[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sentFirst = useRef(false);
  const chatKey = useRef("");
  const [steps, setSteps] = useState<{ name: string; error?: string }[]>([]);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    setSteps([]);
    setSeconds(0);
    const t = setInterval(() => {
      setSeconds(Math.round((Date.now() - start) / 1000));
      if (!local) rpc("chat_progress", { key: chatKey.current }).then((s) => { if (s.length) setSteps(s); }).catch(() => {});
    }, 800);
    return () => clearInterval(t);
  }, [busy]);
  const [list, setList] = useState<Issue[]>([]);
  const [target, setTarget] = useState<Issue | null>(null);
  const [at, setAt] = useState(0);

  // on the full page "all projects" (0) is a real choice; elsewhere there is always one project
  const project = ctx.projects.find((p) => p.id === chosen) ?? (full && !chosen ? undefined : ctx.projects[0]);
  const local = agent === "ollama";
  useEffect(() => { onProject?.(project?.id ?? 0); }, [project?.id]);
  const running = runs.find((r) => r.status === "running");

  useEffect(() => {
    if (!issue) return setRuns([]);
    let stale = false, wasRunning = false;
    const load = () => rpc<Run[]>("list_runs", { issue_id: issue.id }).then((r) => {
      if (stale) return;
      setRuns(r);
      const now = r[0]?.status === "running";
      if (wasRunning && !now) ctx.act("get_issue", { id: issue.id }).catch(() => {});
      wasRunning = now;
    }).catch(() => {});
    load();
    const t = setInterval(load, 1500);
    return () => { stale = true; clearInterval(t); };
  }, [issue?.id]);

  useEffect(() => {
    if (first && available && !sentFirst.current) { sentFirst.current = true; send(first); }
  }, [available]);

  const slash = /^\/(\w*)(?:\s+(.*))?$/s.exec(text);
  useEffect(() => {
    if (slash && project) rpc<Issue[]>("list_issues", { project_id: project.id }).then(setList).catch(ctx.fail);
  }, [!!slash, project?.id, ctx.version]);
  const group = slash && SLASH[slash[1]] && text.includes(" ") ? SLASH[slash[1]] : null;
  const choices: { key: string; label: string; hint: string; pick: () => void }[] = !slash ? [] : group
    ? list.filter(group[1]).filter((i) => `${i.ref} ${i.title}`.toLowerCase().includes((slash[2] ?? "").toLowerCase())).slice(0, 30)
        .map((i) => ({ key: String(i.id), label: `${i.ref} ${i.title}`, hint: i.status.replace("_", " "), pick: () => { setTarget(i); setText(""); } }))
    : Object.entries(SLASH).filter(([key]) => key.startsWith(slash[1].toLowerCase()))
        .map(([key, [label, match]]) => ({ key, label: `/${key}`, hint: `${label} · ${list.filter(match).length}`, pick: () => { setText(`/${key} `); setAt(0); } }));
  const current = Math.min(at, Math.max(0, choices.length - 1));

  /** Changes made straight from the "what should I do" card need no model. */
  const apply = (label: string, action: string, args: object) =>
    ctx.act(action, args).then(() => {
      setTurns([...turns, { role: "assistant", content: `**${target!.ref}** ${target!.title}: ${label}.` }]);
      setTarget(null);
    }).catch((e) => setError(e.message));

  async function send(raw: string) {
    const content = raw.trim();
    const selected = target ?? issue;
    if (!content || busy || !available) return;
    setError("");
    // attachments travel with the message but only their names are shown
    const extra = attached.map((x) => `\n\n--- ${x.label} ---\n${x.text}`).join("").slice(0, 60_000);
    const next: Turn[] = [...turns, { role: "user", content, at: Date.now(), files: attached.map((x) => x.label), extra: extra || undefined }];
    // "done" closes the open issue without asking any model
    if (selected && DONE.test(content)) {
      return ctx.act("update_issue", { id: selected.id, status: "done" })
        .then(() => { setText(""); setTarget(null); setTurns([...next, { role: "assistant", content: `Marked **${selected.ref}** ${selected.title} as done.` }]); })
        .catch((e) => setError(e.message));
    }
    if (!model) return setError(local ? "Ollama is not running. Start it, or pick another agent." : `${AGENTS[agent]} is not available on this computer.`);
    if (!local && !project && !full) return setError("Create a project first.");
    setTurns(next);
    setText("");
    setBusy(true);
    setAttached([]);
    if (!turns.length) titled?.(content.slice(0, 60), project?.id ?? 0);
    const messages = next.map(({ role, content, extra }) => ({ role, content: content + (extra ?? "") }));
    const roleText = [who?.role ?? (code ? PERSONAS[3].role : ""), who?.context && `Context given to you:\n${who.context}`, screen].filter(Boolean).join(" ");
    try {
      if (local) {
        const r = await chat.send({ model, messages, context: { workspace_id: ctx.wsId, project_id: project?.id, issue: selected, persona: roleText } });
        setTurns([...next, { role: "assistant", content: r.reply || "Done.", tools: r.actions.map((name: string) => ({ name, input: {} })), at: Date.now() }]);
      } else {
        chatKey.current = Math.random().toString(36).slice(2);
        const r = await rpc("agent_chat", { key: chatKey.current, project_id: project?.id ?? 0, agent, model, messages, issue: selected, persona: roleText });
        setTurns([...next, { role: "assistant", content: r.reply || "Done.", tools: r.tools, at: Date.now() }]);
      }
      // show whatever the agent changed straight away
      ctx.act("list_workspaces", {}).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  // on by default: the agent works on its own branch until you approve
  const [safe, setSafe] = useStored("safeRun", true);
  const [runDiff, setRunDiff] = useState<{ id: number; diff: string } | null>(null);
  const decide = async (id: number, action: "approve_run" | "discard_run", question: string, label: string) => {
    if (!(await sure(question, label))) return;
    rpc(action, { id }).then(async () => { setRunDiff(null); setRuns(await rpc("list_runs", { issue_id: issue!.id })); }).catch((e) => setError(e.message));
  };
  const fix = () => {
    setError("");
    rpc("start_run", { issue_id: issue!.id, agent, model, note: text, safe })
      .then(async () => { setText(""); setRuns(await rpc("list_runs", { issue_id: issue!.id })); })
      .catch((e) => setError(e.message));
  };

  const attach = (a: Attach) => { setAttached((list) => [...list.filter((x) => x.label !== a.label), a]); addMenu.current?.hidePopover(); };
  const addFile = (f: File) => { setError(""); readAttachment(f, project?.id ?? 0, local).then((a) => a && attach(a)); };
  const sharedFiles = [...new Set([...turns.flatMap((t) => t.files ?? []), ...attached.map((x) => x.label)])];
  const openMenu = () => { setMenuView(""); addMenu.current?.togglePopover(); };
  // the full-page chat starts as just the box, in the middle
  const blank = !!full && !turns.length && !runs.length;
  const suggestions = issue
    ? ["Explain this issue", "What files are involved?", "Set priority to high"]
    : ["What is left to do?", "Create tasks for the next release", "Summarize this project"];

  return (
    <aside className={full ? `relative flex h-full min-w-0 flex-1 flex-col overflow-hidden ${blank ? "justify-center" : ""}` : "side-chat my-2 mr-2 flex w-[26rem] shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-panel"}>
      {blank && !who && <Maintain size={200} state={text ? "thinking" : "idle"} className="mx-auto mb-2" />}
      {blank && who && (
        <div className="mb-6 flex flex-col items-center gap-2 px-4 text-center">
          {mascot}
          <h2 className="text-xl font-semibold">Hi, I am your {who.name}</h2>
          <p className="max-w-md text-mut">I know this project. Tell me what you need.</p>
        </div>
      )}
      {!(blank) && (
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          {who ? <AgentAvatar seed={who.name} size={22} /> : <Logo size={16} />}
          <span className="min-w-0 truncate font-medium text-fg">{issue ? `${issue.ref} · ${issue.title}` : who ? who.name : turns.length ? turns[0].content.slice(0, 40) : "New chat"}</span>
          {menu}
          <span className="ml-auto" />
          {turns.length > 0 && !menu && <button className="text-xs text-mut hover:text-fg" onClick={() => setTurns([])}>Clear</button>}
          {expand && <button className="cursor-pointer whitespace-nowrap text-xs text-mut hover:text-fg" onClick={expand}>Open in workbench →</button>}
          {!full && <button className="iconbtn" aria-label="Close AI panel" onClick={close}><Icon name="close" /></button>}
        </div>
      )}

      {!blank && sharedFiles.length > 0 && (
        <div aria-label="Files in this chat" className="flex flex-wrap items-center gap-1 border-b border-line px-4 py-1.5">
          <span className="mr-1 text-xs text-mut">Files</span>
          {sharedFiles.map((f) => <FileBadge key={f} name={f} />)}
        </div>
      )}

      <ChatContainerRoot className={`relative min-h-0 flex-col ${blank ? "hidden" : "flex-1"}`}>
        <ChatContainerContent className={`gap-4 p-4 ${full ? "mx-auto max-w-3xl" : ""}`}>
          {!turns.length && !runs.length && (
            <div className="space-y-3 py-6 text-center">
              <Maintain size={130} state={busy ? "working" : "idle"} className="mx-auto" />
              <p className="text-mut">Ask {who?.name ?? AGENTS[agent]} anything about this project.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {suggestions.map((s) => <PromptSuggestion key={s} size="sm" onClick={() => send(s)}>{s}</PromptSuggestion>)}
              </div>
            </div>
          )}

          {[...runs].reverse().map((r) => (
            <div key={r.id} className="rounded-xl border border-line p-3">
              <Steps defaultOpen={r.id === runs[0].id}>
                <StepsTrigger leftIcon={<StatusIcon status={RUN_LABEL[r.status][1]} />}>
                  <Badge status={RUN_LABEL[r.status][0]} />
                  <span className="ml-1 text-xs">{AGENTS[r.agent]} · {r.model.replace("opencode/", "").replace(":", " ")}</span>
                </StepsTrigger>
                <StepsContent>
                  <StepsItem className="max-h-64 overflow-auto font-mono text-xs whitespace-pre-wrap wrap-anywhere">{r.output || "Starting..."}</StepsItem>
                </StepsContent>
              </Steps>
              {r.branch && r.status !== "running" && (
                <div className="mt-2 space-y-2 border-t border-line pt-2">
                  <p className="text-xs text-mut">Kept on its own branch. Nothing in your folder has changed.</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn2 py-0.5" onClick={() => rpc("run_diff", { id: r.id }).then((x) => setRunDiff({ id: r.id, diff: x.diff || "No changes were made." })).catch((e) => setError(e.message))}>Read the diff</button>
                    <button className="btn py-0.5" onClick={() => decide(r.id, "approve_run", "Merge the AI's changes into your current branch?", "Merge")}>Approve</button>
                    <button className="btn2 py-0.5 text-coral" onClick={() => decide(r.id, "discard_run", "Throw away what the AI did in this run?", "Discard")}>Discard</button>
                  </div>
                  {runDiff?.id === r.id && <pre className="max-h-72 overflow-auto rounded-lg bg-bg p-2 font-mono text-[11px]">{runDiff.diff.split("\n").map((l, n) => <div key={n} className={l.startsWith("+") ? "text-green" : l.startsWith("-") ? "text-coral" : "text-mut"}>{l || " "}</div>)}</pre>}
                </div>
              )}
              {r.status === "running" && (
                <div className="mt-2 flex items-center justify-between">
                  <Loader variant="text-shimmer" text="Working on the files..." />
                  <button className="btn2 flex items-center gap-1 py-0.5" onClick={() => rpc("stop_run", { id: r.id }).catch((e) => setError(e.message))}><Square size={11} />Stop</button>
                </div>
              )}
            </div>
          ))}

          {turns.map((t, i) => (
            <div key={i} className="space-y-1">
            {t.at && (i === 0 || t.at - (turns[i - 1].at ?? 0) > 600_000) && <p className="py-1 text-center text-[11px] text-ash">{when(t.at)}</p>}
            <Message className={t.role === "user" ? "flex-col items-end gap-1" : "flex-col gap-1"}>
              {t.files?.length ? <div className="flex flex-wrap justify-end gap-1">{t.files.map((f) => <FileBadge key={f} name={f} />)}</div> : null}
              {t.tools?.map((c, n) => <Tool key={n} className="mt-0 w-full" toolPart={{ type: c.name, state: c.error ? "output-error" : "output-available", input: c.input, errorText: c.error }} />)}
              {t.role === "user"
                ? <MessageContent className="max-w-[85%] rounded-2xl bg-secondary px-3 py-2 whitespace-pre-wrap">{t.content}</MessageContent>
                : (
                  <>
                    <MessageContent markdown className="prose-md w-full bg-transparent p-0">{t.content}</MessageContent>
                    <MessageActions>
                      <MessageAction tooltip="Copy">
                        <button className="iconbtn size-6" aria-label="Copy reply" onClick={() => navigator.clipboard.writeText(t.content).catch(ctx.fail)}><Copy size={13} /></button>
                      </MessageAction>
                    </MessageActions>
                  </>
                )}
            </Message>
            </div>
          ))}
          {target && !busy && (
            <div className="space-y-2 rounded-xl border border-smoke p-3">
              <p className="text-fg">What should I do with <b>{target.ref}</b> {target.title}?</p>
              <div className="flex flex-wrap gap-1.5">
                <button className="chipbtn" onClick={() => { send(`Complete ${target.ref}: ${target.title}`); setTarget(null); }}>Complete it with AI</button>
                <button className="chipbtn" onClick={() => { send(`Explain ${target.ref}: ${target.title}`); }}>Explain</button>
                <button className="chipbtn" onClick={() => apply("marked done", "update_issue", { id: target.id, status: "done" })}>Mark done</button>
                <button className="chipbtn" onClick={() => apply("in progress", "update_issue", { id: target.id, status: "in_progress" })}>Start</button>
                <button className="chipbtn" onClick={() => apply("priority urgent", "update_issue", { id: target.id, priority: 1 })}>Make urgent</button>
                <button className="chipbtn text-coral" onClick={() => apply("moved to Trash", "trash_issue", { id: target.id })}>Delete</button>
                <button className="chipbtn" onClick={() => setTarget(null)}>Cancel</button>
              </div>
              <p className="text-xs text-mut">Or type what you want done with it.</p>
            </div>
          )}
          {busy && (
            <Steps defaultOpen>
              <StepsTrigger leftIcon={<Loader variant="circular" size="sm" />}>
                <Loader variant="text-shimmer" text={steps.length ? "Working..." : "Thinking..."} />
                <span className="ml-1 text-xs text-mut">{seconds}s</span>
              </StepsTrigger>
              <StepsContent>
                {!steps.length && <StepsItem>Reading your project</StepsItem>}
                {steps.map((s, i) => <StepsItem key={i} className={s.error ? "text-coral" : ""}>{s.error ? "✕" : "✓"} {s.name.replace(/_/g, " ")}</StepsItem>)}
              </StepsContent>
            </Steps>
          )}
          {error && <SystemMessage variant="error" className="bg-coral/10 text-coral">{error}</SystemMessage>}
          <ChatContainerScrollAnchor />
        </ChatContainerContent>
        <div className="absolute right-3 bottom-2"><ScrollButton /></div>
      </ChatContainerRoot>

      <div className={`p-3 pt-0 ${full ? "mx-auto w-full max-w-3xl pb-5" : ""}`}>
        {blank && !who && (
          <div role="group" aria-label="Mode" className="mb-2 flex gap-1">
            {([["Chat", false], ["Code", true]] as const).map(([label, value]) => (
              <button key={label} aria-pressed={code === value} onClick={() => setCode(value)} className="flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 font-medium text-mut aria-pressed:bg-hover aria-pressed:text-fg">
                <Icon name={value ? "code" : "chat"} />{label}
              </button>
            ))}
          </div>
        )}
        {slash && (
          <div role="listbox" aria-label="Slash commands" className="mb-2 max-h-60 overflow-y-auto rounded-xl border border-smoke bg-raised p-1">
            {choices.map((c, i) => (
              <button key={c.key} role="option" aria-selected={i === current} className={`nav ${i === current ? "nav-on" : ""}`} onMouseMove={() => setAt(i)} onClick={c.pick}>
                <span className="truncate">{c.label}</span><span className="shrink-0 text-xs text-mut">{c.hint}</span>
              </button>
            ))}
            {!choices.length && <p className="px-3 py-1 text-mut">Nothing here</p>}
          </div>
        )}
        <PromptInput value={text} onValueChange={(v) => { setText(v); setAt(0); }} onSubmit={() => (slash ? choices[current]?.pick() : send(text))} isLoading={busy} className="relative rounded-2xl bg-raised shadow-card">
          {attached.length > 0 && (
            <div className="flex flex-wrap gap-1 px-2 pt-1">
              {attached.map((x) => (
                <button key={x.label} type="button" className="chipbtn" aria-label={`Remove ${x.label}`} onClick={(e) => { e.stopPropagation(); setAttached(attached.filter((y) => y !== x)); }}>📎 {x.label} ✕</button>
              ))}
            </div>
          )}
          <PromptInputTextarea className="text-mist" aria-label="Message" placeholder={issue ? "Ask, or add instructions for Fix issue..." : code ? "What would you like to build?" : turns.length ? "Reply..." : "Ask anything, or type /"}
            onKeyDown={(e) => {
              if (!slash) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((current + (e.key === "ArrowDown" ? 1 : -1) + choices.length) % (choices.length || 1)); }
              if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setText(""); }
            }} />
          <PromptInputActions className="justify-between gap-2 pt-1">
            <span className="flex min-w-0 items-center gap-1 max-sm:flex-wrap" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="iconbtn add-anchor" aria-label="Add file, context or connector" onClick={openMenu}><Plus size={15} /></button>
              {full && !who && !inProject && <Picker title="Project" value={project?.id ?? 0} options={[[0, "All projects"], ...ctx.projects.map((p) => [p.id, p.name] as [number, string])]} onPick={(v) => setChosen(Number(v))} trigger={<><Icon name="box" /><span className="truncate">{project?.name ?? "All projects"}</span></>} />}
              <ModelChips choice={choice} onPick={() => setError("")} />
            </span>
            <span className="flex items-center gap-2">
              <Voice onText={(t) => setText((v) => (v ? `${v.trimEnd()} ${t}` : t))} onError={(m) => toast(m, "failed")} />
              {issue && !local && <label className="flex cursor-pointer items-center gap-1 text-xs text-mut" title="The agent works on a separate git branch; you read the diff and approve it"><input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} />Safe</label>}
              {issue && !local && <button type="button" className="btn2 flex items-center gap-1.5 py-1" disabled={!!running || !model} onClick={(e) => { e.stopPropagation(); fix(); }}><Play size={12} />{running ? "Working..." : "Fix issue"}</button>}
              <button type="button" className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-accent text-bg disabled:opacity-40" aria-label="Send" disabled={busy || !available || !text.trim()} onClick={(e) => { e.stopPropagation(); send(text); }}>
                <ArrowUp size={16} />
              </button>
            </span>
          </PromptInputActions>
        </PromptInput>

        <div ref={addMenu} popover="auto" className="menu add-menu">
          {menuView === "" && (
            <>
              <button className="nav py-1.5" onClick={() => fileInput.current?.click()}><span>📎 File</span></button>
              <button className="nav py-1.5" onClick={() => setMenuView("context")}><span>⬚ Context</span><span className="text-mut">›</span></button>
              <button className="nav py-1.5" onClick={() => setMenuView("connect")}><span>🌐 MCP connectors</span><span className="text-mut">›</span></button>
            </>
          )}
          {menuView === "context" && <ContextList ctx={ctx} projectId={project?.id} attach={attach} back={() => setMenuView("")} />}
          {menuView === "connect" && (
            <div className="w-64 space-y-2 p-2">
              <p className="text-fg">Project manager <span className="pill">built in</span></p>
              <p className="text-xs text-mut">This chat already has it. To connect an outside AI, copy the prompt.</p>
              {project && <ConnectButton ctx={ctx} project={project} notify={() => addMenu.current?.hidePopover()} />}
            </div>
          )}
        </div>
        <FileInput input={fileInput} add={(f) => { addMenu.current?.hidePopover(); addFile(f); }} />
      </div>
      {blank && (
        <div className="flex flex-wrap justify-center gap-2 pb-24">
          {suggestions.map((s) => <button key={s} className="chipbtn" onClick={() => send(s)}>{s}</button>)}
        </div>
      )}
    </aside>
  );
}
