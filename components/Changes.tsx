"use client";
// What changed in the project folder right now: read it, commit it, push it, or open a pull request.
import { useEffect, useState } from "react";
import { rpc, type Ctx, type Project } from "./api";
import { Empty, sure, toast } from "./ui";

type File_ = { path: string; state: string; added: number; removed: number; secret: boolean };
type Data = { repo: boolean; remote: boolean; branch: string; main: string; ahead: number; files: File_[] };
const WORD: Record<string, [string, string]> = { "??": ["new", "text-green"], A: ["new", "text-green"], M: ["changed", "text-accent"], D: ["deleted", "text-coral"] };

export function Changes({ ctx, project, done }: { ctx: Ctx; project: Project; done?: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [left, setLeft] = useState<string[]>([]); // unticked files; new changes start ticked
  const [open, setOpen] = useState("");
  const [diff, setDiff] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => rpc<Data>("git_changes", { project_id: project.id }).then(setData).catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 5000);
    return () => clearInterval(t);
  }, [project.id, project.folder]);
  if (!data?.repo) return null;

  const picked = data.files.filter((f) => !f.secret && !left.includes(f.path)).map((f) => f.path);
  const show = (path: string) => {
    setDiff("");
    setOpen(open === path ? "" : path);
    if (open !== path) rpc("git_file", { project_id: project.id, path }).then((r) => setDiff(r.diff || "No text to show")).catch(ctx.fail);
  };
  const act = async (action: string, ok: string, args: object = {}) => {
    setBusy(true);
    try {
      await rpc("github_do", { project_id: project.id, action, ...args });
      toast(ok, "success");
      if (action !== "push") setTitle("");
      await load();
      done?.();
    } catch (e) {
      ctx.fail(e as Error);
    }
    setBusy(false);
  };
  const publish = async (action: "commit_push" | "create_pr") => {
    const names = picked.slice(0, 10).join("\n");
    if (!(await sure(`${action === "create_pr" ? "Open a pull request" : "Commit and push to " + data.branch} with ${picked.length} file(s) on GitHub?\n\n${names}`, "Push"))) return;
    if (action === "create_pr") return act("create_pr", "Pull request opened", { title, files: picked });
    await act("commit", "Committed", { title, files: picked });
    await act("push", "Pushed to GitHub");
  };
  const ready = !busy && !!title.trim() && picked.length > 0;

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-bg p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-semibold">Your changes <span className="text-mut">{data.files.length}</span></h3>
        <span className="pill">on {data.branch}</span>
        {data.ahead > 0 && <button className="btn py-1" disabled={busy} onClick={() => act("push", "Pushed to GitHub")}>Push {data.ahead} commit{data.ahead > 1 ? "s" : ""}</button>}
        {data.main && data.branch !== data.main && <button className="btn2 py-1" disabled={busy} onClick={() => act("switch_main", `Back on ${data.main}`)}>Back to {data.main}</button>}
      </div>
      {!data.files.length && <Empty small kind="done" text="No uncommitted changes" hint="Edit a file in the project and it shows here." />}
      {data.files.map((f) => (
        <div key={f.path} className="rounded-lg border border-line">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <input type="checkbox" aria-label={`Include ${f.path}`} disabled={f.secret} checked={picked.includes(f.path)} onChange={() => setLeft(left.includes(f.path) ? left.filter((p) => p !== f.path) : [...left, f.path])} />
            <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left" aria-expanded={open === f.path} onClick={() => show(f.path)}>
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg">{f.path}</span>
              {f.secret && <span className="pill">looks secret</span>}
              <span className="font-mono text-[11px]"><span className="text-green">+{f.added}</span> <span className="text-coral">−{f.removed}</span></span>
              <span className={`w-14 text-right text-[11px] ${WORD[f.state]?.[1] ?? "text-mut"}`}>{WORD[f.state]?.[0] ?? f.state}</span>
            </button>
          </div>
          {open === f.path && <pre className="max-h-80 overflow-auto border-t border-line p-2 font-mono text-[11px] leading-5">{diff.split("\n").map((l, i) => <div key={i} className={l.startsWith("+") ? "text-green" : l.startsWith("-") ? "text-coral" : l.startsWith("@@") ? "text-violet" : "text-mut"}>{l || " "}</div>)}</pre>}
        </div>
      ))}
      {data.files.length > 0 && (
        <div className="space-y-2">
          <input className="input" aria-label="What did you change?" placeholder="What did you change? e.g. Fix the login page" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button className="btn2 py-1" disabled={!ready} onClick={() => act("commit", "Committed", { title, files: picked })}>Commit</button>
            {data.remote && <button className="btn2 py-1" disabled={!ready} onClick={() => publish("commit_push")}>Commit and push</button>}
            {data.remote && <button className="btn py-1" disabled={!ready} onClick={() => publish("create_pr")}>Create pull request</button>}
          </div>
        </div>
      )}
    </section>
  );
}
