"use client";
import { useState } from "react";
import type { Project, Workspace } from "./api";
import { Avatar, Icon, Logo, Mark, useStored, type IconName } from "./ui";

const Item = ({ label, keys, onClick, menu }: { label: string; keys?: string; onClick: () => void; menu: string }) => (
  <button className="nav" popoverTarget={menu} popoverTargetAction="hide" onClick={onClick}>
    <span>{label}</span>{keys && <span className="text-mut">{keys}</span>}
  </button>
);

export type Section = "home" | "projects" | "inbox" | "work" | "review";
const RAIL: [Section, string][] = [["home", "Home"], ["projects", "Projects"], ["inbox", "Inbox"], ["work", "Workbench"], ["review", "Reviews"]];

export function Rail(p: {
  user: { name: string; local?: boolean }; section: Section; width: number; unread: number; reviews: number; workspaces: Workspace[]; wsId: number;
  go: (s: Section) => void; toggleWide: () => void; preferences: () => void; settings: () => void; shortcuts: () => void;
  pickWorkspace: (id: number) => void; newWorkspace: () => void; logout: () => void;
}) {
  const wide = p.width >= 64;
  const counts: Partial<Record<Section, number>> = { inbox: p.unread, review: p.reviews };
  return (
    <nav aria-label="Main" className="flex shrink-0 flex-col items-center gap-1 overflow-hidden py-2" style={{ width: p.width }}>
      <button popoverTarget="user-menu" aria-label="Account menu" className="mb-3 cursor-pointer"><Avatar name={p.user.name} size={30} /></button>
      {RAIL.map(([id, label]) => (
        <button key={id} title={label} aria-label={label} aria-current={p.section === id ? "page" : undefined} onClick={() => p.go(id)}
          className={`relative flex cursor-pointer flex-col items-center gap-1 rounded-lg text-[11px] font-medium hover:bg-hover ${wide ? "w-[calc(100%-8px)] py-1.5" : "w-8 py-2"} ${p.section === id ? "bg-hover text-fg" : "text-mut"}`}>
          <Icon name={id === "projects" ? "box" : id} size={18} />
          {wide && label}
          {!!counts[id] && <span className="absolute top-0.5 right-1 min-w-4 rounded-full bg-violet px-1 text-[10px] leading-4 text-white">{counts[id]}</span>}
        </button>
      ))}
      <button popoverTarget="app-menu" aria-label="Help menu" className="mt-auto cursor-pointer p-1"><Logo size={24} /></button>

      <div id="user-menu" popover="auto" className="menu top-12 left-2">
        <Item menu="user-menu" label="Preferences..." keys="G then S" onClick={p.preferences} />
        <hr />
        <Item menu="user-menu" label="Workspace settings" keys="G then K" onClick={p.settings} />
        <Item menu="user-menu" label="Invite and manage members" onClick={p.settings} />
        <hr />
        <div className="px-2 py-1 text-[11px] text-mut">Switch workspace</div>
        {p.workspaces.map((w) => <Item key={w.id} menu="user-menu" label={`${/^(agent|data):/.test(w.icon) ? "" : w.icon} ${w.name}`.trim()} keys={w.id === p.wsId ? "✓" : ""} onClick={() => p.pickWorkspace(w.id)} />)}
        <Item menu="user-menu" label="+ New workspace" onClick={p.newWorkspace} />
        <hr />
        {!p.user.local && <Item menu="user-menu" label="Log out" keys="Alt ⇧ Q" onClick={p.logout} />}
      </div>

      <div id="app-menu" popover="auto" className="menu bottom-10 left-2">
        <Item menu="app-menu" label="Connect AI agents" onClick={p.settings} />
        <Item menu="app-menu" label="Keyboard shortcuts" keys="Ctrl /" onClick={p.shortcuts} />
        <Item menu="app-menu" label={wide ? "Use small sidebar" : "Use large sidebar"} keys="[" onClick={p.toggleWide} />
      </div>
    </nav>
  );
}

export const Row = ({ icon, label, on, onClick, badge, dot, mark, onMenu }: { icon: IconName; label: string; on?: boolean; onClick: () => void; badge?: number; dot?: boolean; mark?: React.ReactNode; onMenu?: (e: React.MouseEvent) => void }) => (
  <button className={`nav ${on ? "nav-on" : ""}`} onClick={onClick} onContextMenu={onMenu && ((e) => { e.preventDefault(); e.stopPropagation(); onMenu(e); })}>
    <span className="flex min-w-0 items-center gap-2">{mark ?? <Icon name={icon} />}<span className="truncate">{label}</span></span>
    {badge ? <span className="text-[11px] text-mut">{badge}</span> : dot ? <span className="size-1.5 rounded-full bg-violet" /> : null}
  </button>
);
export const Heading = ({ children }: { children: React.ReactNode }) => <p className="mt-4 px-2 pb-1 text-[11px] font-medium text-ash">{children}</p>;
export const Frame = ({ width, children }: { width: number; children: React.ReactNode }) => (
  <nav aria-label="Sidebar" className="flex shrink-0 flex-col overflow-y-auto px-1.5 py-2" style={{ width }}>{children}</nav>
);

// ---- workspace sidebar and its customization

type Group = "personal" | "workspace";
type Show = "always" | "badged" | "never";
export type SidebarConfig = { badge: "count" | "dot"; order: Record<Group, string[]>; show: Record<string, Show> };

const ITEMS: Record<string, [string, IconName]> = {
  issues: ["My issues", "issues"],
  chat: ["Chat", "chat"], code: ["Code", "code"], drafts: ["Drafts", "draft"], members: ["Members", "members"], trash: ["Trash", "trash"],
};
export const DEFAULT_SIDEBAR: SidebarConfig = {
  badge: "count",
  order: { personal: ["issues"], workspace: ["chat", "code", "drafts", "members", "trash"] },
  show: { drafts: "badged", members: "never" },
};

export function Sidebar(p: {
  width: number; title: React.ReactNode; config: SidebarConfig; badges: Record<string, number>; view: string; projects: Project[];
  go: (view: string) => void; openProject: (id: number) => void; newIssue: () => void; newProject: () => void; customize: () => void;
}) {
  const rows = (group: Group) =>
    p.config.order[group]
      .filter((key) => ITEMS[key] && (p.config.show[key] === "never" ? false : p.config.show[key] === "badged" ? p.badges[key] > 0 : true))
      .map((key) => <Row key={key} icon={ITEMS[key][1]} label={ITEMS[key][0]} on={p.view === key} badge={p.badges[key]} dot={p.config.badge === "dot"} onClick={() => p.go(key)} />);

  return (
    <Frame width={p.width}>
      <div className="mb-2 flex items-center gap-1 pl-2">
        <span className="mr-auto truncate font-semibold text-fg">{p.title}</span>
        <button popoverTarget="home-menu" aria-label="Sidebar options" className="iconbtn home-anchor"><Icon name="dots" /></button>
        <button aria-label="New issue" title="New issue (C)" className="iconbtn" onClick={p.newIssue}><Icon name="compose" /></button>
      </div>
      <div id="home-menu" popover="auto" className="menu home-menu">
        <Item menu="home-menu" label="New project from a folder..." onClick={p.newProject} />
        <Item menu="home-menu" label="Customize sidebar..." onClick={p.customize} />
      </div>
      {rows("personal")}
      <Heading>Projects</Heading>
      {p.projects.map((x) => <Row key={x.id} icon="box" mark={<Mark icon={x.icon} />} label={x.name} badge={x.open} dot={p.config.badge === "dot"} onClick={() => p.openProject(x.id)} />)}
      <Row icon="plus" label="New project" onClick={p.newProject} />
      <Heading>Workspace</Heading>
      {rows("workspace")}
    </Frame>
  );
}

export const SETTINGS: [string, string, IconName][] = [["general", "General", "home"], ["members", "Members", "members"], ["agents", "AI agents", "bolt"], ["data", "Data", "box"], ["preferences", "Preferences", "filter"]];

export function SettingsSidebar({ width, tab, open, back }: { width: number; tab: string; open: (tab: string) => void; back: () => void }) {
  return (
    <Frame width={width}>
      <button className="nav mb-2 text-mut" onClick={back}><span>‹ Back</span></button>
      <p className="px-2 pb-2 font-semibold text-fg">Workspace settings</p>
      {SETTINGS.map(([id, label, icon]) => <Row key={id} icon={icon} label={label} on={tab === id} onClick={() => open(id)} />)}
    </Frame>
  );
}

// ---- inside a project

export const PROJECT_PAGES: [string, [string, string, IconName][]][] = [
  ["", [["overview", "Overview", "home"], ["ask", "Ask", "chat"], ["assets", "Assets", "display"], ["stack", "Stack & features", "box"], ["issues", "All issues", "issues"]]],
  ["Work", [["github", "GitHub", "link"], ["pulls", "Pull requests", "review"], ["planning", "Planning", "calendar"], ["roadmap", "Roadmap", "views"], ["insights", "Insights", "display"], ["todo", "To do", "compose"], ["features", "Features", "bolt"], ["errors", "Errors", "inbox"], ["backlog", "Backlog", "views"], ["reviews", "Reviews", "review"], ["releases", "Releases", "play"], ["debt", "Tech debt", "tag"], ["security", "Security", "filter"], ["done", "Done", "issues"], ["cancelled", "Cancelled", "close"]]],
  ["Manage", [["chat", "Chat", "chat"], ["agents", "Agents", "members"], ["automations", "Automations", "bolt"], ["documents", "Documents", "doc"]]],
  ["Code", [["files", "Files", "code"], ["settings", "Settings", "dots"]]],
  ["Grow", [["marketing", "Marketing", "bolt"]]],
  ["Launch", [["launch", "Launch list", "up"], ["changelog", "Changelog", "doc"]]],
];

const YOUTUBE_PAGES: typeof PROJECT_PAGES = [
  ["", [["overview", "Overview", "home"]]],
  ["Videos", [["ideas", "Ideas", "bolt"], ["pipeline", "Pipeline", "display"], ["shorts", "Shorts", "play"], ["schedule", "Schedule", "calendar"], ["analytics", "Analytics", "views"]]],
  ["Work", [["issues", "Tasks", "issues"], ["done", "Done", "review"]]],
  ["Grow", [["marketing", "Marketing", "bolt"]]],
  ["Manage", [["chat", "Chat", "chat"], ["agents", "Agents", "members"], ["documents", "Documents", "doc"], ["files", "Files", "code"], ["media", "Media", "display"], ["activity", "Activity", "work"], ["settings", "Settings", "dots"]]],
];
const SAAS_ONLY = ["releases", "sprints", "requests", "incidents", "debt", "security"];
export const pagesFor = (category: string): typeof PROJECT_PAGES => (category === "youtube" ? YOUTUBE_PAGES
  : category === "saas" ? PROJECT_PAGES : PROJECT_PAGES.map(([group, pages]) => [group, pages.filter((p) => !SAAS_ONLY.includes(p[0]))]));

export type Sub = { id: string; label: string; mark: React.ReactNode; onMenu?: (e: React.MouseEvent) => void };

export function ProjectSidebar({ width, project, tab, counts, dots, subs, open, back, newIssue }: {
  width: number; project: Project; tab: string; counts: Record<string, number>; dots?: Set<string>; subs: Record<string, Sub[]>; open: (tab: string) => void; back: () => void; newIssue: () => void;
}) {
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [order, setOrder] = useStored<Record<string, string[]>>("pageOrder2", {});
  const [dragged, setDragged] = useState("");
  // the agents list starts open; the others open when you are inside them
  const isShut = (id: string) => shut[id] ?? (id !== "agents" && !(tab.startsWith(id) || subs[id].some((x) => x.id === tab)));
  // saved order first, anything new keeps its default place
  const sorted = (group: string, pages: [string, string, IconName][]) => {
    const rank = (id: string) => (order[group]?.indexOf(id) ?? -1) + 1 || 100 + pages.findIndex((p) => p[0] === id);
    return [...pages].sort((a, b) => rank(a[0]) - rank(b[0]));
  };
  const move = (group: string, pages: [string, string, IconName][], id: string, to: number) => {
    const ids = sorted(group, pages).map((p) => p[0]);
    if (!ids.includes(id) || to < 0 || to >= ids.length) return;
    ids.splice(ids.indexOf(id), 1);
    ids.splice(to, 0, id);
    setOrder({ ...order, [group]: ids });
  };
  return (
    <Frame width={width}>
      <button className="nav mb-1 text-mut" onClick={back}><span>‹ Workspace</span></button>
      <div className="mb-1 flex items-center gap-2 pl-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-violet/20 text-violet"><Mark icon={project.icon} /></span>
        <span className="mr-auto truncate font-semibold text-fg">{project.name}</span>
        <button aria-label="New issue" title="New issue (C)" className="iconbtn" onClick={newIssue}><Icon name="compose" /></button>
      </div>
      {pagesFor(project.category).map(([group, pages]) => (
        <div key={group} className="contents">
          {group && (
            <button className="mt-4 cursor-pointer px-2 pb-1 text-left text-[11px] font-medium text-ash hover:text-fg" aria-expanded={!closed[group]}
              onClick={() => setClosed({ ...closed, [group]: !closed[group] })}>{group} {closed[group] ? "▸" : "▾"}</button>
          )}
          {!closed[group] && sorted(group, pages).map(([id, label, icon], at) => (
            <div key={id} draggable onDragStart={() => setDragged(id)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); move(group, pages, dragged, at); }}
              onKeyDown={(e) => { if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); move(group, pages, id, at + (e.key === "ArrowUp" ? -1 : 1)); } }}>
              <div className="flex items-center">
                <Row icon={icon} label={label} on={tab === id} badge={counts[id]} dot={dots?.has(id)} onClick={() => open(id)} />
                {subs[id] && (
                  <button className="iconbtn size-6" aria-label={`Show ${label} list`} aria-expanded={!isShut(id)} onClick={() => setShut({ ...shut, [id]: !isShut(id) })}>
                    <span className={isShut(id) ? "-rotate-90" : ""}><Icon name="chevron" /></span>
                  </button>
                )}
              </div>
              {subs[id] && !isShut(id) && (
                <div className="ml-3 border-l border-line pl-1">
                  {subs[id].map((x) => <Row key={x.id} icon="box" mark={x.mark} label={x.label} on={tab === x.id} onClick={() => open(x.id)} onMenu={x.onMenu} />)}
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </Frame>
  );
}

export function CustomizeSidebar({ config, save, close }: { config: SidebarConfig; save: (c: SidebarConfig) => void; close: () => void }) {
  const [dragged, setDragged] = useState("");
  const move = (group: Group, key: string, to: number) => {
    const list = config.order[group].filter((k) => k !== key);
    if (!config.order[group].includes(key) || to < 0 || to > list.length) return;
    list.splice(to, 0, key);
    save({ ...config, order: { ...config.order, [group]: list } });
  };
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label="Customize sidebar" className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-raised p-6">
        <div className="mb-4 flex justify-between">
          <h2 className="text-base font-semibold">Customize sidebar</h2>
          <button className="iconbtn" aria-label="Close" onClick={close}><Icon name="close" /></button>
        </div>
        <label className="flex items-center justify-between rounded-md border border-line p-3 font-medium">
          Default badge style
          <select className="sel" value={config.badge} onChange={(e) => save({ ...config, badge: e.target.value as "count" | "dot" })}>
            <option value="count">Count</option>
            <option value="dot">Dot</option>
          </select>
        </label>
        {(["personal", "workspace"] as Group[]).map((group) => (
          <section key={group}>
            <h3 className="mt-5 mb-2 font-medium capitalize">{group}</h3>
            <div className="rounded-md border border-line p-1">
              {config.order[group].map((key, i) => ITEMS[key] && (
                <div key={key} draggable onDragStart={(e) => { setDragged(key); e.dataTransfer.setData("text/plain", key); }} onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); move(group, dragged, i); }} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-hover">
                  <button type="button" className="cursor-grab text-ash" aria-label={`Move ${ITEMS[key][0]} (arrow keys)`}
                    onKeyDown={(e) => { if (e.key === "ArrowUp") move(group, key, i - 1); if (e.key === "ArrowDown") move(group, key, i + 1); }}>
                    <Icon name="grip" />
                  </button>
                  <Icon name={ITEMS[key][1]} />
                  <span className={`mr-auto ${config.show[key] === "never" ? "text-ash" : "text-fg"}`}>{ITEMS[key][0]}</span>
                  <select className="sel" aria-label={`Visibility of ${ITEMS[key][0]}`} value={config.show[key] ?? "always"}
                    onChange={(e) => save({ ...config, show: { ...config.show, [key]: e.target.value as Show } })}>
                    <option value="always">Always show</option>
                    <option value="badged">Show when badged</option>
                    <option value="never">Don't show</option>
                  </select>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
