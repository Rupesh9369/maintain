"use client";
// A project's pull requests, through this computer's own git and GitHub CLI (no app of ours in between).
import { useEffect, useState } from "react";
import { rpc, shortDate, type Ctx, type Project } from "./api";
import { Badge, Empty, Icon, sure, toast } from "./ui";

type PR = { number: number; title: string; state: string; url: string; headRefName: string; baseRefName: string; isDraft: boolean; createdAt: string; additions: number; deletions: number; changedFiles: number; author: { login: string } };
type Detail = { body: string; commits: { messageHeadline: string }[]; files: { path: string; additions: number; deletions: number }[]; comments: { author: { login: string }; body: string }[] };
const STATE: Record<string, string> = { OPEN: "live", MERGED: "published", CLOSED: "stopped" };

const Command = ({ text }: { text: string }) => (
  <div className="flex items-center gap-2 rounded-lg bg-raised px-3 py-2">
    <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs">{text}</code>
    <button type="button" className="chipbtn shrink-0" onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied", "success")).catch(() => {})}>Copy</button>
  </div>
);

export function PullRequests({ ctx, project, children }: { ctx: Ctx; project: Project; children: React.ReactNode }) {
  const [creating, setCreating] = useState(false);
  const [gh, setGh] = useState<{ account: string; problem?: string } | null>(null);
  const [data, setData] = useState<{ repo: boolean; remote: string; prs: PR[] } | null>(null);
  const [error, setError] = useState("");
  const [state, setState] = useState("all");
  const [mine, setMine] = useState(false);
  const [open, setOpen] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [diff, setDiff] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError("");
    rpc("github_status", {}).then(setGh).catch((e) => setError(e.message));
    rpc("pr_list", { project_id: project.id, state, mine }).then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, [project.id, state, mine]);
  const show = (n: number) => {
    setDetail(null);
    setDiff("");
    setOpen(open === n ? 0 : n);
    if (open !== n) rpc<Detail>("pr_view", { project_id: project.id, number: n }).then(setDetail).catch(ctx.fail);
  };
  const act = async (pr: PR, action: "merge" | "close" | "reopen", question?: string, label?: string) => {
    if (question && !(await sure(question, label))) return;
    setBusy(true);
    rpc("pr_action", { project_id: project.id, number: pr.number, action }).then(() => { toast(`#${pr.number}: ${action} done`, "success"); load(); }).catch(ctx.fail).finally(() => setBusy(false));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">Pull requests</h2>
        {gh?.account && <span className="pill">GitHub: {gh.account}</span>}
        <button className="chipbtn" onClick={load}>Refresh</button>
        <button className="chipbtn" title='Commits saying "fixes CAL-3" move that task to review. This also runs by itself.' onClick={() => rpc("scan_commits", { project_id: project.id }).then((r) => toast(r.moved.length ? `Moved to review: ${r.moved.join(", ")}` : "No new commits name a task", "info")).catch(ctx.fail)}>Check commits</button>
        <button className="btn py-1" aria-expanded={creating} onClick={() => setCreating(!creating)}>{creating ? "Close" : "New pull request"}</button>
      </div>

      {creating && <section className="rounded-2xl border border-line bg-bg">{children}</section>}

      {gh && !gh.account && (
        <section className="space-y-2 rounded-2xl border border-line bg-bg p-4">
          <h3 className="font-semibold">Connect your GitHub</h3>
          <p className="text-mut">The app uses the GitHub CLI on this computer, so your login stays with GitHub. Install it from cli.github.com, run this in a terminal, then press Refresh.</p>
          <Command text="gh auth login --web" />
          {gh.problem && <p className="text-xs text-ash">{gh.problem}</p>}
        </section>
      )}
      {data && !data.repo && <section className="space-y-2 rounded-2xl border border-line bg-bg p-4"><p className="text-mut">This folder is not a git repository yet. In the project folder run:</p><Command text="git init" /><Command text="gh repo create --source=. --private --push" /></section>}
      {data?.repo && !data.remote && <section className="space-y-2 rounded-2xl border border-line bg-bg p-4"><p className="text-mut">This repository is not on GitHub yet. In the project folder run:</p><Command text="gh repo create --source=. --private --push" /></section>}
      {error && <p role="alert" className="text-coral">{error}</p>}

      {data?.remote && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {["all", "open", "merged", "closed"].map((s) => <button key={s} className={`chip capitalize ${state === s ? "chip-on" : ""}`} aria-pressed={state === s} onClick={() => setState(s)}>{s}</button>)}
            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-mut"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Only mine</label>
          </div>
          {!data.prs.length && <Empty small kind="done" text="No pull requests here" hint="Make one from your changed files." />}
          {data.prs.map((pr) => (
            <article key={pr.number} className="overflow-hidden rounded-2xl border border-line bg-bg">
              <button className="flex w-full cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-left hover:bg-hover" aria-expanded={open === pr.number} onClick={() => show(pr.number)}>
                <Badge status={pr.isDraft ? "draft" : STATE[pr.state] ?? "pending"} />
                <span className="min-w-0 flex-1 truncate font-medium text-fg">{pr.title} <span className="text-mut">#{pr.number}</span></span>
                <span className="font-mono text-xs"><span className="text-green">+{pr.additions}</span> <span className="text-coral">−{pr.deletions}</span></span>
                <span className="text-xs text-mut">{pr.changedFiles} files · {pr.author?.login} · {shortDate(pr.createdAt.slice(0, 10))}</span>
              </button>
              {open === pr.number && (
                <div className="space-y-3 border-t border-line p-4">
                  <p className="font-mono text-xs text-mut">{pr.headRefName} → {pr.baseRefName}</p>
                  {!detail ? <p className="animate-pulse text-mut">Loading...</p> : (
                    <>
                      {detail.body && <p className="whitespace-pre-wrap wrap-anywhere">{detail.body}</p>}
                      <div><h4 className="text-xs font-medium text-mut">Commits</h4>{detail.commits.map((c, i) => <p key={i}>• {c.messageHeadline}</p>)}</div>
                      <div><h4 className="text-xs font-medium text-mut">Files</h4>{detail.files.map((f) => <p key={f.path} className="flex gap-2 font-mono text-xs"><span className="min-w-0 flex-1 truncate">{f.path}</span><span className="text-green">+{f.additions}</span><span className="text-coral">−{f.deletions}</span></p>)}</div>
                      {detail.comments.map((c, i) => <p key={i} className="border-l-2 border-line pl-3 whitespace-pre-wrap wrap-anywhere"><b>{c.author.login}</b> {c.body}</p>)}
                      <form className="flex gap-2" onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        rpc("pr_action", { project_id: project.id, number: pr.number, action: "comment", body: new FormData(form).get("body") })
                          .then(() => { form.reset(); toast("Comment posted on GitHub", "success"); return rpc<Detail>("pr_view", { project_id: project.id, number: pr.number }).then(setDetail); }).catch(ctx.fail);
                      }}>
                        <input name="body" required maxLength={5000} className="input" placeholder="Comment on GitHub..." aria-label="Comment" />
                        <button className="btn2 shrink-0">Comment</button>
                      </form>
                    </>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button className="btn2 py-1" onClick={() => rpc("git_diff", { project_id: project.id, number: pr.number }).then((r) => setDiff(r.diff || "No differences")).catch(ctx.fail)}>Show diff</button>
                    <a className="btn2 flex items-center gap-1 py-1" href={pr.url} target="_blank" rel="noreferrer"><Icon name="link" />Open on GitHub</a>
                    <span className="ml-auto" />
                    {pr.state === "OPEN" && <button className="btn2 py-1 text-coral" disabled={busy} onClick={() => act(pr, "close", `Close pull request #${pr.number} on GitHub without merging it?`, "Close")}>Close</button>}
                    {pr.state === "OPEN" && !pr.isDraft && <button className="btn py-1" disabled={busy} onClick={() => act(pr, "merge", `Merge #${pr.number} "${pr.title}" into ${pr.baseRefName} on GitHub?`, "Merge")}>Merge</button>}
                    {pr.state === "CLOSED" && <button className="btn2 py-1" disabled={busy} onClick={() => act(pr, "reopen")}>Reopen</button>}
                  </div>
                  {diff && <pre className="max-h-96 overflow-auto rounded-lg bg-raised p-3 font-mono text-xs">{diff.split("\n").map((l, i) => <div key={i} className={l.startsWith("+") ? "text-green" : l.startsWith("-") ? "text-coral" : l.startsWith("@@") ? "text-violet" : "text-mut"}>{l || " "}</div>)}</pre>}
                </div>
              )}
            </article>
          ))}
        </>
      )}
      {!data && !error && <p className="animate-pulse text-mut">Reading the repository...</p>}
    </div>
  );
}
