"use client";
// The project's active repository, through this computer's git and GitHub CLI.
import { useEffect, useState } from "react";
import { rpc, shortDate, type Ctx, type Project } from "./api";
import { Changes } from "./Changes";
import { Badge, Empty, Icon, toast } from "./ui";

type Item = { number: number; title: string; url: string; createdAt: string; author?: { login: string } };
type Overview = {
  account: string; problem?: string; repo: boolean; remote: string; branch: string; changed: number; aiAllowed: boolean;
  info: { nameWithOwner: string; url: string; description: string; visibility: string; stargazerCount: number; forkCount: number; defaultBranchRef?: { name: string } } | null;
  commits: { hash: string; who: string; when: string; message: string }[]; issues: Item[]; prs: Item[];
  runs: { displayTitle: string; status: string; conclusion: string; url: string; workflowName: string }[];
  releases: { tagName: string; name: string; publishedAt: string }[];
};
const card = "space-y-2 rounded-2xl border border-line bg-bg p-4";
const day = (s: string) => shortDate(s.slice(0, 10));

export function GitHubPage({ ctx, project, goto }: { ctx: Ctx; project: Project; goto: (tab: string) => void }) {
  const [o, setO] = useState<Overview | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => rpc<Overview>("github_overview", { project_id: project.id }).then(setO).catch(ctx.fail);
  useEffect(() => { load(); }, [project.id, project.folder]);
  const act = (action: string, args: object = {}, done = "Done") => {
    setBusy(true);
    return rpc("github_do", { project_id: project.id, action, ...args }).then(() => { toast(done, "success"); return load(); }).catch(ctx.fail).finally(() => setBusy(false));
  };
  if (!o) return <p className="animate-pulse p-6 text-mut">Reading the repository...</p>;
  if (!o.repo || !o.remote) return <Empty kind="files" text={o.repo ? "This repository is not on GitHub yet" : "This folder is not a git repository yet"} hint={o.repo ? "In the project folder run: gh repo create --source=. --private --push" : "In the project folder run: git init"} action="Check again" onAction={load} />;

  const list = (title: string, items: Item[], empty: string) => (
    <section className={card}>
      <h3 className="font-semibold">{title} <span className="text-mut">{items.length}</span></h3>
      {!items.length && <p className="text-mut">{empty}</p>}
      {items.map((i) => (
        <a key={i.number} className="flex gap-2 hover:text-fg" href={i.url} target="_blank" rel="noreferrer">
          <span className="text-violet">#{i.number}</span><span className="min-w-0 flex-1 truncate">{i.title}</span><span className="text-xs text-mut">{i.author?.login} · {day(i.createdAt)}</span>
        </a>
      ))}
    </section>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <section className="space-y-3 rounded-2xl border border-line bg-gradient-to-br from-raised to-bg p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-xl font-semibold">{o.info?.nameWithOwner ?? "Active repository"}</h2>
          {o.info && <Badge status={o.info.visibility === "PUBLIC" ? "published" : "protected"} />}
          {o.account && <span className="pill">signed in: {o.account}</span>}
        </div>
        {o.info?.description && <p className="text-mut">{o.info.description}</p>}
        {o.problem && <p role="alert" className="text-coral">{o.problem}</p>}
        <p className="flex flex-wrap gap-x-4 text-xs text-mut">
          {o.info && <><span>★ {o.info.stargazerCount}</span><span>⑂ {o.info.forkCount}</span></>}
          <span>Branch <b className="text-fg">{o.branch}</b></span><span>{o.changed} changed file{o.changed === 1 ? "" : "s"}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {o.info && <a className="btn flex items-center gap-1 py-1" href={o.info.url} target="_blank" rel="noreferrer"><Icon name="link" />Open on GitHub</a>}
          <button className="btn2 py-1" disabled={busy} onClick={() => act("pull", {}, "Pulled the latest changes")}>Pull</button>
          <button className="btn2 py-1" disabled={busy} onClick={() => act("push", {}, "Pushed your commits")}>Push</button>
          <button className="btn2 py-1" onClick={() => goto("pulls")}>Pull requests</button>
          <button className="chipbtn" disabled={busy} onClick={load}>Refresh</button>
        </div>
      </section>

      <label className="flex cursor-pointer items-start gap-2 rounded-2xl border border-line bg-bg p-4">
        <input type="checkbox" className="mt-0.5" checked={o.aiAllowed} onChange={(e) => rpc("github_ai", { project_id: project.id, on: e.target.checked }).then(load).catch(ctx.fail)} />
        <span><b className="text-fg">Let AI tools change this repository</b><span className="block text-xs text-mut">Off: Claude Code, Antigravity, Codex and others can only read it. On: they can also commit, push, open and merge pull requests and manage issues, using your GitHub sign-in.</span></span>
      </label>

      <Changes ctx={ctx} project={project} done={load} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          {list("Open issues", o.issues, "No open issues.")}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; act("create_issue", { title: new FormData(form).get("title") }, "Issue created on GitHub").then(() => form.reset()); }}>
            <input name="title" required maxLength={200} className="input" placeholder="New GitHub issue" aria-label="New GitHub issue" />
            <button className="btn2 shrink-0" disabled={busy}>Create</button>
          </form>
          {list("Open pull requests", o.prs, "No open pull requests.")}
        </div>
        <div className="space-y-4">
          <section className={card}>
            <h3 className="font-semibold">Recent commits</h3>
            {o.commits.map((c) => <p key={c.hash} className="flex gap-2"><span className="font-mono text-xs text-violet">{c.hash}</span><span className="min-w-0 flex-1 truncate">{c.message}</span><span className="text-xs text-mut">{day(c.when)}</span></p>)}
          </section>
          <section className={card}>
            <h3 className="font-semibold">Checks and releases</h3>
            {!o.runs.length && !o.releases.length && <p className="text-mut">No workflow runs or releases yet.</p>}
            {o.runs.map((r) => <a key={r.url} className="flex gap-2" href={r.url} target="_blank" rel="noreferrer"><Badge status={r.conclusion === "success" ? "success" : r.status !== "completed" ? "in progress" : "failed"} /><span className="min-w-0 flex-1 truncate">{r.workflowName}: {r.displayTitle}</span></a>)}
            {o.releases.map((r) => <p key={r.tagName} className="flex gap-2"><span className="pill">{r.tagName}</span><span className="min-w-0 flex-1 truncate">{r.name}</span><span className="text-xs text-mut">{day(r.publishedAt)}</span></p>)}
          </section>
        </div>
      </div>
    </div>
  );
}
