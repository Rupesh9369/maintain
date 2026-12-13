async function send(url: string, body?: object) {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || "Request failed");
  return data;
}

export const rpc = <T = any>(action: string, args: object = {}): Promise<T> => send("/api/rpc", { action, args });
export const chat = { models: () => send("/api/chat"), send: (body: object) => send("/api/chat", body) };

export type Issue = {
  id: number; ref: string; project_id: number; project_name: string; type: string; title: string; description: string; status: string;
  priority: number; assignee_id: number | null; assignee: string | null; creator: string | null; labels: string; sprint: string; release: string; due: string;
  parent_id: number | null; deleted: string | null; created: string; updated: string; estimate: number; repeat: string; blocked_by: string; done_at: string;
};
export type Project = {
  id: number; workspace_id: number; name: string; key: string; description: string; folder: string; category: string; icon: string; member_ids: string; depends: string; marketing_plan: string; auto_triage: number; channels: string; connected: number; channel_url: string; niche: string; audience: string; cadence: string; summary: string; status: string; priority: number;
  lead_id: number | null; lead: string | null; start: string; target: string; labels: string; health: string | null; open: number; done: number; total: number; bugs: number; overdue: number;
};
export type Workspace = { id: number; name: string; icon: string; role: string };
export type Member = { id: number; name: string; email: string; role: string };

/** Data every screen needs, plus the two ways to change it. */
export type Ctx = {
  wsId: number; projects: Project[]; members: Member[]; me: number; version: number;
  act: (action: string, args: object) => Promise<any>;
  fail: (e: Error) => void;
};

export const STATUS: Record<string, string> = {
  backlog: "Backlog", todo: "Todo", in_progress: "In Progress", in_review: "In Review", done: "Done", canceled: "Canceled", duplicate: "Duplicate",
};
export const PROJECT_STATUS: Record<string, string> = { backlog: "Backlog", planned: "Planned", in_progress: "In Progress", completed: "Completed", canceled: "Canceled" };
export const HEALTH: Record<string, string> = { on_track: "On track", at_risk: "At risk", off_track: "Off track" };
export const PERSONAS = [
  { id: "assistant", icon: "✨", name: "Assistant", about: "Anything about your work", role: "A general project assistant." },
  { id: "researcher", icon: "🔎", name: "Researcher", about: "Digs through the project and explains", role: "A researcher. Read the project files and data carefully, compare options, and give findings with their sources. You have no web access; say so when something needs checking online." },
  { id: "planner", icon: "🗺️", name: "Planner", about: "Plans releases, sprints and tasks", role: "A planner. Break goals into tasks with priorities, releases and sprints, and create them when asked." },
  { id: "developer", icon: "🛠️", name: "Developer", about: "Writes and fixes code", role: "A software developer. Fix bugs and write code in the project folder, and keep the related issues up to date." },
  { id: "marketer", icon: "📣", name: "Marketer", about: "Writes posts for every platform", role: "A marketer. Write posts in each platform's own style and save every one with save_marketing (kind content, channel set to the platform, status planned, the post text in notes)." },
  { id: "reviewer", icon: "✅", name: "Reviewer", about: "Checks finished work", role: "A careful reviewer. Check work that is in review against its issue, comment with problems, and only mark done when the user asks." },
  { id: "writer", icon: "✍️", name: "Writer", about: "Docs, notes and copy", role: "A technical writer. Write clear documents and release notes and save them in the project." },
];

/** short mark, colour, where to publish, how to write for it */
export const PLATFORM: Record<string, [string, string, string, string]> = {
  Reddit: ["r/", "#ff4500", "https://www.reddit.com/submit", "Honest, first person, no sales talk. Title first; follow the subreddit's self-promotion rules."],
  X: ["𝕏", "#e7e9ea", "https://x.com/intent/post", "Under 280 characters per post. A strong first line; use a thread for more."],
  LinkedIn: ["in", "#0a66c2", "https://www.linkedin.com/feed/?shareActive=true", "A hook, short paragraphs, a lesson learned, one question at the end."],
  Medium: ["M", "#e7e9ea", "https://medium.com/new-story", "A story-style article with a clear title and subheadings."],
  Substack: ["S", "#ff6719", "https://substack.com/home", "A newsletter issue: subject line, personal tone, one main idea."],
  "Hacker News": ["Y", "#ff6600", "https://news.ycombinator.com/submit", "Plain 'Show HN:' title, technical and modest, no marketing words."],
  "Indie Hackers": ["IH", "#4799eb", "https://www.indiehackers.com/", "Build-in-public: what you built, numbers, what you learned."],
  "Dev.to": ["DEV", "#e7e9ea", "https://dev.to/new", "A practical tutorial with code blocks and tags."],
  Hashnode: ["H", "#2962ff", "https://hashnode.com/", "A technical article with headings and code."],
  YouTube: ["▶", "#ff0033", "https://studio.youtube.com/", "Video title, description, tags and a short script outline."],
  Instagram: ["◎", "#e1306c", "https://www.instagram.com/", "A short caption, a visual idea and relevant hashtags."],
  TikTok: ["♪", "#25f4ee", "https://www.tiktok.com/upload", "A 30 second script with a hook in the first two seconds."],
  Facebook: ["f", "#1877f2", "https://www.facebook.com/", "Friendly, short, with one clear link or question."],
  Quora: ["Q", "#b92b27", "https://www.quora.com/", "Answer a real question helpfully and mention the product only if it fits."],
  Email: ["@", "#e4f222", "mailto:", "Subject line, short body, one call to action."],
  Blog: ["B", "#27a644", "", "A search friendly article with a clear structure."],
};
export const PLATFORMS = Object.keys(PLATFORM);
/** title label and limit, body label and limit, and the one extra thing that platform needs */
export type Shape = { title: string; titleMax?: number; body: string; bodyMax?: number; extra?: string };
const article: Shape = { title: "Headline", titleMax: 100, body: "Article (Markdown)", extra: "Tags, comma separated" };
export const SHAPE: Record<string, Shape> = {
  Reddit: { title: "Post title", titleMax: 300, body: "Body", bodyMax: 40000, extra: "Subreddit, e.g. r/SideProject" },
  X: { title: "Note to yourself", body: "Post", bodyMax: 280, extra: "Hashtags" },
  LinkedIn: { title: "Note to yourself", body: "Post", bodyMax: 3000, extra: "Hashtags" },
  Medium: article, Substack: { title: "Subject line", titleMax: 80, body: "Newsletter", extra: "Preview text" },
  "Hacker News": { title: "Title (start with Show HN:)", titleMax: 80, body: "First comment", extra: "Link to submit" },
  "Indie Hackers": { title: "Title", titleMax: 120, body: "Post" }, "Dev.to": article, Hashnode: article, Blog: article,
  YouTube: { title: "Video title", titleMax: 100, body: "Description", bodyMax: 5000, extra: "Tags, comma separated" },
  Instagram: { title: "Visual idea", body: "Caption", bodyMax: 2200, extra: "Hashtags" },
  TikTok: { title: "Hook (first 2 seconds)", titleMax: 100, body: "Script", bodyMax: 2200, extra: "Hashtags" },
  Facebook: { title: "Note to yourself", body: "Post", bodyMax: 3000 },
  Quora: { title: "Question you are answering", titleMax: 250, body: "Answer" },
  Email: { title: "Subject", titleMax: 60, body: "Email", extra: "Preview text" },
};
export const channelsOf = (p: { channels: string }) => [...PLATFORMS, ...p.channels.split(",").filter(Boolean)];
/** A channel you added yourself has no built-in rules. */
export const platformInfo = (name: string): [string, string, string, string] => PLATFORM[name] ?? [name.slice(0, 2), "#8a8f98", "", "Your own channel."];
export const shapeOf = (name: string): Shape => SHAPE[name] ?? { title: "Title", body: "Post" };
export const DEFAULT_AGENT = `You are a focused specialist for this project.
Goal: <what this agent is for>
How to work: read the project and its open tasks before answering, ask one short question when something is unclear, make changes with the project tools, and say exactly what you changed.
Style: short, direct, no filler.`;
export const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "item";

export const STAGE: Record<string, string> = { idea: "Idea", planning: "Planning", script: "Script", voiceover: "Voice over", shooting: "Shooting", editing: "Editing", thumbnail: "Thumbnail", scheduled: "Scheduled", published: "Published" };
export const ICONS = ["", "🚀", "💻", "📱", "🌐", "🎬", "🎙️", "🎨", "🛒", "📊", "🧠", "🔒", "⚙️", "📚", "🎮", "💡"];
export const PRIORITY = ["No priority", "Urgent", "High", "Medium", "Low", "Critical", "Someday"];
export const TYPE: Record<string, string> = { task: "Task", bug: "Bug", feature: "Feature", incident: "Incident", request: "Team request", debt: "Tech debt", security: "Security" };
/** The types a person can pick; old incidents and requests keep showing under Errors and Features. */
export const PICK_TYPES = Object.entries(TYPE).filter(([v]) => v !== "incident" && v !== "request");
export const CATEGORY: Record<string, string> = { saas: "SaaS / software", youtube: "YouTube", planning: "Planning" };

export const shortDate = (s: string) => (s ? new Date(s.slice(0, 10) + "T00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
