"use client";
import { useEffect, useState } from "react";
import { PRIORITY, PROJECT_STATUS, rpc, shortDate, type Ctx, type Issue, type Project } from "./api";
import { Empty, Icon, Mark, Picker, StatusIcon, useStored, sure } from "./ui";

function useData<T>(action: string, args: object, ctx: Ctx, initial: T) {
  const [data, setData] = useState<T>(initial);
  const key = JSON.stringify(args);
  useEffect(() => {
    let stale = false;
    rpc<T>(action, args).then((d) => { if (!stale) setData(d); }).catch(ctx.fail);
    return () => { stale = true; };
  }, [key, ctx.version]);
  return data;
}
const Page = ({ children }: { children: React.ReactNode }) => <div className="mx-auto w-full max-w-4xl space-y-5 p-6">{children}</div>;
const Title = ({ children }: { children: React.ReactNode }) => <h3 className="text-xs font-medium text-mut">{children}</h3>;

export function Dashboard({ ctx, name, open, create, canDelete, cardsOnly, icon, issues, openIssue }: { icon?: string; issues?: Issue[]; openIssue?: (id: number) => void; ctx: Ctx; name: string; open: (id: number, tab?: string) => void; create: () => void; canDelete: boolean; cardsOnly?: boolean }) {
  function choose(p: Project, what: string) {
    if (what !== "delete") return open(p.id, what);
    const typed = prompt(`This permanently deletes "${p.name}" and all its issues from this app. Files in the folder on your computer are NOT deleted.\n\nType "${p.name}" to confirm.`);
    if (typed === p.name) ctx.act("delete_project", { id: p.id }).catch(() => {});
    else if (typed !== null) ctx.fail(new Error("The name did not match, so nothing was deleted."));
  }
  const sum = (k: "open" | "done" | "bugs" | "overdue") => ctx.projects.reduce((n, p) => n + p[k], 0);
  const stats: [string, number, string][] = [
    ["Projects", ctx.projects.length, "text-fg"], ["Open issues", sum("open"), "text-fg"], ["Done", sum("done"), "text-green"],
    ["Open bugs", sum("bugs"), sum("bugs") ? "text-coral" : "text-fg"], ["Overdue", sum("overdue"), sum("overdue") ? "text-coral" : "text-fg"],
  ];
  return (
    <Page>
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.012em]">{cardsOnly ? "Projects" : <>{icon && <span className="mr-2 inline-flex align-middle"><Mark icon={icon} size={26} /></span>}{name}</>}</h2>
          <p className="text-mut">{cardsOnly ? `All projects in ${name}` : `Everything in this workspace · ${ctx.members.length} ${ctx.members.length === 1 ? "member" : "members"}`}</p>
        </div>
        <button className="btn" onClick={create}>New project</button>
      </div>
      <div className={`grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3 ${cardsOnly ? "hidden" : ""}`}>
        {stats.map(([label, n, color]) => (
          <div key={label} className="rounded-xl border border-line bg-bg p-4"><div className={`text-3xl font-medium ${color}`}>{n}</div><div className="text-xs text-mut">{label}</div></div>
        ))}
      </div>
      {!cardsOnly && <Attention issues={issues ?? []} open={openIssue!} />}
      {!cardsOnly && <Title>Projects</Title>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(19rem,100%),1fr))] gap-4">
        {ctx.projects.map((p) => {
          const percent = p.total ? Math.round((p.done / p.total) * 100) : 0;
          return (
            <div key={p.id} className="group relative overflow-hidden rounded-2xl border border-line bg-bg transition hover:-translate-y-0.5 hover:border-smoke hover:shadow-card">
              <Picker title="Project options" className="iconbtn absolute top-3 right-3" trigger={<Icon name="dots" />} onPick={(v) => choose(p, String(v))}
                options={[["overview", "Open", <Icon key="o" name="box" />], ["settings", "Settings", <Icon key="s" name="filter" />], ...(canDelete ? [["delete", "Delete project", <Icon key="d" name="trash" />] as [string, string, React.ReactNode]] : [])]} />
              <button onClick={() => open(p.id)} className="block w-full cursor-pointer p-5 text-left">
                <span className="grid size-11 place-items-center rounded-xl bg-violet/15 text-violet"><Mark icon={p.icon} size={24} /></span>
                <span className="mt-3 block truncate text-base font-semibold text-fg">{p.name}</span>
                <span className="mt-0.5 line-clamp-1 text-mut">{p.summary || p.folder || "No folder yet"}</span>
                <span className="mt-3 flex flex-wrap gap-1">
                  <span className="pill">{PROJECT_STATUS[p.status]}</span>
                  {p.priority > 0 && <span className="pill">{PRIORITY[p.priority]}</span>}
                  {p.overdue > 0 && <span className="pill bg-coral/15 text-coral">{p.overdue} overdue</span>}
                </span>
                <span className="mt-4 grid grid-cols-3 border-t border-line pt-3">
                  {([["Open", p.open], ["Done", p.done], ["Bugs", p.bugs]] as const).map(([label, n]) => <span key={label}><span className="block text-lg font-medium text-fg">{n}</span><span className="text-xs text-mut">{label}</span></span>)}
                </span>
                <span className="mt-3 flex items-center gap-2"><progress className="flex-1" value={p.done} max={p.total || 1} /><span className="text-xs text-mut">{percent}%</span></span>
              </button>
            </div>
          );
        })}
        <button onClick={create} className="grid min-h-40 cursor-pointer place-items-center rounded-2xl border border-dashed border-line text-mut hover:border-smoke hover:text-fg">+ New project</button>
      </div>
    </Page>
  );
}

/** Urgent, overdue and waiting-for-review work across the workspace. */
function Attention({ issues, open }: { issues: Issue[]; open: (id: number) => void }) {
  const today = new Date().toLocaleDateString("en-CA");
  const why = (i: Issue) => (["done", "canceled", "duplicate"].includes(i.status) ? "" : i.due && i.due < today ? "Overdue" : i.status === "in_review" ? "Review" : i.priority === 1 ? "Urgent" : "");
  const rows = issues.filter(why).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className="space-y-1">
      <Title>Needs your attention</Title>
      {rows.map((i) => (
        <button key={i.id} data-issue={i.id} className="nav py-1.5" onClick={() => open(i.id)}>
          <span className="flex min-w-0 items-center gap-2"><StatusIcon status={i.status} /><span className="font-mono text-xs text-mut">{i.ref}</span><span className="truncate">{i.title}</span></span>
          <span className={`pill ${why(i) === "Review" ? "" : "bg-coral/15 text-coral"}`}>{why(i)}</span>
        </button>
      ))}
    </section>
  );
}

/** What AI agents told you. `seen` is the newest id already read. */
export function Inbox({ items, seen, read, open }: { items: any[]; seen: number; read: () => void; open: (id: number) => void }) {
  const [first] = useState(seen);
  useEffect(read, [items[0]?.id]);
  if (!items.length) return <Empty kind="messages" text="No messages yet" />;
  return (
    <Page>
      {items.map((m) => (
        <button key={m.id} onClick={() => open(m.issue_id)} className="flex w-full cursor-pointer gap-3 rounded-xl border border-line bg-bg p-4 text-left hover:border-smoke">
          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${m.id > first ? "bg-violet" : "bg-transparent"}`} />
          <span className="min-w-0 flex-1">
            <span className="flex gap-2"><span className="truncate font-medium text-fg">{m.ref} · {m.title}</span><span className="ml-auto shrink-0 text-xs text-mut">{m.project_name} · {shortDate(m.created)}</span></span>
            <span className="mt-1 line-clamp-3 whitespace-pre-wrap text-mut wrap-anywhere">{m.body}</span>
          </span>
        </button>
      ))}
    </Page>
  );
}

const RUN_STATE: Record<string, [string, string]> = { running: ["Working", "in_progress"], done: ["Finished", "done"], failed: ["Failed", "canceled"], stopped: ["Stopped", "canceled"] };

export function Workbench({ ctx, issues, open }: { ctx: Ctx; issues: Issue[]; open: (id: number) => void }) {
  const runs = useData<any[]>("workbench", { workspace_id: ctx.wsId }, ctx, []);
  return (
    <Page>
      <Title>Agent runs</Title>
      {!runs.length && <p className="rounded-xl border border-dashed border-line p-6 text-mut">No agent has run yet. Open an issue and press Build.</p>}
      {runs.map((r) => (
        <div key={r.id} className="rounded-xl border border-line bg-bg">
          <div className="flex items-center gap-2 px-4 py-2">
            <StatusIcon status={RUN_STATE[r.status][1]} />
            <button className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium text-fg" onClick={() => open(r.issue_id)}>{r.ref} · {r.title}</button>
            <span className={`text-xs text-mut ${r.status === "running" ? "animate-pulse" : ""}`}>{RUN_STATE[r.status][0]} · {r.agent} · {r.model.replace("opencode/", "")}</span>
            {r.status === "running" && <button className="btn2 py-0 text-xs" onClick={() => ctx.act("stop_run", { id: r.id }).catch(() => {})}>Stop</button>}
          </div>
          {r.status === "running" && <pre className="max-h-32 overflow-auto border-t border-line p-3 font-mono text-xs whitespace-pre-wrap wrap-anywhere">{r.output || "Starting..."}</pre>}
        </div>
      ))}
      <Title>In progress</Title>
      {!issues.length && <p className="text-mut">Nothing in progress.</p>}
      {issues.map((i) => (
        <button key={i.id} className="nav py-1.5" onClick={() => open(i.id)}>
          <span className="flex items-center gap-2"><StatusIcon status={i.status} /><span className="font-mono text-xs text-mut">{i.ref}</span>{i.title}</span>
          <span className="text-xs text-mut">{i.project_name}</span>
        </button>
      ))}
    </Page>
  );
}

export function Reviews({ ctx, open, github, projectId }: { ctx: Ctx; open: (id: number) => void; github: (projectId: number) => void; projectId?: number }) {
  const all = useData<any[]>("reviews", { workspace_id: ctx.wsId }, ctx, []);
  const items = projectId ? all.filter((i) => i.project_id === projectId) : all;
  const set = (id: number, status: string) => ctx.act("update_issue", { id, status }).catch(() => {});
  const [rejecting, setRejecting] = useState(0);
  const reject = (e: React.FormEvent<HTMLFormElement>, id: number) => {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get("reason")).trim();
    ctx.act("add_comment", { issue_id: id, body: `Rejected: ${reason}` }).then(() => set(id, "canceled")).then(() => setRejecting(0)).catch(() => {});
  };
  return (
    <Page>
      <Title>Waiting for your review ({items.length})</Title>
      {!items.length && <p className="rounded-xl border border-dashed border-line p-6 text-mut">Nothing to review. When an agent finishes, its work appears here.</p>}
      {items.map((i) => (
        <article key={i.id} data-issue={i.id} className="overflow-hidden rounded-xl border border-line bg-bg">
          <div className="flex items-center gap-2 px-4 py-2">
            <StatusIcon status="in_review" />
            <button className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium text-fg" onClick={() => open(i.id)}>{i.ref} · {i.title}</button>
            <span className="text-xs text-mut">{i.project_name}{i.run ? ` · ${i.run.agent}` : ""}</span>
          </div>
          {i.run && <pre className="max-h-40 overflow-auto border-t border-line p-3 font-mono text-xs whitespace-pre-wrap wrap-anywhere">{i.run.output}</pre>}
          {rejecting === i.id && (
            <form className="flex gap-2 border-t border-line p-2" onSubmit={(e) => reject(e, i.id)}>
              <input name="reason" required autoFocus maxLength={2000} className="input" placeholder="What is wrong? The AI reads this." aria-label="Reason for rejecting" />
              <button className="btn shrink-0 !bg-coral !text-white">Reject</button>
            </form>
          )}
          <div className="flex gap-2 border-t border-line p-2">
            <button className="btn py-1" onClick={() => set(i.id, "done")}>Approve</button>
            <button className="btn2 py-1 text-coral" aria-expanded={rejecting === i.id} onClick={() => setRejecting(rejecting === i.id ? 0 : i.id)}>Reject...</button>
            <button className="btn2 ml-auto py-1" onClick={() => github(i.project_id)}>Open pull request...</button>
          </div>
        </article>
      ))}
      <Title>{projectId ? "Pull requests" : "Pull requests by project"}</Title>
      <div className="flex flex-wrap gap-2">{ctx.projects.filter((p) => !projectId || p.id === projectId).map((p) => <button key={p.id} className="chipbtn" onClick={() => github(p.id)}><Icon name="link" />{p.name}</button>)}</div>
    </Page>
  );
}

export function GitHub({ ctx, project }: { ctx: Ctx; project: Project }) {
  const [state, setState] = useState<any>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [diff, setDiff] = useState<{ number: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState("");

  const load = () => rpc("git_status", { project_id: project.id }).then((s) => {
    setState(s);
    setError("");
    // files that look like secrets are never ticked for you
    setPicked((s.changed ?? []).filter((f: any) => !f.secret).map((f: any) => f.path));
  }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [project.id]);

  if (error && !state) return <Page><p role="alert" className="text-coral">{error}</p></Page>;
  if (!state) return <Page><p className="animate-pulse text-mut">Reading the repository...</p></Page>;
  if (!state.repo) return <Page><p className="text-mut">This folder is not a git repository yet. In a terminal inside {project.folder}, run <code className="font-mono text-mist">git init</code>, then <code className="font-mono text-mist">gh repo create</code> to put it on GitHub.</p></Page>;

  async function createPr(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!await sure(`Push ${picked.length} file(s) to ${state.remote} and open a pull request?\n\n${picked.slice(0, 15).join("\n")}`)) return;
    setBusy(true);
    setError("");
    try {
      const r = await rpc("create_pr", { project_id: project.id, ...data, files: picked });
      setMade(r.url);
      await load();
    } catch (x) {
      setError((x as Error).message);
    }
    setBusy(false);
  }

  return (
    <Page>
      <p className="text-mut">Branch <span className="font-mono text-mist">{state.branch || "(no commits yet)"}</span> · {state.remote || "No GitHub remote. Run: gh repo create"}</p>
      {made && <p role="status">Pull request created: <a className="text-accent underline" href={made} target="_blank" rel="noreferrer">{made}</a></p>}
      {(error || state.problem) && <p role="alert" className="text-coral wrap-anywhere">{error || state.problem}</p>}

      <Title>Changed files ({state.changed.length})</Title>
      {!state.changed.length ? <p className="text-mut">No uncommitted changes.</p> : (
        <form className="space-y-2" onSubmit={createPr}>
          <div className="max-h-60 overflow-y-auto rounded-xl border border-line bg-bg p-2">
            {state.changed.map((f: any) => (
              <label key={f.path} className="flex items-center gap-2 px-1 py-0.5">
                <input type="checkbox" checked={picked.includes(f.path)} onChange={(e) => setPicked(e.target.checked ? [...picked, f.path] : picked.filter((x) => x !== f.path))} />
                <span className="w-6 font-mono text-xs text-mut">{f.state}</span>
                <span className="truncate font-mono text-xs">{f.path}</span>
                {f.secret && <span className="pill bg-coral/15 text-coral">may contain secrets</span>}
              </label>
            ))}
          </div>
          <input name="title" required className="input" placeholder="Pull request title" aria-label="Pull request title" />
          <textarea name="body" className="input min-h-20" placeholder="Description (optional)" aria-label="Description" />
          <button className="btn" disabled={busy || !picked.length || !state.remote}>{busy ? "Creating..." : "Create pull request"}</button>
        </form>
      )}

      <Title>Pull requests</Title>
      {!state.prs.length && <p className="text-mut">None yet.</p>}
      {state.prs.map((pr: any) => (
        <div key={pr.number} className="rounded-xl border border-line bg-bg">
          <div className="flex items-center gap-2 px-3 py-2">
            <span className="pill">{pr.state.toLowerCase()}</span>
            <a className="min-w-0 flex-1 truncate text-fg hover:underline" href={pr.url} target="_blank" rel="noreferrer">#{pr.number} {pr.title}</a>
            <button className="btn2 py-0 text-xs" onClick={() => (diff?.number === pr.number ? setDiff(null)
              : rpc("git_diff", { project_id: project.id, number: pr.number }).then((r) => setDiff({ number: pr.number, text: r.diff })).catch((e) => setError(e.message)))}>
              {diff?.number === pr.number ? "Hide changes" : "Read changes"}
            </button>
          </div>
          {diff?.number === pr.number && (
            <pre className="max-h-96 overflow-auto border-t border-line p-3 font-mono text-xs">
              {diff!.text.split("\n").map((l, i) => <div key={i} className={l.startsWith("+") ? "text-green" : l.startsWith("-") ? "text-coral" : "text-mut"}>{l || " "}</div>)}
            </pre>
          )}
        </div>
      ))}
    </Page>
  );
}

export function PlanDialog({ ctx, project, close, started }: { ctx: Ctx; project: Project; close: () => void; started: () => void }) {
  const [models, setModels] = useState<Record<string, { id: string; name: string }[]> | null>(null);
  const [agent, setAgent] = useStored("agent", "claude");
  const [picked, setPicked] = useStored<Record<string, string>>("agentModels", {});
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { rpc("agent_models").then(setModels).catch(ctx.fail); }, []);
  const agents = Object.keys(models ?? {}).filter((a) => models![a].length);
  const chosen = agents.includes(agent) ? agent : agents[0] ?? "";
  const list = models?.[chosen] ?? [];
  const model = list.find((m) => m.id === picked[chosen])?.id ?? list[0]?.id ?? "";

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <form role="dialog" aria-label="Plan with AI" className="w-full max-w-lg space-y-3 rounded-xl border border-line bg-panel p-6" onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        ctx.act("plan_project", { project_id: project.id, agent: chosen, model, goal }).then(() => { close(); started(); }).catch(() => setBusy(false));
      }}>
        <h2 className="text-base font-semibold">Plan {project.name} with AI</h2>
        <p className="text-mut">The agent reads the project folder without changing it and adds tasks, bugs and features to the Backlog.</p>
        <textarea autoFocus className="input min-h-24" aria-label="Goal" placeholder="What do you want to achieve? (optional)" value={goal} onChange={(e) => setGoal(e.target.value)} />
        <div className="flex gap-2">
          <select className="sel" aria-label="Agent" value={chosen} onChange={(e) => setAgent(e.target.value)}>{agents.map((a) => <option key={a} value={a}>{a}</option>)}</select>
          <select className="sel min-w-0 flex-1" aria-label="Model" value={model} onChange={(e) => setPicked({ ...picked, [chosen]: e.target.value })}>{list.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn2" onClick={close}>Cancel</button>
          <button className="btn" disabled={busy || !model}>{models ? (busy ? "Starting..." : "Start planning") : "Loading models..."}</button>
        </div>
      </form>
    </div>
  );
}
