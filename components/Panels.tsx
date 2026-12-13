"use client";
// Workspace settings: name and icon, people, AI agents, data.
import { useEffect, useRef, useState } from "react";
import AgentAvatar from "@/components/ui/agent-avatar";
import { ICONS, rpc, type Member, type Project, type Workspace } from "./api";
import { AgentMark, AGENTS, useChoice } from "./Compose";
import { ConnectClients } from "./ConnectClients";
import { OllamaModels } from "./OllamaModels";
import { Avatar, Badge, Empty, Mark, sure, toast } from "./ui";

/** A picked picture as a small square PNG; a GIF is kept as it is so it stays animated. */
async function toIcon(file: File) {
  const dataUrl = (blob: Blob) => new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsDataURL(blob); });
  if (file.type === "image/gif") {
    if (file.size > 140_000) throw new Error("An animated GIF must be under 140 KB");
    return dataUrl(file);
  }
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
  return canvas.toDataURL("image/png");
}
const faces = () => Array.from({ length: 6 }, () => `agent:${Math.random().toString(36).slice(2, 9)}`);
const card = "space-y-3 rounded-2xl border border-line bg-bg p-4";

type Custom = { id: number; name: string; ai: string; model: string; project: Project };

function Agents({ projects, openAgent }: { projects: Project[]; openAgent: (projectId: number, id: number) => void }) {
  const choice = useChoice();
  const [custom, setCustom] = useState<Custom[] | null>(null);
  useEffect(() => {
    Promise.all(projects.map((p) => rpc<Omit<Custom, "project">[]>("list_agents", { project_id: p.id }).then((list) => list.map((a) => ({ ...a, project: p })))))
      .then((lists) => setCustom(lists.flat())).catch((e) => toast(e.message, "failed"));
  }, [projects.map((p) => p.id).join()]);
  return (
    <>
      <section className={card}>
        <h3 className="font-semibold">AI on this computer</h3>
        {!choice.available ? <p className="animate-pulse text-mut">Checking...</p> : Object.entries(AGENTS).map(([id, label]) => {
          const n = choice.available![id]?.length ?? 0;
          return (
            <div key={id} className="flex items-center gap-2">
              <AgentMark id={id} /><span className="text-fg">{label}</span><span className="text-xs text-mut">{n ? `${n} model${n > 1 ? "s" : ""}` : "Not found or not running"}</span>
              <span className="ml-auto"><Badge status={n ? "live" : "stopped"} /></span>
            </div>
          );
        })}
      </section>
      <section className={card}>
        <h3 className="font-semibold">Ollama models</h3>
        <p className="text-xs text-mut">Free and private: they run on this computer. Downloads are large.</p>
        <OllamaModels changed={choice.reload} />
      </section>
      <section className={card}>
        <h3 className="font-semibold">Agents you built</h3>
        {custom && !custom.length && <Empty small kind="messages" text="No agents yet" hint="Open a project, then Agents, to build one." />}
        {custom?.map((a) => (
          <button key={a.id} className="flex w-full cursor-pointer items-center gap-2 rounded-lg p-1 text-left hover:bg-hover" onClick={() => openAgent(a.project.id, a.id)}>
            <AgentAvatar seed={a.name} size={28} animated={false} />
            <span className="min-w-0 flex-1"><span className="block truncate text-fg">{a.name}</span><span className="block text-xs text-mut">{a.project.name}</span></span>
            <span className="text-xs text-mut">{a.ai ? `${AGENTS[a.ai]} · ${a.model.replace("opencode/", "")}` : "Uses your current model"}</span>
          </button>
        ))}
      </section>
    </>
  );
}

function Backups({ onError }: { onError: (m: string) => void }) {
  const [list, setList] = useState<{ name: string; size: number; made: string }[]>([]);
  const load = () => rpc("list_backups").then(setList).catch((e) => onError(e.message));
  useEffect(() => { load(); }, []);
  return (
    <section className={card}>
      <div className="flex items-center gap-2">
        <h3 className="mr-auto font-semibold">Backup and restore</h3>
        <button className="btn py-1" onClick={() => rpc("backup_now").then(() => { toast("Backup made", "success"); load(); }).catch((e) => onError(e.message))}>Back up now</button>
      </div>
      <p className="text-xs text-mut">The database is backed up once a day. Uploaded pictures and videos are in data/media and are not part of these backups.</p>
      {list.map((b) => (
        <div key={b.name} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg">{b.name}</span>
          <span className="text-xs text-mut">{(b.size / 1024 / 1024).toFixed(1)} MB · {new Date(b.made).toLocaleString()}</span>
          <button className="btn2 py-0.5" onClick={async () => {
            if (await sure(`Restore "${b.name}"? Everything changed after it was made will be replaced. The current data is saved first. It takes effect when you restart the app.`, "Restore"))
              rpc("restore_backup", { name: b.name }).then(() => toast("Restart the app (start.bat) to finish restoring", "info")).catch((e) => onError(e.message));
          }}>Restore</button>
        </div>
      ))}
    </section>
  );
}

export function WorkspaceSettings({ tab, workspace, members, projects, openAgent, changed, onError }: {
  tab: string; workspace: Workspace; members: Member[]; projects: Project[]; openAgent: (projectId: number, id: number) => void; changed: () => void; onError: (m: string) => void;
}) {
  const [token, setToken] = useState("");
  const [random, setRandom] = useState(faces);
  const picture = useRef<HTMLInputElement>(null);
  const url = `${location.origin}/api/mcp`;
  const own = workspace.role === "owner";
  const act = (action: string, args: object, done = "Saved") => rpc(action, { workspace_id: workspace.id, ...args }).then(() => { changed(); toast(done, "success"); }).catch((e) => onError(e.message));
  const setIcon = (icon: string) => act("update_workspace", { icon }, "Icon changed");
  const choose = (value: string, label: string, child: React.ReactNode) => (
    <button type="button" key={value} role="radio" aria-label={label} aria-checked={workspace.icon === value} disabled={!own} onClick={() => setIcon(value)}
      className="grid size-11 cursor-pointer place-items-center rounded-xl border border-line text-lg hover:border-smoke aria-checked:border-accent aria-checked:bg-hover">{child}</button>
  );

  async function download() {
    const blob = new Blob([JSON.stringify(await rpc("export_data"), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "project-manager-export.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="max-w-2xl space-y-4 p-6">
      {tab === "general" && (
        <>
          <section className={card}>
            <div className="flex items-center gap-4">
              <span className="grid size-16 shrink-0 place-items-center rounded-2xl border border-line bg-raised"><Mark icon={workspace.icon} size={40} /></span>
              <form key={`${workspace.id}-${workspace.name}`} className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); act("update_workspace", Object.fromEntries(new FormData(e.currentTarget)), "Name changed"); }}>
                <input className="input" name="name" aria-label="Workspace name" defaultValue={workspace.name} disabled={!own} required />
                {own && <button className="btn shrink-0">Save</button>}
              </form>
            </div>
          </section>
          <section className={card}>
            <h3 className="font-semibold">Icon</h3>
            <div role="radiogroup" aria-label="Emoji icon" className="flex flex-wrap gap-1">{ICONS.map((i) => choose(i, i || "Default icon", i || "▢"))}</div>
            <p className="text-xs text-mut">Animated agent faces</p>
            <div role="radiogroup" aria-label="Animated icon" className="flex flex-wrap items-center gap-1">
              {random.map((face) => choose(face, "Animated face", <AgentAvatar seed={face.slice(6)} size={32} />))}
              <button type="button" className="chipbtn" disabled={!own} onClick={() => setRandom(faces())}>🎲 Random</button>
            </div>
            <button type="button" className="btn2 py-1" disabled={!own} onClick={() => picture.current?.click()}>Upload your own (picture or GIF)</button>
            <input ref={picture} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) toIcon(f).then(setIcon).catch((x) => onError(x.message));
            }} />
          </section>
        </>
      )}

      {tab === "members" && (
        <>
          <section className={card}>
            <h3 className="font-semibold">Members · {members.length}</h3>
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-2">
                <Avatar name={m.name} size={28} />
                <span className="min-w-0 flex-1"><span className="block truncate text-fg">{m.name}</span><span className="block truncate text-xs text-mut">{m.email}</span></span>
                <span className="pill capitalize">{m.role}</span>
                {own && m.role !== "owner" && <button className="btn2 py-0.5" onClick={async () => { if (await sure(`Remove ${m.name} from this workspace?`, "Remove")) act("remove_member", { user_id: m.id }, "Member removed"); }}>Remove</button>}
              </div>
            ))}
          </section>
          {own && (
            <section className={card}>
              <h3 className="font-semibold">Invite a member</h3>
              <p className="text-xs text-mut">This app runs on your computer, so no email is sent. They create an account on its login page first, then you add them here.</p>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; act("add_member", Object.fromEntries(new FormData(form)), "Member added").then(() => form.reset()); }}>
                <input className="input" name="email" type="email" placeholder="Their email" aria-label="Member email" required />
                <button className="btn shrink-0">Invite</button>
              </form>
              <button type="button" className="chipbtn" onClick={() => navigator.clipboard.writeText(location.origin).then(() => toast("Sign-up link copied", "success")).catch((e) => onError(e.message))}>Copy sign-up link</button>
            </section>
          )}
        </>
      )}

      {tab === "agents" && (
        <>
          <Agents projects={projects} openAgent={openAgent} />
          <section className={card}>
            <h3 className="font-semibold">Plugins: your AI tool</h3>
            <ConnectClients token={token} />
          </section>
          <section className={card}>
            <h3 className="font-semibold">Connect an outside AI (MCP)</h3>
            <p className="text-mut">It acts as you. Each project also has a Copy connect prompt button.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => rpc("new_api_token").then((r) => setToken(r.token)).catch((e) => onError(e.message))}>Generate token</button>
              <button className="btn2" onClick={async () => { if (await sure("Disconnect every agent that uses a token?")) rpc("revoke_api_tokens").then(() => setToken("")).catch((e) => onError(e.message)); }}>Revoke all tokens</button>
            </div>
            {token && (
              <>
                <p className="text-mut">Shown once. For Claude Code, run:</p>
                <pre className="overflow-x-auto rounded-lg bg-raised p-3 text-xs">{`claude mcp add --transport http project-manager ${url} --header "Authorization: Bearer ${token}"`}</pre>
                <p className="text-mut">For other MCP clients:</p>
                <pre className="overflow-x-auto rounded-lg bg-raised p-3 text-xs">{JSON.stringify({ mcpServers: { "project-manager": { url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2)}</pre>
              </>
            )}
          </section>
        </>
      )}

      {tab === "data" && (
        <section className={card}>
          <h3 className="font-semibold">Your data</h3>
          <p className="text-mut">Stored in the data folder of this app, with a daily backup. {projects.length} projects in this workspace.</p>
          <button className="btn2" onClick={() => download().catch((e) => onError(e.message))}>Export JSON</button>
        </section>
      )}
      {tab === "data" && <Backups onError={onError} />}
    </div>
  );
}
