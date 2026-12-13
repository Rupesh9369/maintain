"use client";
// Chat history: the list, its right-click actions, and one agent's room.
import { useState } from "react";
import type { Ctx } from "./api";
import { AgentPanel, type Persona } from "./AgentPanel";
import { ContextMenu, type Menu } from "./Menu";
import { Empty, Icon, Picker, useStored, sure } from "./ui";

export type Chat = { id: string; title: string; projectId: number; pinned?: boolean; archived?: boolean };
const fresh = () => `t-${Date.now()}`;

export function ChatList({ wsId, chats, setChats, picked, pick, notify }: {
  wsId: number; chats: Chat[]; setChats: (c: Chat[]) => void; picked: string; pick: (id: string) => void; notify?: (m: string) => void;
}) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [archived, setArchived] = useState(false);
  const patch = (id: string, p: Partial<Chat>) => setChats(chats.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const shown = chats.filter((c) => !!c.archived === archived).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

  const actions = (c: Chat, x: number, y: number) => setMenu({ x, y, title: c.title, items: [
    { label: c.pinned ? "Unpin" : "Pin", run: () => patch(c.id, { pinned: !c.pinned }) },
    { label: "Rename...", run: () => { const title = prompt("Chat name", c.title)?.trim(); if (title) patch(c.id, { title }); } },
    { label: "Copy conversation", run: () => {
      const turns = JSON.parse(localStorage.getItem(`chat:${wsId}:${c.id}`) ?? "[]") as { role: string; content: string }[];
      navigator.clipboard.writeText(turns.map((t) => `${t.role}: ${t.content}`).join("\n\n")).then(() => notify?.("Copied")).catch(() => {});
    } },
    { label: c.archived ? "Unarchive" : "Archive", run: () => patch(c.id, { archived: !c.archived }) },
    { label: "Delete...", danger: true, run: async () => {
      if (!await sure(`Really delete "${c.title}"? This cannot be undone.`)) return;
      setChats(chats.filter((x) => x.id !== c.id));
      localStorage.removeItem(`chat:${wsId}:${c.id}`);
      if (c.id === picked) pick(fresh());
    } },
  ] });

  return (
    <>
      {!shown.length && <Empty small kind="messages" text={archived ? "Nothing archived" : "No chats yet"} hint={archived ? "Archived chats show here." : "Say something to start one."} />}
      {shown.map((c) => (
        <div key={c.id} className="group flex items-center" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); actions(c, e.clientX, e.clientY); }}>
          <button className={`nav ${picked === c.id ? "nav-on" : ""}`} onClick={() => pick(c.id)}><span className="truncate">{c.pinned ? "📌 " : ""}{c.title}</span></button>
          <button className="iconbtn size-6 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Options for ${c.title}`} onClick={(e) => actions(c, e.clientX, e.clientY)}><Icon name="dots" /></button>
        </div>
      ))}
      {(archived || chats.some((c) => c.archived)) && <button className="nav mt-2 text-xs text-mut" onClick={() => setArchived(!archived)}>{archived ? "‹ Back to chats" : "Archived"}</button>}
      {menu && <ContextMenu menu={menu} close={() => setMenu(null)} />}
    </>
  );
}

/** A project's chat, or one agent's: the conversation in the middle, history (and the agents) at the side. */
export function AgentRoom({ ctx, projectId, id, agent, mascot, agents, openAgent, notify, close }: {
  ctx: Ctx; projectId: number; id: string; agent?: Persona; mascot?: React.ReactNode; notify: (m: string) => void; close: () => void;
  agents?: { id: string; label: string; mark?: React.ReactNode }[]; openAgent?: (tab: string) => void;
}) {
  const [chats, setChats] = useStored<Chat[]>(`agentchats:${ctx.wsId}:${projectId}:${id}`, []);
  const [thread, setThread] = useState(() => chats.find((c) => !c.archived)?.id ?? fresh());
  const [shown, setShown] = useState(() => window.innerWidth > 768);
  const [side, setSide] = useState<"History" | "Agents">("History");
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5">
        <button className="chipbtn" aria-pressed={shown} onClick={() => setShown(!shown)}><Icon name="chat" />History</button>
        <button className="chipbtn ml-auto" onClick={() => setThread(fresh())}><Icon name="compose" />New chat</button>
      </div>
      <div className="split flex min-h-0 flex-1">
        {shown && (
          <aside aria-label="Chat history" className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-line p-2">
            {agents && (
              <div className="mb-2 flex gap-1">
                {(["History", "Agents"] as const).map((t) => <button key={t} className={`chip ${side === t ? "chip-on" : ""}`} aria-pressed={side === t} onClick={() => setSide(t)}>{t}</button>)}
              </div>
            )}
            {side === "Agents" && agents
              ? agents.map((a) => <button key={a.id} className="nav" onClick={() => openAgent?.(a.id)}><span className="flex min-w-0 items-center gap-2">{a.mark}<span className="truncate">{a.label}</span></span></button>)
              : <ChatList wsId={ctx.wsId} chats={chats} setChats={setChats} picked={thread} pick={setThread} notify={notify} />}
          </aside>
        )}
        <AgentPanel key={thread} full inProject thread={thread} projectId={projectId} persona={agent || mascot ? id : undefined} custom={agent} mascot={mascot} ctx={ctx} close={close}
          titled={(title, pid) => setChats([{ id: thread, title, projectId: pid }, ...chats.filter((c) => c.id !== thread)].slice(0, 50))} />
      </div>
    </div>
  );
}

/** The side chat, with the same history as the project's Chat page. */
export function SideChat({ first, issue, persona, projectId, ...props }: React.ComponentProps<typeof AgentPanel>) {
  const [chats, setChats] = useStored<Chat[]>(`agentchats:${props.ctx.wsId}:${projectId ?? 0}:${persona ?? "chat"}`, []);
  // a chat about one issue keeps its own conversation; a question sent in starts a new one
  const [thread, setThread] = useState(() => (issue ? undefined : first ? fresh() : chats.find((c) => !c.archived)?.id ?? fresh()));
  const [ask, setAsk] = useState(first);
  const open = (id: string) => { setAsk(undefined); setThread(id); };
  return (
    <AgentPanel {...props} key={thread ?? "issue"} thread={thread} first={ask} issue={issue} persona={persona} projectId={projectId}
      titled={(title, pid) => { if (thread) setChats([{ id: thread, title, projectId: pid }, ...chats.filter((c) => c.id !== thread)].slice(0, 50)); }}
      menu={!issue && (
        <>
          <Picker title="History" className="iconbtn" trigger={<Icon name="chat" />} value={thread} options={chats.filter((c) => !c.archived).map((c) => [c.id, c.title] as [string, string])} onPick={(v) => open(String(v))} />
          <button className="iconbtn" aria-label="New chat" title="New chat" onClick={() => open(fresh())}><Icon name="compose" /></button>
        </>
      )} />
  );
}
