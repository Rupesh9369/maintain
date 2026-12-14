"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { channelsOf, PERSONAS, rpc, slug, type Ctx, type Issue, type Member, type Project, type Workspace, PICK_TYPES } from "@/components/api";
import { AgentPanel, type ChatIssue } from "@/components/AgentPanel";
import { Auth, Onboarding } from "@/components/Auth";
import { Composer, type ComposerMode, type Draft } from "@/components/Composer";
import { FolderField } from "@/components/FolderField";
import { Files } from "@/components/Files";
import { NewProject } from "@/components/NewProject";
import { YouTube } from "@/components/YouTube";
import { IssueMenu, type MenuAt } from "@/components/IssueMenu";
import { Dashboard, PlanDialog, Reviews, Workbench } from "@/components/Hub";
import { PlatformMark, PlatformPage, platformOf } from "@/components/Grow";
import { ReviewIntro } from "@/components/ReviewIntro";
import { Board, IssuePage, List } from "@/components/Issues";
import { Documents } from "@/components/Pages";
import { SidePane, type PaneTab } from "@/components/SidePane";
import AgentAvatar from "@/components/ui/agent-avatar";
import { AgentRoom, ChatList, SideChat, type Chat } from "@/components/Chats";
import { ContextMenu, type Menu } from "@/components/Menu";
import { Palette, type Command, type PickKind } from "@/components/Palette";
import { WorkspaceSettings } from "@/components/Panels";
import { ProjectSettings } from "@/components/ProjectSettings";
import { AgentsGrid, InboxSidebar, PROJECT_SETTINGS, ProjectSettingsSidebar, ProjectsSidebar, ReviewSidebar, WorkbenchSidebar } from "@/components/Sections";
import { ProjectOverview } from "@/components/Projects";
import { Media, Releases, Sprints } from "@/components/Saas";
import { Insights, Roadmap, SavedViews, type Filter } from "@/components/Insights";
import { GitHubPage } from "@/components/GitHubPage";
import { AskProject } from "@/components/AskProject";
import { Assets } from "@/components/Assets";
import { AutomationsPage } from "@/components/AutomationsPage";
import { Cancelled, RiskBoard, StackPage } from "@/components/Project360";
import { Changelog, Planning } from "@/components/Planning";
import { PullRequests } from "@/components/PullRequests";
import { LaunchChecklist } from "@/components/LaunchChecklist";
import { Marketing, Planner } from "@/components/Marketing";
import { CustomizeSidebar, DEFAULT_SIDEBAR, pagesFor, ProjectSidebar, SETTINGS, SettingsSidebar, Rail, Sidebar, type Section , type Sub } from "@/components/Shell";
import { Empty, Icon, Loading, Mark, Picker, confetti, Maintain, Resizer, Toasts, sure, toast, useStored } from "@/components/ui";
import { Calendar, ConnectButton, Table } from "@/components/Work";

const CLOSED = ["done", "canceled", "duplicate"];
const open = (i: Issue) => !CLOSED.includes(i.status);
// the focused pages inside a project: which issues belong there, what to say when empty, and for
// Backlog and Done the one status their list shows. Boards always show every status, so a dragged card stays visible.
const LISTS: Record<string, [(i: Issue) => boolean, string, string?]> = {
  issues: [() => true, "No issues yet"],
  cancelled: [() => true, "Nothing cancelled", "canceled"],
  errors: [(i) => i.type === "bug" || i.type === "incident", "No errors"],
  todo: [(i) => i.type === "task", "Nothing to do"],
  features: [(i) => i.type === "feature" || i.type === "request", "No features"],
  backlog: [() => true, "Backlog is empty. Plan with AI can fill it.", "backlog"],
  done: [() => true, "Nothing finished yet", "done"],
  requests: [(i) => i.type === "request", "No customer requests"],
  incidents: [(i) => i.type === "incident", "No incidents"],
  debt: [(i) => i.type === "debt", "No tech debt recorded"],
  security: [(i) => i.type === "security", "No security issues"],
};
const LAYOUTS = ["list", "board", "table", "calendar"];
const TITLES: Record<string, string> = {
  projects: "Projects", overview: "Home", inbox: "Inbox", issues: "My issues", drafts: "Drafts", trash: "Trash", settings: "Workspace settings", members: "Workspace settings",
  preferences: "Preferences", review: "Reviews",
};
const ISSUE_TABS = ["assigned", "created", "subscribed", "activity"];
const SHORTCUTS = [["C", "New issue"], ["Ctrl K", "Command menu"], ["A / I", "Assign / assign to me"], ["S", "Change status"], ["P", "Set priority"], ["L", "Labels"],
  ["[", "Small or large left bar"], ["G then H, I, B", "Home, my issues, inbox"], ["G then S", "Preferences"], ["G then K", "Workspace settings"], ["Alt Shift Q", "Log out"], ["Esc", "Close"]];

export default function Page() {
  const [user, setUser] = useState<any>(undefined);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    // only a real "no session" shows the login screen; a failed request keeps you logged in
    rpc("me").then(setUser).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (error) return <Empty kind="offline" text={error} action="Retry" onAction={load} />;
  if (user === undefined) return <Loading />;
  if (!user) return <Auth done={load} />;
  if (!user.onboarded) return <Onboarding name={user.name} done={load} />;
  return <App user={user} logout={() => rpc("logout").then(load)} />;
}

type ChatState = { key: number; issue?: ChatIssue; projectId?: number; first?: string; persona?: string };

function App({ user, logout }: { user: { id: number; name: string; email: string; local?: boolean }; logout: () => void }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [wsId, setWsId] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [view, setView] = useState("overview");
  const [issueTab, setIssueTab] = useState("assigned");
  const [projectId, setProjectId] = useState(0);
  const [tab, setTab] = useState("overview");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [inbox, setInbox] = useState<any[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [mineOpen, setMineOpen] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState("");
  const [savedView] = useState<any>(null);
  const [filter, setFilter] = useState<Filter>({ status: "", type: "", priority: "" });
  const [layout, setLayout] = useStored("layout", "list");
  const [openId, setOpenId] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [chat, setChat] = useState<ChatState | null>(null);
  const [composer, setComposer] = useState<{ mode: ComposerMode; defaults: { project_id?: number; status?: string; type?: string; parent_id?: number } } | null>(null);
  const [creating, setCreating] = useState<"project" | "workspace" | null>(null);
  const [settingsTab, setSettingsTab] = useState("general");
  const [mail, setMail] = useState(0);
  const [chats, setChats] = useStored<Chat[]>("workbench", []);
  const [thread, setThread] = useState(() => `wb-${Date.now()}`);
  const [agents, setAgents] = useState<{ id: number; name: string; icon: string; instructions: string; ai: string; model: string; context: string }[]>([]);
  const [rowMenu, setRowMenu] = useState<Menu | null>(null);
  const [panes, setPanes] = useState<PaneTab[]>([]);
  const [pane, setPane] = useState("");
  const [workProject, setWorkProject] = useState(0);
  const [doc, setDoc] = useState<{ id: number; title: string } | null>(null);
  // the address bar follows the screen; this holds the parts still to be applied from it
  const [wanted, setWanted] = useState<string[] | null>(() => location.pathname.split("/").filter(Boolean).map(decodeURIComponent));
  const [reviewProject, setReviewProject] = useState(0);
  const [reviewCounts, setReviewCounts] = useState<Record<number, number>>({});
  const [projectTab, setProjectTab] = useState("general");
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [palette, setPalette] = useState<{ step?: PickKind; targets: Issue[] } | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [help, setHelp] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  const [railWidth, setRailWidth] = useStored("railWidth", 76);
  const [sideWidth, setSideWidth] = useStored("sideWidth", 224);
  const [sidebar, setSidebar] = useStored("sidebar2", DEFAULT_SIDEBAR);
  const [draft, setDraft] = useStored<Draft>("draft", { title: "", description: "" });
  const [seen, setSeen] = useStored("inboxSeen", 0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const project = view === "project" ? projects.find((p) => p.id === projectId) : undefined;
  const workspace = workspaces.find((w) => w.id === wsId);
  const fail = useCallback((e: Error) => setError(e.message), []);
  const act = useCallback((action: string, args: object) =>
    rpc(action, args).then((r) => { refresh(); if (action.startsWith("delete_")) toast("Deleted", "success"); if ((action === "update_issue" || action === "move_issue") && (args as { status?: string }).status === "done") confetti(); return r; }, (e) => { fail(e); throw e; }), [refresh, fail]);
  const ctx: Ctx = { wsId, projects, members, me: user.id, version, act, fail };
  // messages show as toasts; the error is kept only while the app has not loaded yet
  useEffect(() => { if (error) { toast(error, "failed"); if (loaded) setError(""); } }, [error, loaded]);
  useEffect(() => { if (notice) { toast(notice, "success"); setNotice(""); } }, [notice]);
  const hasDraft = !!(draft.title || draft.description);
  // every message about one task sits in a single entry, newest first
  const threads = Object.values(inbox.reduce((all, m) => {
    const key = m.issue_id || `m${m.id}`;
    (all[key] ??= { ...m, messages: [] }).messages.push(m);
    return all;
  }, {} as Record<string, any>)).sort((a: any, b: any) => b.id - a.id) as any[];
  const unread = threads.filter((m) => m.id > seen).length;

  useEffect(() => {
    rpc<Workspace[]>("list_workspaces").then((w) => {
      setWorkspaces(w);
      setWsId((id) => (w.some((x) => x.id === id) ? id : w[0]?.id ?? 0));
    }).catch(fail);
  }, [version]);

  useEffect(() => {
    if (!wsId) return;
    let stale = false;
    const inProject = view === "project" && projectId;
    const filter =
      inProject ? { project_id: projectId, ...(tab === "viewed" && savedView ? { status: savedView.status, type: savedView.type, priority: savedView.priority } : {}) } :
      view === "issues" ? { [issueTab === "assigned" ? "mine" : issueTab]: true } :
      view === "trash" ? { trash: true } :
      view === "review" ? { status: "in_progress" } : {};
    const wantsActivity = (view === "issues" && issueTab === "activity") || (inProject && tab === "activity");
    Promise.all([
      rpc("list_projects", { workspace_id: wsId }),
      rpc("list_members", { workspace_id: wsId }),
      rpc<Issue[]>("list_issues", { workspace_id: wsId, ...filter }),
      wantsActivity ? rpc("list_activity", inProject ? { project_id: projectId } : { workspace_id: wsId }) : [],
      rpc<Issue[]>("list_issues", { workspace_id: wsId, status: "in_review" }),
      rpc<Issue[]>("list_issues", { workspace_id: wsId, mine: true }),
      rpc<any[]>("inbox", { workspace_id: wsId }),
    ]).then(([p, m, i, a, r, mine, mail]) => {
      if (stale) return;
      setProjects(p); setMembers(m); setIssues(i); setActivity(a); setReviewCount(r.length); setReviewCounts(r.reduce((n, x) => ({ ...n, [x.project_id]: (n[x.project_id] ?? 0) + 1 }), {} as Record<number, number>)); setInbox(mail); setLoaded(true);
      setMineOpen(mine.filter(open).length);
    }).catch(fail);
    return () => { stale = true; };
  }, [wsId, view, issueTab, tab, projectId, savedView, version]);

  // say what AI changed, as a toast and, if allowed and the window is hidden, on the desktop
  const seenActivity = useRef(0);
  const [fresh, setFresh] = useState<number[]>([]);
  const [changedCount, setChangedCount] = useState(0);
  useEffect(() => {
    if (!wsId) return;
    seenActivity.current = 0;
    const check = () => rpc<{ last: number; rows: { source: string; text: string; project_id: number; project_name: string }[] }>("pulse", { workspace_id: wsId, after: seenActivity.current }).then((r) => {
      const first = !seenActivity.current;
      seenActivity.current = r.last;
      if (first || !r.rows.length) return;
      setFresh((list) => [...new Set([...list, ...r.rows.map((x) => x.project_id)])]);
      refresh();
      // one pop-up however much changed
      const names = [...new Set(r.rows.map((x) => x.project_name))].join(", ");
      const line = r.rows.length === 1 ? `${names}: ${r.rows[0].source} ${r.rows[0].text}` : `${names}: ${r.rows.length} changes, latest "${r.rows[0].text}"`;
      toast(line, "info");
      if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("Maintain", { body: line, icon: "/icon.svg", tag: "maintain" });
    }).catch(() => {});
    check();
    const t = setInterval(check, 4000);
    return () => clearInterval(t);
  }, [wsId]);
  // the Files page gets a dot while there are unseen changes on disk
  useEffect(() => {
    setChangedCount(0);
    if (view !== "project" || !project?.folder) return;
    const check = () => document.visibilityState === "visible" && rpc<unknown[]>("changed_files", { project_id: projectId }).then((l) => setChangedCount(l.length)).catch(() => {});
    check();
    const t = setInterval(check, 15_000);
    return () => clearInterval(t);
  }, [projectId, view, project?.folder]);
  // picks up changes made by agents while the app is open
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const clear = () => { setType(""); setOpenId(0); setSelected([]); };
  // project settings live outside the project, with their own sidebar
  const openProjectSettings = (id: number) => { setProjectId(id); setView("psettings"); setProjectTab("general"); clear(); };
  const openProject = (id: number, t = "overview") => {
    if (t === "settings") return openProjectSettings(id);
    setIssues([]); setProjectId(id); setView("project"); setTab(t); clear();
  };
  const openTab = (t: string) => { if (t === "overview" || t === "activity") setFresh((list) => list.filter((x) => x !== projectId)); if (t === "settings") return openProjectSettings(projectId); setTab(t); clear(); };
  const go = (v: string) => {
    if (v === "chat" || v === "code") return setComposer({ mode: v, defaults: {} });
    setIssues([]); setView(v); setProjectId(0); setReviewProject(0); setMail(0); clear();
  };
  const toggleWide = () => setRailWidth(railWidth >= 64 ? 44 : 76);
  const newType = ({ errors: "bug", features: "feature", requests: "request", incidents: "incident", debt: "debt", security: "security" } as Record<string, string>)[tab] ?? "task";
  const newIssue = (defaults: { status?: string; parent_id?: number; project_id?: number } = {}) =>
    setComposer({ mode: "issue", defaults: { project_id: project?.id, type: project ? newType : "task", status: tab === "todo" ? "todo" : tab === "backlog" ? "backlog" : tab === "done" ? "done" : undefined, ...defaults } });
  const openChat = (next: Omit<ChatState, "key"> = {}) => setChat({ key: Date.now(), projectId: project?.id, ...next });
  const openPalette = async (step?: PickKind) => {
    let targets = issues.filter((i) => selected.includes(i.id));
    if (openId) targets = [await rpc<Issue>("get_issue", { id: openId }).catch(() => null)].filter(Boolean) as Issue[];
    if (step && !targets.length) return;
    setPalette({ step, targets });
  };

  function build(i: Issue, how: "local" | "copy") {
    if (how === "local") return openChat({ issue: { id: i.id, ref: i.ref, title: i.title }, projectId: i.project_id });
    act("update_issue", { id: i.id, status: "in_progress" }).catch(() => {});
    const prompt = `Use the project-manager MCP tools. Call get_issue with id ${i.id} (${i.ref}: ${i.title}), do the work it describes, add a comment summarizing what you changed, then set its status to in_review with update_issue.`;
    navigator.clipboard.writeText(prompt).then(() => setNotice("Prompt copied. Paste it into Claude or your agent.")).catch(fail);
  }

  async function contextMenu(e: React.MouseEvent) {
    const id = Number((e.target as HTMLElement).closest("[data-issue]")?.getAttribute("data-issue"));
    if (!id) return;
    e.preventDefault();
    const at = { x: e.clientX, y: e.clientY };
    const issue = issues.find((i) => i.id === id) ?? (await rpc<Issue>("get_issue", { id }).catch(() => null));
    if (issue) setMenu({ ...at, issue });
  }
  const trash = (ids: number[]) => {
    Promise.all(ids.map((id) => act("trash_issue", { id }))).then(() => { setSelected([]); setNotice(`${ids.length} moved to Trash`); }).catch(() => {});
  };

  const run = (fn: () => void) => () => { setPalette(null); fn(); };
  const commands: Command[] = [
    { group: "Create", label: "New issue...", icon: "compose", keys: "C", run: run(() => newIssue()) },
    { group: "Create", label: "New project...", icon: "box", run: run(() => setCreating("project")) },
    { group: "AI", label: "New chat...", icon: "chat", run: run(() => openChat()) },
    ...([["overview", "Go to home", "home", "G then H"], ["issues", "Go to my issues", "issues", "G then I"], ["inbox", "Go to inbox", "inbox", "G then B"],
      ["review", "Go to reviews", "review", ""], ["drafts", "Go to drafts", "draft", ""], ["trash", "Go to trash", "trash", ""], ["settings", "Workspace settings", "members", "G then K"]] as const)
      .map(([v, label, icon, keys]) => ({ group: "Navigation", label, icon, keys, run: run(() => go(v)) })),
    ...projects.map((p) => ({ group: "Projects", label: `Open ${p.name}`, icon: "box" as const, run: run(() => openProject(p.id)) })),
    { group: "Help", label: "Keyboard shortcuts", icon: "display", keys: "Ctrl /", run: run(() => setHelp(true)) },
    { group: "Help", label: "Customize sidebar", icon: "filter", run: run(() => setCustomizing(true)) },
    ...(user.local ? [] : [{ group: "Account", label: "Log out", icon: "close" as const, keys: "Alt ⇧ Q", run: logout }]),
  ];

  // re-subscribed on every render so the handler always sees current state
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "k") { e.preventDefault(); openPalette(); return; }
      if ((e.ctrlKey || e.metaKey) && k === "/") { e.preventDefault(); setHelp(true); return; }
      if (e.key === "Escape") {
        if (document.querySelector("[popover]:popover-open")) return;
        if (palette || composer || creating || help || customizing || planning) { setPalette(null); setComposer(null); setCreating(null); setHelp(false); setCustomizing(false); setPlanning(false); }
        else if (selected.length) setSelected([]);
        else setOpenId(0);
        return;
      }
      if (e.ctrlKey || e.metaKey || palette || composer || creating || planning || (e.target as HTMLElement).closest("input, textarea, select, [popover]")) return;
      if (e.altKey) { if (e.shiftKey && e.code === "KeyQ") logout(); return; }
      const afterG = Date.now() - Number(document.body.dataset.g ?? 0) < 1000;
      document.body.dataset.g = k === "g" ? String(Date.now()) : "0";
      const dest = afterG ? { s: "preferences", k: "settings", i: "issues", h: "overview", b: "inbox" }[k] : undefined;
      const step = ({ a: "assign", s: "status", p: "priority", l: "labels" } as Record<string, PickKind>)[k];
      if (e.key === "Delete" && selected.length) trash(selected);
      else if (dest) go(dest);
      else if (k === "c") { e.preventDefault(); newIssue(); }
      else if (k === "[") toggleWide();
      else if (step && (openId || selected.length)) { e.preventDefault(); openPalette(step); }
      else if (k === "i" && (openId || selected.length)) (openId ? [openId] : selected).forEach((id) => act("update_issue", { id, assignee_id: user.id }).catch(() => {}));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function create(data: Record<string, string>) {
    // the project takes the folder's name unless one was typed
    if (creating === "project" && !data.name) data.name = data.folder.replace(/["\\/]+$/g, "").split(/[\\/]/).pop() ?? "";
    try {
      if (creating === "workspace") { setWsId((await act("create_workspace", data)).id); go("overview"); }
      else openProject((await act("create_project", { ...data, workspace_id: wsId })).id);
      setCreating(null);
      setError("");
    } catch {}
  }

  const needsFolder = !!project && !project.folder;
  const list = project ? (tab === "viewed" ? LISTS.issues : LISTS[tab]) : undefined;
  const showsActivity = (view === "issues" && issueTab === "activity") || (!!project && tab === "activity");
  const ownPage = !!project && (tab === "debt" || tab === "cancelled" || tab === "security" || tab === "planning" || tab === "roadmap" || tab === "insights" || tab === "ask");
  const showsIssues = !needsFolder && !showsActivity && !ownPage && (!!list || view === "issues" || view === "trash");
  const parked = layout !== "board" && layout !== "calendar" && ["todo", "errors", "features"].includes(tab);
  const listed = issues.filter((i) => (!(project && tab === "issues") || ((!filter.status || i.status === filter.status) && (!filter.priority || i.priority === Number(filter.priority)) && (!filter.type || i.type === filter.type))) && (!parked || !["in_review", "canceled"].includes(i.status)) && (!project || i.project_id === project.id) && (!type || i.type === type) && (!list || (list[0](i) && (!list[2] || layout !== "list" || i.status === list[2]))));
  const emptyText = list ? list[1] : view === "trash" ? "Trash is empty" : { assigned: "No issues assigned to you", created: "No issues created by you", subscribed: "No issues you follow" }[issueTab] ?? "";
  const section: Section = view === "projects" || view === "inbox" || view === "work" || view === "review" ? view : "home";


  const inSettings = view === "settings" || view === "members" || view === "preferences";
  const openSettings = (t: string) => { go("settings"); setSettingsTab(t); };
  const configured = view === "psettings" ? projects.find((p) => p.id === projectId) : undefined;
  const youtube = project?.category === "youtube";
  const pageLabel = pagesFor(project?.category ?? "saas").flatMap((g) => g[1]).find((x) => x[0] === tab)?.[1] ?? savedView?.name;
  // each number is exactly what its page lists, so an empty page never shows one
  const mine = project && loaded ? issues.filter((i) => i.project_id === project.id && !i.deleted) : [];
  const n = (match: (i: Issue) => boolean) => mine.filter(match).length;
  const working = (i: Issue) => open(i) && i.status !== "in_review";
  const counts: Record<string, number> = {
    issues: mine.length, planning: n(open), roadmap: n((i) => !!i.due && open(i)),
    todo: n((i) => working(i) && LISTS.todo[0](i)), errors: n((i) => working(i) && LISTS.errors[0](i)), features: n((i) => working(i) && LISTS.features[0](i)),
    backlog: n((i) => i.status === "backlog"), reviews: n((i) => i.status === "in_review"), debt: n((i) => open(i) && i.type === "debt"), security: n((i) => open(i) && i.type === "security"),
    done: n((i) => i.status === "done"), cancelled: n((i) => i.status === "canceled"),
  };

  useEffect(() => {
    if (project) rpc("list_agents", { project_id: project.id }).then(setAgents).catch(fail);
    else setAgents([]);
  }, [project?.id, version]);

  // ---- URLs like /studio/projects/calc/errors
  const unique = <T extends { id: number; name: string }>(list: T[], item: T) => (list.filter((x) => slug(x.name) === slug(item.name)).length > 1 ? `${slug(item.name)}-${item.id}` : slug(item.name));
  const target = project ?? (view === "psettings" ? projects.find((p) => p.id === projectId) : undefined);
  const path = !workspace || view === "notfound" ? "" : "/" + [unique(workspaces, workspace),
    ...(target ? ["projects", unique(projects, target), ...(view === "psettings" ? ["settings", projectTab] : [tab])]
      : view === "overview" ? [] : view === "review" ? ["reviews"] : view === "work" ? ["workbench"] : inSettings ? ["settings", view === "preferences" ? "preferences" : view === "members" ? "members" : settingsTab] : [view])].join("/");

  useEffect(() => {
    const onPop = () => setWanted(location.pathname.split("/").filter(Boolean).map(decodeURIComponent));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (!wanted || !loaded || !workspace) return;
    const [w, first, second, third, fourth] = wanted;
    const found = workspaces.find((x) => unique(workspaces, x) === w);
    if (found && found.id !== wsId) return void (setLoaded(false), setWsId(found.id));
    if (first === "projects" && second) {
      const p = projects.find((x) => unique(projects, x) === second);
      if (p && third === "settings") { openProjectSettings(p.id); if (fourth) setProjectTab(fourth); }
      else if (p) openProject(p.id, third || "overview");
      else go("notfound");
    } else if (first === "settings") openSettings(second || "general");
    else go(({ reviews: "review", workbench: "work" } as Record<string, string>)[first] ?? (!first ? "overview" : TITLES[first] ? first : "notfound"));
    setWanted(null);
  }, [wanted, loaded, projects, workspaces]);
  useEffect(() => {
    if (wanted || !path || path === location.pathname) return;
    history[location.pathname === "/" ? "replaceState" : "pushState"](null, "", path);
  }, [path, wanted]);

  // ---- what the side chat is told about the screen you are on
  const platform = project ? platformOf(tab, project) : undefined;
  const screen = platform ? `The user is looking at the ${platform} marketing dashboard. Posts you write belong there: save each with save_marketing (kind content, channel ${platform}, status planned, full text in notes).`
    : tab.startsWith("launch") && project ? "The user is on the Launch page. Launch steps are saved with save_marketing kind launch."
    : doc && tab === "documents" && project ? `The user is editing document id ${doc.id} "${doc.title}". Read it with list_documents and change it with save_document.`
    : project ? `The user is on the ${tab} page of this project.` : undefined;
  const agentId = tab.startsWith("agent-") ? tab.slice(6) : "";
  const customAgent = agents.find((x) => agentId === `custom-${x.id}`);
  const agentDef = customAgent ? { name: customAgent.name, icon: customAgent.icon, role: customAgent.instructions, ai: customAgent.ai, model: customAgent.model, context: customAgent.context } : undefined;
  // right-click on a marketing channel
  const channelMenu = (name: string) => (e: React.MouseEvent) => {
    const add = (status: string) => act("save_marketing", { project_id: projectId, kind: "content", channel: name, status, title: "Untitled post" }).then(() => openTab(`marketing-${slug(name)}`)).catch(() => {});
    const own = project!.channels.split(",").includes(name);
    setRowMenu({ x: e.clientX, y: e.clientY, title: name, items: [
      { label: "Open", run: () => openTab(`marketing-${slug(name)}`) },
      { label: "New draft", run: () => add("idea") },
      { label: "Add to planning", run: () => add("planned") },
      { label: "Write with AI", run: () => openChat({ first: `Write a ${name} post about this project. Save it with save_marketing: kind content, channel ${name}, status planned, full post in notes.`, persona: "marketer" }) },
      { label: "Post ideas with AI", run: () => openChat({ first: `Give me five ${name} post ideas for this project and save each with save_marketing: kind content, channel ${name}, status idea.`, persona: "marketer" }) },
      { label: "Open planner", run: () => openTab("marketing-planner") },
      { label: "Copy link to this page", run: () => navigator.clipboard.writeText(`${location.origin}${path.replace(/\/[^/]+$/, "")}/marketing-${slug(name)}`).then(() => setNotice("Link copied")).catch(fail) },
      ...(own ? [{ label: "Delete channel...", danger: true, run: async () => { if (await sure(`Really delete the channel "${name}"? Its posts are kept.`)) act("update_project", { id: projectId, channels: project!.channels.split(",").filter((c) => c !== name).join(",") }).then(() => openTab("marketing")).catch(() => {}); } }] : []),
    ] });
  };
  const subs: Record<string, Sub[]> = project ? {
    agents: [...PERSONAS.map((p) => ({ id: `agent-${p.id}`, label: p.name, mark: <AgentAvatar seed={p.name} size={16} animated={false} /> })), ...agents.map((x) => ({ id: `agent-custom-${x.id}`, label: x.name, mark: <AgentAvatar seed={x.name} size={16} animated={false} /> }))],
    marketing: [{ id: "marketing-planner", label: "Planner", mark: <Icon name="calendar" /> }, ...channelsOf(project).map((p) => ({ id: `marketing-${slug(p)}`, label: p, mark: <PlatformMark name={p} size={14} />, onMenu: channelMenu(p) }))],
  } : {};
  const openWorkbench = () => { setChat(null); go("work"); };
  const openPane = (tab: PaneTab) => { setPanes((list) => (list.some((x) => x.key === tab.key) ? list : [...list, tab])); setPane(tab.key); };
  const shownPane = panes.find((x) => x.key === pane) ?? panes[0];
  const paneScreen = !shownPane ? undefined
    : shownPane.kind === "doc" ? `A document is open beside this chat: id ${shownPane.id} "${shownPane.title}". Read it with list_documents and change it with save_document.`
    : "The project's files are open beside this chat.";
  const chatMenu = (id: string) => {
    const c = chats.find((x) => x.id === id);
    if (!c) return null;
    return (
      <Picker title="Chat options" className="iconbtn" trigger={<Icon name="dots" />}
        options={[["pin", c.pinned ? "Unpin" : "Pin"], ["rename", "Rename..."], ["copy", "Copy conversation"], ["delete", "Delete chat"]]}
        onPick={async (v) => {
          if (v === "pin") setChats(chats.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x)));
          if (v === "rename") { const title = prompt("Chat name", c.title)?.trim(); if (title) setChats(chats.map((x) => (x.id === id ? { ...x, title } : x))); }
          if (v === "copy") navigator.clipboard.writeText((JSON.parse(localStorage.getItem(`chat:${wsId}:${id}`) ?? "[]") as { role: string; content: string }[]).map((t) => `${t.role}: ${t.content}`).join("\n\n")).then(() => setNotice("Copied")).catch(fail);
          if (v === "delete" && await sure(`Delete "${c.title}"?`)) removeChat(id);
        }} />
    );
  };
  const removeChat = (id: string) => { setChats(chats.filter((c) => c.id !== id)); localStorage.removeItem(`chat:${wsId}:${id}`); if (id === thread) setThread(`wb-${Date.now()}`); };

  if (!loaded && !error) return <Loading />;
  return (
    <div className={`app flex h-dvh overflow-hidden ${drawer ? "drawer-open" : ""}`} onContextMenu={contextMenu}
      onClick={(e) => {
        // picking a page closes the drawer; opening a sub-list does not
        const hit = (e.target as HTMLElement).closest("nav[aria-label=Sidebar] button");
        if (hit && !hit.hasAttribute("aria-expanded")) setDrawer(false);
      }}>
      <button className="menu-button" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>☰</button>
      {drawer && <div aria-hidden className="drawer-shade" onClick={() => setDrawer(false)} />}
      <Rail user={user} section={section} width={railWidth} unread={unread} reviews={reviewCount} workspaces={workspaces} wsId={wsId}
        go={(s) => go(s === "home" ? "overview" : s)}
        toggleWide={toggleWide} preferences={() => openSettings("preferences")} settings={() => openSettings("general")} shortcuts={() => setHelp(true)}
        pickWorkspace={(id) => { setWsId(id); go("overview"); }} newWorkspace={() => setCreating("workspace")} logout={logout} />
      <Resizer label="Resize left bar" width={railWidth} set={setRailWidth} min={44} max={140} />
      {(
        <>
          {configured ? (
            <ProjectSettingsSidebar width={sideWidth} project={configured} tab={projectTab} open={setProjectTab} back={() => openProject(configured.id)} />
          ) : section === "projects" ? (
            <ProjectsSidebar width={sideWidth} projects={projects} open={openProject} all={() => go("projects")} newProject={() => setCreating("project")} />
          ) : section === "inbox" ? (
            <InboxSidebar width={sideWidth} items={[...threads, WELCOME]} seen={seen} picked={mail || threads[0]?.id || -1} pick={(id) => { setMail(id); setOpenId(0); }} />
          ) : section === "work" ? (
            <WorkbenchSidebar width={sideWidth} fresh={() => setThread(`wb-${Date.now()}`)}>
              <ChatList wsId={wsId} chats={chats} setChats={setChats} picked={thread} pick={(id) => { setThread(id); setOpenId(0); }} notify={setNotice} />
            </WorkbenchSidebar>
          ) : section === "review" ? (
            <ReviewSidebar width={sideWidth} projects={projects} counts={reviewCounts} picked={reviewProject} pick={(id) => { setReviewProject(id); setOpenId(0); }} />
          ) : inSettings ? (
            <SettingsSidebar width={sideWidth} tab={view === "preferences" ? "preferences" : view === "members" ? "members" : settingsTab} open={openSettings} back={() => go("overview")} />
          ) : project ? (
            <ProjectSidebar width={sideWidth} project={project} tab={tab} counts={counts} subs={subs}
              dots={new Set([...(changedCount && tab !== "files" ? ["files"] : []), ...(fresh.includes(project.id) && tab !== "overview" ? ["overview"] : [])])} open={openTab} back={() => go("overview")} newIssue={() => newIssue()} />
          ) : (
            <Sidebar width={sideWidth} title={<span className="flex items-center gap-1.5">{workspace?.icon && <Mark icon={workspace.icon} />}{workspace?.name ?? "Home"}</span>} config={sidebar} badges={{ inbox: unread, issues: mineOpen, drafts: hasDraft ? 1 : 0 }} view={view} projects={projects}
              go={go} openProject={openProject} newIssue={() => newIssue()} newProject={() => setCreating("project")} customize={() => setCustomizing(true)} />
          )}
          <Resizer label="Resize sidebar" width={sideWidth} set={setSideWidth} min={170} max={400} />
        </>
      )}

      <main className="app-main relative my-2 mr-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-panel">
        {openId > 0 ? (
          <IssuePage ctx={ctx} id={openId} back={() => setOpenId(0)} open={setOpenId} build={build}
            addSub={(i) => newIssue({ parent_id: i.id, project_id: i.project_id })}
            ask={(i) => openChat({ issue: { id: i.id, ref: i.ref, title: i.title }, projectId: i.project_id })} />
        ) : (
          <>
            <header className={`flex items-center gap-2 border-b border-line px-4 py-2 ${view === "work" ? "hidden" : ""}`}>
              {project && <><button className="cursor-pointer truncate text-mut hover:text-fg" onClick={() => openTab("overview")}>{project.name}</button><span className="text-ash">›</span></>}
              <h1 className="truncate font-semibold">{configured ? PROJECT_SETTINGS.find((t) => t[0] === projectTab)?.[1] : project ? platform ?? (tab === "marketing-planner" ? "Planner" : agentId ? "Agent" : tab === "launch-list" ? "Launch list" : tab === "launch-platforms" ? "Launch on platforms" : pageLabel) : inSettings ? SETTINGS.find((t) => t[0] === (view === "preferences" ? "preferences" : view === "members" ? "members" : settingsTab))?.[1] : TITLES[view]}</h1>
              {project && !needsFolder && (
                <>
                  {!project.connected && <ConnectButton ctx={ctx} project={project} notify={setNotice} />}
                  {!youtube && <button className="chipbtn" onClick={() => setPlanning(true)}><Icon name="bolt" />Plan with AI</button>}
                </>
              )}
              <button className="searchbar" onClick={() => openPalette()}><Icon name="search" /><span className="truncate">Search or run a command</span><kbd className="pill ml-auto">Ctrl K</kbd></button>
              <button className="flex cursor-pointer items-center gap-1 whitespace-nowrap text-mut hover:text-fg" onClick={() => (project ? newIssue() : view === "overview" ? setCreating("project") : newIssue())}>
                <Icon name="plus" /> {view === "overview" ? "New project" : "New issue"}
              </button>
              <button className="chipbtn" aria-pressed={!!chat} onClick={() => (chat ? setChat(null) : openChat())}><Icon name="play" />Agent</button>
            </header>
            {(view === "issues" || showsIssues) && (
              <div className="flex flex-wrap items-center gap-1.5 px-3 py-2">
                {view === "issues" && ISSUE_TABS.map((t) => <button key={t} className={`chip ${issueTab === t ? "chip-on" : ""}`} onClick={() => { setIssueTab(t); setSelected([]); }}>{t}</button>)}
                {project && tab === "issues" && <SavedViews ctx={ctx} project={project} filter={filter} set={(f) => { setFilter(f); setType(""); }} />}
                {showsIssues && (
                  <span className="ml-auto flex items-center gap-1.5">
                    <label className="flex items-center gap-1 text-mut"><Icon name="filter" />
                      <select className="sel" aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)}>
                        <option value="">All types</option>
                        {PICK_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </label>
                    <span role="group" aria-label="Layout" className="flex rounded-full border border-line p-0.5">
                      {LAYOUTS.map((l) => <button key={l} aria-pressed={layout === l} onClick={() => setLayout(l)} className="cursor-pointer rounded-full px-2 text-xs capitalize text-mut hover:text-fg aria-pressed:bg-hover aria-pressed:text-fg">{l}</button>)}
                    </span>
                  </span>
                )}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-auto">
              {needsFolder && project && (
                <form className="mx-auto max-w-lg space-y-3 p-8" onSubmit={(e) => {
                  e.preventDefault();
                  act("update_project", { id: project.id, ...Object.fromEntries(new FormData(e.currentTarget)) }).catch(() => {});
                }}>
                  <h2 className="text-lg font-semibold">Choose a folder for {project.name}</h2>
                  <p className="text-mut">This project needs its folder before you can work in it. Agents edit files there.</p>
                  <FolderField />
                  <button className="btn">Save folder</button>
                </form>
              )}
              {showsIssues && (
                layout === "board" ? <Board ctx={ctx} issues={listed} open={setOpenId} />
                : layout === "calendar" ? <Calendar ctx={ctx} issues={listed} open={setOpenId} />
                : !listed.length ? <Empty kind={type ? "results" : tab === "done" || view === "trash" ? "done" : "issues"} text={type ? "No results found" : emptyText} action={view === "trash" || tab === "done" ? undefined : "Create new issue"} onAction={() => newIssue()} />
                : layout === "table" ? <Table ctx={ctx} issues={listed} open={setOpenId} />
                : <List ctx={ctx} issues={listed} open={setOpenId} selected={selected} select={setSelected} create={(status) => newIssue({ status })} />)}
              {showsActivity && (activity.length ? activity.map((a) => (
                <div key={a.id} className="border-b border-line px-4 py-2">
                  {a.name}{a.source !== "ui" && <span className="pill ml-1">{a.source}</span>} {a.text}
                  <span className="text-mut"> · {a.project_name} · {a.created} UTC</span>
                </div>
              )) : <Empty kind="done" text="No activity yet" hint="Changes by you and your AI show here." />)}

              {view === "notfound" && <Empty kind="notfound" text="This page does not exist" action="Go home" onAction={() => go("overview")} />}
              {view === "projects" && workspace && <Dashboard cardsOnly ctx={ctx} name={workspace.name} open={openProject} create={() => setCreating("project")} canDelete={workspace.role === "owner"} />}
              {view === "overview" && workspace && <Dashboard ctx={ctx} name={workspace.name} icon={workspace.icon} issues={issues} openIssue={setOpenId} open={openProject} create={() => setCreating("project")} canDelete={workspace.role === "owner"} />}
              {view === "inbox" && <Message item={[...threads, WELCOME].find((m) => m.id === mail) ?? threads[0] ?? WELCOME} read={() => { if (inbox[0] && inbox[0].id > seen) setSeen(inbox[0].id); }} open={setOpenId} />}
              {view === "work" && (
                <div className="flex h-full">
                  <AgentPanel key={thread} full thread={thread} projectId={chats.find((c) => c.id === thread)?.projectId ?? 0} ctx={ctx} close={() => go("overview")}
                    screen={paneScreen} menu={chatMenu(thread)} onProject={setWorkProject}
                    titled={(title, pid) => setChats([{ id: thread, title, projectId: pid }, ...chats.filter((c) => c.id !== thread)].slice(0, 50))} />
                  <SidePane ctx={ctx} project={projects.find((p) => p.id === workProject) ?? projects[0]} tabs={panes} active={shownPane} open={openPane} pick={setPane}
                    close={(key) => setPanes(key ? panes.filter((x) => x.key !== key) : [])} />
                </div>
              )}
              {view === "review" && (
                <>
                  {!reviewProject && <ReviewIntro ctx={ctx} review={() => openChat({ persona: "reviewer", projectId: projects[0]?.id, first: "Review everything that is in review: compare each with its issue and tell me what is wrong or ready." })} />}
                  <Reviews ctx={ctx} projectId={reviewProject || undefined} open={setOpenId} github={(id) => openProject(id, "pulls")} />
                  {!reviewProject && <Workbench ctx={ctx} issues={issues.filter((i) => i.status === "in_progress")} open={setOpenId} />}
                </>
              )}
              {view === "drafts" && (hasDraft ? (
                <div className="card m-4 max-w-xl p-4">
                  <p className="font-medium text-fg">{draft.title || "Untitled"}</p>
                  <p className="mb-3 whitespace-pre-wrap text-mut">{draft.description}</p>
                  <div className="flex gap-2">
                    <button className="btn py-1" onClick={() => newIssue()}>Continue</button>
                    <button className="btn2 py-1" onClick={async () => { if (await sure("Delete this draft?")) setDraft({ title: "", description: "" }); }}>Delete</button>
                  </div>
                </div>
              ) : <Empty kind="documents" text="No drafts" hint="An issue you start and close is kept here." />)}
              {(view === "members" || (view === "settings" && settingsTab !== "preferences")) && workspace && <WorkspaceSettings projects={projects} openAgent={(pid, id) => openProject(pid, `agent-custom-${id}`)} tab={view === "members" ? "members" : settingsTab} workspace={workspace} members={members} changed={refresh} onError={setError} />}
              {(view === "preferences" || (view === "settings" && settingsTab === "preferences")) && (
                <div className="max-w-md space-y-3 p-4">
                  <p>{user.name} <span className="text-mut">{user.email}</span></p>
                  <p className="text-mut">Drag the edge of the left bar or the sidebar to resize it.</p>
                  <button className="btn2" onClick={() => { setRailWidth(76); setSideWidth(224); setSidebar(DEFAULT_SIDEBAR); }}>Reset layout</button>
                  <p className="pt-2 text-mut">Desktop notifications tell you when an AI changes something while this window is hidden.</p>
                  <button className="btn2" onClick={() => {
                    if (!("Notification" in window)) return toast("This browser has no notifications", "failed");
                    Notification.requestPermission().then((p) => {
                      if (p !== "granted") return toast("Notifications are blocked in the browser settings", "failed");
                      toast("Notifications are on", "success");
                      new Notification("Maintain", { body: "Notifications are on.", icon: "/icon.svg" });
                    });
                  }}>Turn on notifications</button>
                </div>
              )}

              {project && !needsFolder && (
                <>
                  {youtube && ["overview", "ideas", "pipeline", "shorts", "schedule", "analytics"].includes(tab) && (
                    <>
                      {tab === "overview" && !project.connected && <div className="p-6 pb-3"><ConnectButton big ctx={ctx} project={project} notify={setNotice} /></div>}
                      <YouTube ctx={ctx} project={project} tab={tab} goto={openTab} />
                    </>
                  )}
                  {!youtube && tab === "overview" && <StackPage key={`sum-${project.id}`} summary ctx={ctx} project={project} ask={(first) => openChat({ first })} goto={() => openTab("stack")} />}
                  {!youtube && tab === "overview" && <div className="mx-auto flex max-w-5xl justify-end px-6 pt-3"><button className="chipbtn" onClick={() => openTab("activity")}>Activity</button></div>}
                  {!youtube && tab === "overview" && <ProjectOverview ctx={ctx} project={project} seeActivity={() => openTab("activity")} goto={openTab} top={!project.connected && <ConnectButton big ctx={ctx} project={project} notify={setNotice} />} />}
                  {tab === "chat" && <AgentRoom key={`${project.id}-chat`} ctx={ctx} projectId={project.id} id="chat" agents={subs.agents} openAgent={openTab} notify={setNotice} close={() => openTab("overview")} />}
                  {tab === "assets" && <Assets key={project.id} ctx={ctx} project={project} ask={(first) => openChat({ first })} />}
                  {tab === "roadmap" && <Roadmap key={project.id} ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id)} open={setOpenId} />}
                  {tab === "ask" && <AskProject key={project.id} ctx={ctx} project={project} open={setOpenId} goto={openTab} />}
                  {tab === "insights" && <Insights ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id)} />}
                  {tab === "stack" && <StackPage key={project.id} ctx={ctx} project={project} ask={(first) => openChat({ first })} />}
                  {tab === "automations" && <AutomationsPage key={project.id} ctx={ctx} project={project} />}
                  {tab === "cancelled" && <Cancelled ctx={ctx} issues={issues.filter((i) => i.project_id === project.id && i.status === "canceled")} open={setOpenId} />}
                  {(tab === "debt" || tab === "security") && <RiskBoard key={tab} kind={tab} ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id && i.type === tab)} open={setOpenId} add={() => newIssue()} ask={(first) => openChat({ first })} checklist={() => openTab("launch-list")} />}
                  {tab === "planning" && <Planning key={project.id} ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id)} open={setOpenId} ask={(first) => openChat({ first, persona: "planner" })} />}
                  {tab === "changelog" && <Changelog key={project.id} ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id)} open={setOpenId} ask={(first) => openChat({ first })} />}
                  {tab === "marketing" && <Marketing key={project.id} ctx={ctx} project={project} ask={(first) => openChat({ first, persona: "marketer" })} show={(p) => openTab(`marketing-${slug(p)}`)} />}
                  {platform && <PlatformPage key={platform} ctx={ctx} project={project} name={platform} ask={(first) => openChat({ first })} />}
                  {tab === "agents" && <AgentsGrid ctx={ctx} projectId={project.id} custom={agents} chat={(id) => openTab(`agent-${id}`)} build={(data) => act("save_agent", { project_id: project.id, ...data })} remove={(id) => act("delete_agent", { id }).catch(() => {})} />}
                  {tab === "marketing-planner" && <Planner ctx={ctx} project={project} ask={(first) => openChat({ first, persona: "marketer" })} show={(c) => openTab(c ? `marketing-${slug(c)}` : "marketing")} />}
                  {agentId && (PERSONAS.some((p) => p.id === agentId) || agentDef) && <AgentRoom key={`${project.id}-${agentId}`} ctx={ctx} projectId={project.id} id={agentId} agent={agentDef} mascot={<AgentAvatar seed={agentDef?.name ?? PERSONAS.find((p) => p.id === agentId)!.name} size={72} />} notify={setNotice} close={() => openTab("agents")} />}
                  {(tab === "launch" || tab === "launch-list") && <LaunchChecklist key={project.id} ctx={ctx} project={project} ask={(first) => openChat({ first })} />}
                  
                  {tab === "releases" && <Releases ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id)} open={setOpenId} ask={(first) => openChat({ first, persona: "planner" })} />}
                  {tab === "sprints" && <Sprints ctx={ctx} project={project} issues={issues.filter((i) => i.project_id === project.id)} open={setOpenId} ask={(first) => openChat({ first, persona: "planner" })} />}
                  
                  {tab === "reviews" && <Reviews ctx={ctx} projectId={project.id} open={setOpenId} github={() => openTab("pulls")} />}
                  {tab === "documents" && <Documents key={project.id} ctx={ctx} projectId={project.id} onOpen={setDoc} beside={(id) => { setWorkProject(project.id); openPane({ key: `doc-${id}`, kind: "doc", id, projectId: project.id, title: doc?.title ?? "Document" }); setThread(`wb-${Date.now()}`); go("work"); }} />}
                  {(tab === "files" || tab === "media") && (
                    <div className="flex h-full flex-col">
                      <div role="group" aria-label="Show" className="flex gap-1 border-b border-line px-3 py-1.5">
                        {["files", "media"].map((t) => <button key={t} className={`chip capitalize ${tab === t ? "chip-on" : ""}`} aria-pressed={tab === t} onClick={() => openTab(t)}>{t}</button>)}
                      </div>
                      <div className="min-h-0 flex-1 overflow-auto">{tab === "files" ? <Files key={`${project.id}-${project.folder}`} ctx={ctx} project={project} /> : <Media ctx={ctx} project={project} open={setOpenId} />}</div>
                    </div>
                  )}
                  {tab === "github" && <GitHubPage key={project.id} ctx={ctx} project={project} goto={openTab} />}
                  {tab === "pulls" && <PullRequests key={project.id} ctx={ctx} project={project} />}
                  
                </>
              )}
              {configured && <ProjectSettings key={`${configured.id}-${projectTab}`} ctx={ctx} project={configured} tab={projectTab} notify={setNotice} removed={() => go("overview")} />}
            </div>
          </>
        )}

        {selected.length > 0 && !openId && (
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-smoke bg-raised px-3 py-1.5 whitespace-nowrap">
            <span>{selected.length} selected</span>
            <button className="chipbtn" onClick={() => openPalette()}>⌘ Actions</button>
            {view !== "trash" && <button className="chipbtn text-coral" onClick={() => trash(selected)}><Icon name="trash" />Delete</button>}
            <button className="iconbtn size-5" aria-label="Clear selection" onClick={() => setSelected([])}><Icon name="close" /></button>
          </div>
        )}
      </main>

      {chat && view !== "work" && !(project && tab === "chat") && <SideChat key={chat.key} ctx={ctx} projectId={chat.projectId} issue={chat.issue} first={chat.first} persona={chat.persona} screen={screen} expand={openWorkbench} close={() => setChat(null)} />}

      <Toasts />
      {rowMenu && <ContextMenu menu={rowMenu} close={() => setRowMenu(null)} />}
      {menu && <IssueMenu key={`${menu.issue.id}-${menu.x}-${menu.y}`} ctx={ctx} at={menu} close={() => setMenu(null)} open={setOpenId} build={(i) => build(i, "local")} notify={setNotice} />}
      {composer && (
        <Composer ctx={ctx} mode={composer.mode} defaults={composer.defaults} draft={draft} setDraft={setDraft} close={() => setComposer(null)}
          newProject={() => { setComposer(null); setCreating("project"); }}
          ask={(first, pid) => { setComposer(null); openChat({ first, projectId: pid }); }}
          created={(id, wantsBuild) => {
            setComposer(null);
            setDraft({ title: "", description: "" });
            if (wantsBuild) { setOpenId(id); rpc<Issue>("get_issue", { id }).then((i) => build(i, "local")).catch(fail); }
          }} />
      )}
      {planning && project && <PlanDialog ctx={ctx} project={project} close={() => setPlanning(false)} started={() => { go("review"); setNotice("Planning started. New items will appear in the Backlog."); }} />}
      {palette && <Palette ctx={ctx} targets={palette.targets} start={palette.step} commands={commands} open={setOpenId} openProject={openProject} close={() => setPalette(null)} />}
      {customizing && <CustomizeSidebar config={sidebar} save={setSidebar} close={() => setCustomizing(false)} />}

      {help && (
        <div className="overlay" onClick={() => setHelp(false)}>
          <div role="dialog" aria-label="Keyboard shortcuts" className="w-full max-w-sm rounded-xl border border-line bg-panel p-6">
            <h2 className="mb-2 font-semibold">Keyboard shortcuts</h2>
            {SHORTCUTS.map(([k, label]) => <div key={k} className="flex justify-between py-0.5"><span>{label}</span><span className="text-mut">{k}</span></div>)}
          </div>
        </div>
      )}

      {creating && (
        <div className="overlay !pt-10" onClick={(e) => e.target === e.currentTarget && setCreating(null)}>
          {creating === "project" ? <NewProject ctx={ctx} create={create} cancel={() => setCreating(null)} /> : (
            <form role="dialog" aria-label="New workspace" className="w-full max-w-lg space-y-2 rounded-xl border border-line bg-panel p-6"
              onSubmit={(e) => { e.preventDefault(); create(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); }}>
              <h2 className="font-semibold">New workspace</h2>
              <input className="input" name="name" placeholder="Name" aria-label="Name" required autoFocus />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn2" onClick={() => setCreating(null)}>Cancel</button>
                <button className="btn">Create</button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

const WELCOME = {
  id: -1, issue_id: 0, ref: "", title: "Welcome to Maintain", project_name: "", created: "",
  body: "Hi, and welcome. Maintain keeps your projects, tasks, documents and marketing on your own computer.\n\nTry this first:\n1. Create a project from a folder.\n2. Open Workbench and say hi. It can see all your projects.\n3. Inside a project, open Agents to chat with a specialist, or Marketing to plan your posts.\n\nMessages from your AI will arrive here.",
};

function Message({ item, read, open }: { item: any; read: () => void; open: (id: number) => void }) {
  useEffect(read, [item?.id]);
  if (!item) return <Empty kind="messages" text="No messages yet" />;
  return (
    <article className="mx-auto max-w-2xl space-y-4 p-10">
      <Maintain size={120} />
      <h2 className="text-2xl font-semibold">{item.title}</h2>
      <p className="text-mut">{item.issue_id ? `${item.project_name} · ${item.ref} · ${item.created} UTC` : "From Maintain"}</p>
      {(item.messages ?? [item]).map((m: any) => (
        <div key={m.id} className="border-l-2 border-line pl-3">
          {m.created && <p className="text-[11px] text-ash">{m.source} · {m.created} UTC</p>}
          <p className="text-sm whitespace-pre-wrap wrap-anywhere">{m.body}</p>
        </div>
      ))}
      {item.issue_id ? <button className="btn" onClick={() => open(item.issue_id)}>Open {item.ref}</button> : null}
    </article>
  );
}
