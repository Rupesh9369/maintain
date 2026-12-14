import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.NO_TRACKER = "1";
process.env.DATA_DIR = mkdtempSync(path.join(os.tmpdir(), "pm-"));
const { signup, login, userByApiToken, newSession, userBySession, checkOrigin } = await import("../lib/auth.ts");
const { call, callTool } = await import("../lib/core.ts");
const { agentActions, command, parseReply, planned } = await import("../lib/agents.ts");
const { hubActions, SECRET } = await import("../lib/hub.ts");
const { parseCalls, runTool, toolGuide } = await import("../lib/assistant.ts");
const { videoId, parseViews } = await import("../lib/youtube.ts");

const mk = (email: string) => {
  const id = signup(email, "password123", email);
  return { user: userBySession(newSession(id).token)!, source: "ui" as const };
};
const a = mk("a@test.local");
const b = mk("b@test.local");

test("auth", () => {
  assert.equal(login("a@test.local", "password123"), a.user.id);
  assert.throws(() => login("a@test.local", "nope"), /Wrong/);
  assert.throws(() => signup("a@test.local", "password123", "x"), /already/);
  const { token } = call(a, "new_api_token", {}) as any;
  assert.equal(userByApiToken(token)?.id, a.user.id);
});

test("issues, isolation, trash, files", () => {
  const ws = call(a, "create_workspace", { name: "W" }) as any;
  const dir = mkdtempSync(path.join(os.tmpdir(), "pmf-"));
  writeFileSync(path.join(dir, "x.txt"), "hi");
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Demo app", folder: dir }) as any;
  const i = callTool(a, "create_issue", { project_id: p.id, title: "First", type: "bug" }) as any;
  assert.equal(i.ref, "DEM-1");
  call(a, "update_issue", { id: i.id, status: "done" });
  assert.equal((call(a, "get_issue", { id: i.id }) as any).status, "done");
  assert.throws(() => call(a, "update_issue", { id: i.id, status: "x" }), /status/);

  assert.throws(() => call(b, "get_issue", { id: i.id }), /not found/);
  assert.deepEqual(call(b, "list_issues", {}), []);

  assert.equal((callTool(a, "list_issues", { created: true }) as any[]).length, 1);
  assert.equal((callTool(a, "list_issues", { subscribed: true }) as any[]).length, 1);
  assert.equal((callTool(a, "list_activity", { workspace_id: ws.id }) as any[]).length, 3);
  assert.throws(() => callTool(b, "list_activity", { workspace_id: ws.id }), /not found/);

  call(a, "trash_issue", { id: i.id });
  assert.deepEqual(call(a, "list_issues", { project_id: p.id }), []);
  call(a, "restore_issue", { id: i.id });
  assert.equal((call(a, "list_issues", { project_id: p.id }) as any[]).length, 1);

  assert.deepEqual(call(a, "read_file", { project_id: p.id, path: "x.txt" }), { content: "hi" });
  assert.throws(() => call(a, "read_file", { project_id: p.id, path: "../.." }), /Outside|not found/);
  call(a, "add_member", { workspace_id: ws.id, email: "b@test.local" });
  assert.throws(() => call(b, "read_file", { project_id: p.id, path: "x.txt" }), /owner/);
  assert.throws(() => callTool(a, "read_file", {}), /Unknown tool/);
  assert.throws(() => callTool(a, "delete_project", { id: p.id }), /Unknown tool/);
});

test("projects, automations, documents", () => {
  const ws = call(a, "create_workspace", { name: "X" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Auto", folder: os.tmpdir() }) as any;
  call(a, "create_automation", { workspace_id: ws.id, name: "label done", on_status: "done", action: "label", value: "shipped" });
  const i = call(a, "create_issue", { project_id: p.id, title: "t" }) as any;
  callTool(a, "update_issue", { id: i.id, status: "done" });
  assert.equal((call(a, "get_issue", { id: i.id }) as any).labels, "shipped");

  callTool(a, "update_project", { id: p.id, status: "in_progress", priority: 1, target: "2026-12-31" });
  callTool(a, "add_update", { project_id: p.id, body: "fine", health: "at_risk" });
  const listed = (call(a, "list_projects", { workspace_id: ws.id }) as any[])[0];
  assert.deepEqual([listed.status, listed.priority, listed.health, listed.done, listed.total], ["in_progress", 1, "at_risk", 1, 1]);
  assert.throws(() => call(a, "update_project", { id: p.id, status: "nope" }), /status/);

  const doc = callTool(a, "save_document", { workspace_id: ws.id, title: "Notes" }) as any;
  const stone = callTool(a, "save_milestone", { project_id: p.id, name: "v1" }) as any;
  assert.throws(() => call(b, "delete_document", { id: doc.id }), /not found/);
  assert.throws(() => call(b, "save_milestone", { id: stone.id, done: true }), /not found/);
});

test("folders, ordering, tokens, agents", async () => {
  const ws = call(a, "create_workspace", { name: "Y" }) as any;
  assert.throws(() => call(a, "create_project", { workspace_id: ws.id, name: "No folder" }), /folder/);
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Ord", folder: os.tmpdir() }) as any;
  const [x, y, z] = ["x", "y", "z"].map((title) => (call(a, "create_issue", { project_id: p.id, title }) as any).id);
  call(a, "move_issue", { id: x, status: "todo", before_id: z });
  call(a, "move_issue", { id: z, status: "todo", before_id: y });
  const order = (call(a, "list_issues", { project_id: p.id }) as any[]).map((i) => i.id);
  assert.ok(order.indexOf(z) < order.indexOf(y));

  const one = (call(a, "add_api_token", {}) as any).token;
  const two = (call(a, "add_api_token", {}) as any).token;
  assert.equal(userByApiToken(one)?.id, a.user.id);
  assert.equal(userByApiToken(two)?.id, a.user.id);
  call(a, "revoke_api_tokens", {});
  assert.equal(userByApiToken(one), undefined);

  assert.throws(() => callTool(a, "start_run", {}), /Unknown tool/);
  await assert.rejects(async () => agentActions.start_run({ ...a, source: "agent" }, { issue_id: x, agent: "claude", model: "haiku:medium" }), /owner/);
  await assert.rejects(async () => agentActions.start_run(a, { issue_id: x, agent: "claude", model: "opus:ultra" }), /not available/);
  await assert.rejects(async () => agentActions.agent_models(b, {}), /owner/);

  const c = command("claude", "sonnet:low", "p").args.join(" ");
  assert.match(c, /--model sonnet --effort low --permission-mode acceptEdits/);
  assert.match(c, /--disallowedTools Bash PowerShell/);
  assert.ok(![c, command("antigravity", "m", "p").args.join(" "), command("opencode", "m", "p").args.join(" ")].some((s) => /skip-permissions|--auto/.test(s)));
});

test("project scope, inbox, search, plan", async () => {
  const ws = call(a, "create_workspace", { name: "Z" }) as any;
  const mk = (name: string) => (call(a, "create_project", { workspace_id: ws.id, name, folder: os.tmpdir() }) as any).id;
  const p1 = mk("One"), p2 = mk("Two");
  call(a, "save_document", { workspace_id: ws.id, project_id: p1, title: "only one 100%" });
  assert.equal((call(a, "list_documents", { workspace_id: ws.id, project_id: p2 }) as any[]).length, 0);
  call(a, "create_automation", { workspace_id: ws.id, project_id: p1, name: "x", on_status: "done", action: "label", value: "v" });
  const i = call(a, "create_issue", { project_id: p2, title: "needle", status: "done" }) as any;
  assert.equal((call(a, "get_issue", { id: i.id }) as any).labels, "");

  callTool(a, "add_comment", { issue_id: i.id, body: "typed by a person" });
  call({ ...a, source: "agent" }, "add_comment", { issue_id: i.id, body: "from the agent" });
  assert.equal((hubActions.inbox(a, { workspace_id: ws.id }) as any[]).length, 1);
  assert.equal((hubActions.search(a, { workspace_id: ws.id, query: "needle" }) as any).issues.length, 1);
  assert.equal((hubActions.search(a, { workspace_id: ws.id, query: "100%" }) as any).documents.length, 1);
  assert.throws(() => hubActions.inbox(b, { workspace_id: ws.id }), /not found/);
  assert.throws(() => callTool(a, "create_pr", {}), /Unknown tool/);
  await assert.rejects(async () => hubActions.create_pr({ ...a, source: "agent" }, { project_id: p1 }), /owner/);

  assert.deepEqual(planned("intro\nTASK: a\n- BUG: b\n2. **FEATURE**: c\nnothing"), [{ type: "task", title: "a" }, { type: "bug", title: "b" }, { type: "feature", title: "c" }]);
  assert.match(command("claude", "haiku:high", "p", true).args.join(" "), /Edit Write/);
  for (const f of [".env", "app/.env.local", "x.pem", "data/app.db", "test-login.txt"]) assert.ok(SECRET.test(f), f);
  assert.ok(!SECRET.test("src/app.ts"));
});

test("categories, releases, attachments", () => {
  const ws = call(a, "create_workspace", { name: "M" }) as any;
  const dir = mkdtempSync(path.join(os.tmpdir(), "pmm-"));
  writeFileSync(path.join(dir, "shot.png"), "png");
  writeFileSync(path.join(dir, "x.svg"), "<svg/>");
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Saas", folder: dir }) as any;
  assert.equal((call(a, "list_projects", { workspace_id: ws.id }) as any[])[0].category, "saas");
  assert.throws(() => call(a, "update_project", { id: p.id, category: "nope" }), /category/);
  callTool(a, "save_release", { project_id: p.id, name: "v1" });
  callTool(a, "create_issue", { project_id: p.id, title: "outage", type: "incident", release: "v1", status: "done" });
  const [r] = call(a, "list_releases", { project_id: p.id }) as any[];
  assert.deepEqual([r.total, r.done], [1, 1]);

  const m = callTool(a, "add_attachment", { project_id: p.id, path: "shot.png", caption: "c" }) as any;
  assert.equal(m.kind, "image");
  assert.throws(() => callTool(a, "add_attachment", { project_id: p.id, path: "x.svg" }), /images, audio and videos/);
  assert.throws(() => callTool(a, "add_attachment", { project_id: p.id, path: "../../nothing.png" }), /Outside|not found/);
  assert.throws(() => call(b, "get_attachment", { id: m.id }), /not found/);
  const stored = (call(a, "get_attachment", { id: m.id }) as any).file;
  call(a, "delete_project", { id: p.id });
  assert.ok(!existsSync(path.join(process.env.DATA_DIR!, "media", stored)));
});

test("youtube, project form, file changes", async () => {
  const ws = call(a, "create_workspace", { name: "YT" }) as any;
  const dir = mkdtempSync(path.join(os.tmpdir(), "pmy-"));
  writeFileSync(path.join(dir, "a.txt"), "one\n");
  const agent = { ...a, source: "agent" as const };
  const p = callTool(agent, "create_project", { workspace_id: ws.id, name: "Channel", folder: dir, category: "youtube", icon: "🎬", member_ids: String(a.user.id), priority: 2 }) as any;
  const q = callTool(agent, "create_project", { workspace_id: ws.id, name: "Other", depends: String(p.id) }) as any;
  assert.throws(() => call(a, "update_project", { id: q.id, depends: String(q.id) }), /dependency/);
  assert.throws(() => callTool(agent, "create_project", { workspace_id: ws.id, name: "Bad", folder: os.homedir() }), /home/);

  assert.equal((callTool(a, "add_ideas", { project_id: p.id, titles: "1. First\n\n- Second" }) as any).added, 2);
  const [v] = call(a, "list_videos", { project_id: p.id }) as any[];
  assert.throws(() => call(a, "save_video", { id: v.id, url: "https://evil.com/watch?v=abcdefghijk" }), /YouTube/);
  call(a, "save_video", { id: v.id, url: "https://youtu.be/abcdefghijk" });
  callTool(a, "log_views", { video_id: v.id, views: 10, date: "2026-01-01" });
  callTool(a, "log_views", { video_id: v.id, views: 25, date: "2026-01-02" });
  const now = (call(a, "list_videos", { project_id: p.id }) as any[]).find((x) => x.id === v.id);
  assert.deepEqual([now.stage, now.views, now.previous], ["published", 25, 10]);
  assert.throws(() => call(b, "get_video", { id: v.id }), /not found/);

  assert.equal(videoId("https://www.youtube.com/shorts/abcdefghijk"), "abcdefghijk");
  assert.equal(videoId("https://example.com/abcdefghijk"), "");
  assert.equal(parseViews('x"viewCount":"1234"y'), 1234);

  assert.deepEqual(await hubActions.changed_files(a, { project_id: p.id }), []);
  writeFileSync(path.join(dir, "a.txt"), "one\ntwo\n");
  writeFileSync(path.join(dir, "new.txt"), "hi\n");
  assert.deepEqual(((await hubActions.changed_files(a, { project_id: p.id })) as any[]).map((f) => f.path).sort(), ["a.txt", "new.txt"]);
  assert.match(((await hubActions.file_diff(a, { project_id: p.id, path: "a.txt" })) as any).diff, /^\+two$/m);
  // the screen asks for both at once
  await Promise.all(Array.from({ length: 6 }, (_, n) => (n % 2 ? hubActions.changed_files(a, { project_id: p.id }) : hubActions.file_diff(a, { project_id: p.id, path: "a.txt" }))));
  await hubActions.mark_seen(a, { project_id: p.id });
  assert.deepEqual(await hubActions.changed_files(a, { project_id: p.id }), []);
  assert.ok(!existsSync(path.join(dir, ".git")));
});

test("channel fields and agent replies", () => {
  const ws = call(a, "create_workspace", { name: "Ch" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "C", category: "youtube", folder: os.tmpdir(), niche: "tech", channel_url: "https://youtube.com/@x" }) as any;
  assert.throws(() => call(a, "update_project", { id: p.id, channel_url: "javascript:alert(1)" }), /channel link/);
  assert.equal((call(a, "list_projects", { workspace_id: ws.id }) as any[])[0].niche, "tech");
  const out = [{ type: "assistant", message: { content: [{ type: "tool_use", name: "mcp__pm__create_issue", input: { title: "t" } }] } }, { type: "result", result: "ok" }].map((x) => JSON.stringify(x)).join("\n");
  assert.deepEqual(parseReply("claude", out), { reply: "ok", tools: [{ name: "create_issue", input: { title: "t" } }] });
  assert.throws(() => callTool(a, "agent_chat", {}), /Unknown tool/);
});

test("assistant tools, marketing, summary, connected", async () => {
  const ws = call(a, "create_workspace", { name: "Ai" }) as any;
  const dir = mkdtempSync(path.join(os.tmpdir(), "pma-"));
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Bot", folder: dir }) as any;

  const parsed = parseCalls('Sure.\n```pm\n{"tool":"create_issue","args":{"project_id":1,"title":"a"}}\n{"tool":"list_issues"}\n```\n```json\n{"x":1}\n```');
  assert.equal(parsed.calls.length, 2);
  assert.match(parsed.text, /"x":1/);
  // a saved post may contain its own code block
  const nested = parseCalls('ok\n```pm\n' + JSON.stringify({ tool: "save_marketing", args: { notes: "see\n```js\nx = {}\n```\ndone" } }) + '\n```\nbye');
  assert.deepEqual([nested.calls.length, nested.text], [1, "ok\n\nbye"]);
  assert.match(toolGuide(), /delete_automation\(id\*\)/);

  await runTool(a, "create_issue", { project_id: p.id, title: "from chat", type: "bug" });
  await runTool(a, "save_marketing", { project_id: p.id, title: "Launch", budget: 100, status: "live" });
  await runTool(a, "create_automation", { workspace_id: ws.id, project_id: p.id, name: "r", on_status: "done", action: "label", value: "x" });
  await runTool(a, "write_file", { project_id: p.id, path: "src/new.txt", content: "hi" });
  assert.equal((await runTool(a, "read_file", { project_id: p.id, path: "src/new.txt" })), "hi");
  await assert.rejects(async () => runTool(a, "write_file", { project_id: p.id, path: "../out.txt", content: "x" }), /Outside/);
  await assert.rejects(async () => runTool(a, "delete_project", { id: p.id }), /Unknown tool/);
  await assert.rejects(async () => runTool(b, "write_file", { project_id: p.id, path: "z", content: "x" }), /owner|not found/);
  assert.throws(() => callTool(a, "delete_project", { id: p.id }), /Unknown tool/); // tokens still cannot remove a project

  const sum = call(a, "project_summary", { project_id: p.id }) as any;
  assert.deepEqual([sum.marketing, sum.recent.length], [1, 1]);
  const connected = () => (call(a, "list_projects", { workspace_id: ws.id }) as any[])[0].connected;
  const token = (call(a, "add_api_token", { project_id: p.id }) as any).token;
  assert.equal(connected(), 0);
  userByApiToken(token);
  assert.equal(connected(), 1);
});

test("workspace name and icon", () => {
  const ws = call(a, "create_workspace", { name: "Before" }) as any;
  call(a, "update_workspace", { workspace_id: ws.id, name: "After", icon: "🚀" });
  const now = (call(a, "list_workspaces", {}) as any[]).find((w) => w.id === ws.id);
  assert.deepEqual([now.name, now.icon], ["After", "🚀"]);
  assert.throws(() => call(a, "update_workspace", { workspace_id: ws.id, icon: "<x>" }), /icon/);
  assert.throws(() => call(b, "update_workspace", { workspace_id: ws.id, name: "z" }), /not found/);
});

test("fixed category and picture icons", () => {
  const ws = call(a, "create_workspace", { name: "Ic" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "I", folder: os.tmpdir() }) as any;
  assert.throws(() => call(a, "update_project", { id: p.id, category: "youtube" }), /category/);
  call(a, "update_project", { id: p.id, category: "saas", icon: "data:image/png;base64,aGk=" });
  assert.throws(() => call(a, "update_project", { id: p.id, icon: "data:text/html;base64,aGk=" }), /icon/);
  const seen = (callTool(a, "list_projects", { workspace_id: ws.id }) as any[])[0];
  assert.equal(seen.icon, "image");
});

test("custom agents, slugs, folder context", async () => {
  const ws = call(a, "create_workspace", { name: "Ag" }) as any;
  const dir = mkdtempSync(path.join(os.tmpdir(), "pmg-"));
  writeFileSync(path.join(dir, "README.md"), "hello context");
  writeFileSync(path.join(dir, ".env"), "SECRET=1");
  const p = call(a, "create_project", { workspace_id: ws.id, name: "A", folder: dir }) as any;
  const made = call(a, "save_agent", { project_id: p.id, name: "Tester", instructions: "Test things" }) as any;
  assert.equal((call(a, "list_agents", { project_id: p.id }) as any[]).length, 1);
  assert.throws(() => call(b, "delete_agent", { id: made.id }), /not found/);
  const { text } = hubActions.folder_context(a, { path: dir }) as any;
  assert.ok(text.includes("hello context") && !text.includes("SECRET=1"));
  assert.throws(() => hubActions.folder_context(b, { path: dir }), /owner/);
  const { slug } = await import("../components/api.ts");
  assert.equal(slug("My Cool Project!"), "my-cool-project");
});

test("origin check", () => {
  const req = (h: Record<string, string>) => new Request("http://x", { method: "POST", headers: { "content-type": "application/json", ...h } });
  checkOrigin(req({ host: "localhost:4321", origin: "http://localhost:4321" }));
  assert.throws(() => checkOrigin(req({ host: "evil.com" })));
  assert.throws(() => checkOrigin(req({ host: "localhost:4321", origin: "http://evil.com" })));
});

test("channels and post pictures", () => {
  const ws = call(a, "create_workspace", { name: "Mk" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Mk", folder: os.tmpdir() }) as any;
  call(a, "update_project", { id: p.id, channels: "Podcast, Podcast,  Meetup" });
  assert.equal((call(a, "list_projects", { workspace_id: ws.id }) as any[])[0].channels, "Podcast,Meetup");
  const post = call(a, "save_marketing", { project_id: p.id, title: "t", channel: "Podcast" }) as any;
  assert.deepEqual((call(a, "list_marketing", { project_id: p.id }) as any[])[0].images, []);
  assert.throws(() => call(b, "get_marketing", { id: post.id }), /not found/);
  call(a, "delete_marketing", { id: post.id });
});

test("chat attachments by file type", async () => {
  const { attachKind } = await import("../lib/chatfiles.ts");
  assert.equal(attachKind("notes.MD"), "text");
  assert.equal(attachKind("data.csv"), "text");
  assert.equal(attachKind("brief.pdf"), "file");
  for (const bad of ["clip.mp4", "setup.exe", "a.zip", "noext", "x.pdf.exe"]) assert.equal(attachKind(bad), null);
});

test("launch checklist keeps every point of every document", async () => {
  const { checklist, docNames, readDoc } = await import("../lib/launch.ts");
  const items = checklist();
  const refs = items.flatMap((i) => i.sources.map((s) => s.ref));
  assert.equal(docNames().length, 29);
  assert.equal(refs.length, new Set(refs).size);
  assert.equal(new Set(refs).size, 316);
  assert.ok(items.every((i) => i.sources.every((s) => s.title && s.text)));
  // every numbered heading in the documents became a source
  for (const name of docNames()) {
    const numbered = readDoc(name)!.split("\n").filter((l) => /^#{2,3} \d+\. /.test(l)).length;
    const got = items.flatMap((i) => i.sources).filter((s) => s.file === name).length;
    assert.ok(got >= numbered && got > 0, `${name}: ${got} of ${numbered}`);
  }
  const ws = call(a, "create_workspace", { name: "L" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Launch", folder: os.tmpdir() }) as any;
  call(a, "set_launch_check", { project_id: p.id, keys: items[0].key });
  assert.equal((call(a, "launch_checklist", { project_id: p.id, status: "done" }) as any[]).length, 1);
  assert.throws(() => call(a, "set_launch_check", { project_id: p.id, keys: "nope:1" }), /Unknown/);
  assert.throws(() => call(b, "launch_checklist", { project_id: p.id }), /not found/);
});

test("facts, package scan, rejected work and automation triggers", async () => {
  const { nextIssue } = await import("../lib/automations.ts");
  const dir = mkdtempSync(path.join(os.tmpdir(), "pm-facts-"));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ dependencies: { next: "^16" }, devDependencies: { typescript: "^7" } }));
  const ws = call(a, "create_workspace", { name: "F" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Facts", folder: dir }) as any;
  call(a, "save_fact", { project_id: p.id, kind: "stack", name: "Next.js" });
  call(a, "save_fact", { project_id: p.id, kind: "stack", name: "Next.js", detail: "app router" });
  assert.deepEqual((call(a, "list_facts", { project_id: p.id }) as any[]).map((f) => f.detail), ["app router"]);
  assert.deepEqual((call(a, "scan_stack", { project_id: p.id }) as any)[0].items.map((x: any) => [x.name, x.dev]), [["next", false], ["typescript", true]]);
  assert.throws(() => call(b, "list_facts", { project_id: p.id }), /not found/);

  const bug = call(a, "create_issue", { project_id: p.id, type: "bug", title: "Boom" }) as any;
  assert.equal(nextIssue({ project_id: p.id, trigger: "new_bug", cursor: "" })?.id, bug.id);
  assert.equal(nextIssue({ project_id: p.id, trigger: "new_bug", cursor: "9999" }), undefined);
  assert.equal(nextIssue({ project_id: p.id, trigger: "daily", cursor: "" }), undefined);
  call(a, "update_issue", { id: bug.id, status: "canceled" });
  assert.equal(nextIssue({ project_id: p.id, trigger: "rejected", cursor: "" })?.id, bug.id);

  // an agent can draft an automation but cannot switch it on
  const agent = { ...a, source: "agent" as const };
  const bot = call(agent, "save_ai_automation", { project_id: p.id, name: "Fix", trigger: "new_bug", instructions: "fix", ai: "claude", model: "haiku:medium", enabled: true }) as any;
  assert.equal((call(a, "list_ai_automations", { project_id: p.id }) as any[]).find((x) => x.id === bot.id).enabled, 0);
});

test("linear import, new priorities, shipped notice and restore", async () => {
  const { fromLinear } = await import("../lib/csv.ts");
  const rows = fromLinear('Title,Status,Priority,Description\n"Fix, login",In Progress,Urgent,"line one\nsays ""hi"""\nPlain,Done,,\n');
  assert.deepEqual(rows.map((r) => [r.title, r.status, r.priority]), [["Fix, login", "in_progress", 1], ["Plain", "done", 0]]);
  assert.equal(rows[0].description, 'line one\nsays "hi"');

  const ws = call(a, "create_workspace", { name: "Imp" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Imp", folder: os.tmpdir() }) as any;
  assert.deepEqual(call(a, "import_issues", { project_id: p.id, issues: rows }), { added: 2, skipped: 0 });
  assert.deepEqual(call(a, "import_issues", { project_id: p.id, issues: rows }), { added: 0, skipped: 2 });
  const made = call(a, "create_issue", { project_id: p.id, title: "Big one", type: "feature", priority: 5 }) as any;
  call(a, "create_issue", { project_id: p.id, title: "Later one", priority: 6 });
  call(a, "update_issue", { id: made.id, status: "done" });
  assert.ok((call(a, "get_issue", { id: made.id }) as any).comments.some((c: any) => /Feature shipped/.test(c.body)));
  assert.ok((hubActions.inbox(a, { workspace_id: ws.id }) as any[]).some((m) => /Big one/.test(m.body)));

  const { applyRestore } = await import("../lib/db.ts");
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(path.join(os.tmpdir(), "pm-restore-"));
  const { mkdirSync } = await import("node:fs");
  mkdirSync(path.join(dir, "backups"));
  const make = (file: string, value: string) => { const d = new DatabaseSync(file); d.exec("CREATE TABLE t(v TEXT)"); d.prepare("INSERT INTO t VALUES(?)").run(value); d.close(); };
  make(path.join(dir, "app.db"), "now");
  make(path.join(dir, "backups", "old.db"), "old");
  writeFileSync(path.join(dir, "restore-pending"), "../old.db");
  assert.equal(applyRestore(dir), true);
  const d = new DatabaseSync(path.join(dir, "app.db"));
  assert.equal((d.prepare("SELECT v FROM t").get() as any).v, "old");
  d.close();
  assert.equal(applyRestore(dir), false);
});

test("an agent manages a whole project through the tools", async () => {
  const { CHAT_TOOLS } = await import("../lib/core.ts");
  const { FILE_TOOLS, HUB_TOOLS } = await import("../lib/assistant.ts");
  const agent = { ...a, source: "agent" as const };
  const ws = callTool(agent, "create_workspace", { name: "Mcp" }) as any;
  const dir = path.join(mkdtempSync(path.join(os.tmpdir(), "pm-mcp-")), "new-app");
  const p = callTool(agent, "create_project", { workspace_id: ws.id, name: "New app", folder: dir, make_folder: true }) as any;
  assert.ok(existsSync(dir));

  const bot = callTool(agent, "save_agent", { project_id: p.id, name: "Helper", instructions: "help" }) as any;
  callTool(agent, "save_agent", { id: bot.id, instructions: "help more" });
  assert.equal((callTool(agent, "list_agents", { project_id: p.id }) as any[])[0].instructions, "help more");

  const point = callTool(agent, "add_launch_point", { project_id: p.id, title: "Record a demo", category: "My own", detail: "Two minutes" }) as any;
  callTool(agent, "set_launch_check", { project_id: p.id, keys: point.key });
  const mine = (callTool(agent, "launch_checklist", { project_id: p.id, status: "done" }) as any[]).map((x) => x.key);
  assert.deepEqual(mine, [point.key]);
  assert.match((callTool(agent, "launch_item", { project_id: p.id, key: point.key }) as any).sources[0].text, /Two minutes/);

  await runTool(a, "write_file", { project_id: p.id, path: "note.txt", content: "x" });
  await runTool(a, "delete_file", { project_id: p.id, path: "note.txt" });
  assert.ok(!existsSync(path.join(dir, "note.txt")));
  await assert.rejects(async () => runTool(a, "delete_file", { project_id: p.id, path: "../x" }), /Outside|not found/);
  assert.ok(Array.isArray(await runTool(a, "reviews", { workspace_id: ws.id })));

  const names = [...CHAT_TOOLS, ...FILE_TOOLS, ...HUB_TOOLS].map((t) => t.name);
  assert.equal(names.length, new Set(names).size);
  for (const never of ["delete_project", "add_member", "new_api_token", "restore_backup", "create_pr", "pr_action"]) assert.ok(!names.includes(never), never);
});

test("sizes, blockers, repeating tasks, saved views and closed signup on the network", () => {
  const ws = call(a, "create_workspace", { name: "Rm" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Rm", folder: os.tmpdir() }) as any;
  const first = call(a, "create_issue", { project_id: p.id, title: "Backup check", repeat: "weekly", estimate: 3, due: "2026-01-05" }) as any;
  const second = call(a, "create_issue", { project_id: p.id, title: "After it", blocked_by: String(first.id) }) as any;
  assert.throws(() => call(a, "update_issue", { id: first.id, estimate: 4 }), /estimate/);
  assert.throws(() => call(a, "update_issue", { id: first.id, blocked_by: String(first.id) }), /blocked_by/);
  call(a, "update_issue", { id: first.id, status: "done" });
  call(a, "update_issue", { id: first.id, status: "todo" });
  call(a, "update_issue", { id: first.id, status: "done" });
  const all = call(a, "list_issues", { project_id: p.id }) as any[];
  const copies = all.filter((i) => i.title === "Backup check");
  assert.equal(copies.length, 2); // finishing twice adds only one copy
  assert.deepEqual(copies.filter((i) => i.status === "todo").map((i) => [i.due, i.repeat, i.estimate]), [["2026-01-12", "weekly", 3]]);
  assert.ok(copies.find((i) => i.id === first.id).done_at);
  assert.equal(all.find((i) => i.id === second.id).blocked_by, "");

  call(a, "create_view", { workspace_id: ws.id, project_id: p.id, name: "Mine", status: "todo", priority: 1 });
  assert.deepEqual((call(a, "list_views", { workspace_id: ws.id, project_id: p.id }) as any[]).map((v) => [v.name, v.status, v.priority]), [["Mine", "todo", "1"]]);

  process.env.LAN = "1";
  assert.throws(() => signup("x@test.local", "password123", "X"), /network/);
  delete process.env.LAN;
});

test("commits close tasks, time, safe runs, word search", async () => {
  const { closedBy, git, gitActions, openTree, scanCommits, sealTree } = await import("../lib/gitflow.ts");
  const { rankByWords } = await import("../lib/semantic.ts");
  const { run: sql } = await import("../lib/db.ts");
  assert.deepEqual(closedBy("Fixes APP-3, APP-4 and OTHER-1\nrefs APP-9; closes: app-5", "APP"), [3, 4, 5]);
  assert.equal(rankByWords("login bug", [{ title: "Dark mode", text: "colours" }, { title: "Login fails", text: "bug on sign in" }])[0].title, "Login fails");

  const dir = mkdtempSync(path.join(os.tmpdir(), "pm-git-"));
  const commit = async (file: string, message: string) => { writeFileSync(path.join(dir, file), message); await git(dir, ["add", "-A"]); await git(dir, ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", message]); };
  await git(dir, ["init", "-q"]);
  await git(dir, ["config", "user.name", "t"]);
  await git(dir, ["config", "user.email", "t@t"]);
  await commit("a.txt", "start");
  const ws = call(a, "create_workspace", { name: "Gf" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Gitflow", folder: dir }) as any;
  const made = call(a, "create_issue", { project_id: p.id, title: "Do it" }) as any;
  await commit("b.txt", "fixes " + made.ref);
  assert.deepEqual((await scanCommits(a, p.id)).moved, [made.ref]);
  assert.equal((call(a, "get_issue", { id: made.id }) as any).status, "in_review");
  assert.deepEqual((await scanCommits(a, p.id)).moved, []);

  call(a, "start_timer", { issue_id: made.id });
  call(a, "stop_timer", {});
  call(a, "add_time", { issue_id: made.id, minutes: 2 });
  assert.ok((call(a, "time_log", { issue_id: made.id }) as any).total >= 121);

  const id = Number(sql("INSERT INTO runs(issue_id,user_id,agent,model,status) VALUES(?,?,'claude','m','done')", made.id, a.user.id).lastInsertRowid);
  const tree = await openTree(dir, id);
  writeFileSync(path.join(tree, "ai.txt"), "from the agent");
  await sealTree(id);
  assert.ok(!existsSync(path.join(dir, "ai.txt")));
  assert.match((await gitActions.run_diff(a, { id }) as any).diff, /from the agent/);
  await gitActions.approve_run(a, { id });
  assert.ok(existsSync(path.join(dir, "ai.txt")));
});

test("AI cannot change GitHub until the owner allows it", async () => {
  const { runTool } = await import("../lib/assistant.ts");
  const dir = mkdtempSync(path.join(os.tmpdir(), "pm-gh-"));
  const { git } = await import("../lib/gitflow.ts");
  await git(dir, ["init", "-q"]);
  const ws = call(a, "create_workspace", { name: "Gh" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Gh", folder: dir }) as any;
  // the model cannot pass the flag off itself
  await assert.rejects(async () => runTool(a, "github_do", { project_id: p.id, action: "push", byAi: false }), /not allowed/);
  hubActions.github_ai(a, { project_id: p.id, on: true });
  await assert.rejects(async () => runTool(a, "github_do", { project_id: p.id, action: "commit", title: "x", files: [".env"] }), /secrets/);
  call(a, "update_project", { id: p.id, folder: os.tmpdir() });
  await assert.rejects(async () => hubActions.github_do(a, { project_id: p.id, action: "push", byAi: true }), /not allowed/);
});

test("the app opens without a login on this computer, not over the network", async () => {
  const { localOwner, loginNeeded } = await import("../lib/local.ts");
  assert.equal(localOwner(), a.user.id); // an existing owner keeps everything
  assert.equal(loginNeeded(), true); // started by hand: ask
  process.env.MAINTAIN_LOCAL = "1";
  assert.equal(loginNeeded(), false);
  for (const name of ["LAN", "APP_HOSTS", "REQUIRE_LOGIN"]) {
    process.env[name] = "x";
    assert.equal(loginNeeded(), true, name);
    delete process.env[name];
  }
  delete process.env.MAINTAIN_LOCAL;
});

test("a project token stays in its project", async () => {
  const { scopeArgs, scopeResult } = await import("../lib/scope.ts");
  const { runTool } = await import("../lib/assistant.ts");
  const base = mkdtempSync(path.join(os.tmpdir(), "pm-scope-"));
  const ws = call(a, "create_workspace", { name: "Sc" }) as any;
  const make = (name: string) => call(a, "create_project", { workspace_id: ws.id, name, folder: base }) as any;
  const mine = make("Mine"), other = make("Other");
  const theirs = call(a, "create_issue", { project_id: other.id, title: "secret" }) as any;
  const note = call(a, "save_document", { workspace_id: ws.id, project_id: other.id, title: "Other notes" }) as any;

  const token = (call(a, "add_api_token", { project_id: mine.id }) as any).token;
  assert.equal(userByApiToken(token)?.only, mine.id);
  assert.equal(userByApiToken((call(a, "add_api_token", {}) as any).token)?.only, null);
  const bot = { ...a, source: "agent" as const, only: mine.id };
  assert.throws(() => callTool(bot, "get_issue", { id: theirs.id }), /another project/);
  assert.throws(() => callTool(bot, "save_document", { id: note.id, body: "x" }), /not found/i);
  assert.throws(() => callTool(bot, "update_project", { id: other.id, name: "x" }), /another project/);
  assert.throws(() => callTool(bot, "update_project", { id: mine.id, folder: os.tmpdir() }), /folder/);
  await assert.rejects(async () => runTool(bot, "write_file", { project_id: other.id, path: "x", content: "x" }), /another project/);
  assert.throws(() => scopeArgs(bot, "create_project", {}), /one project/);
  assert.equal(scopeArgs(bot, "list_issues", { project_id: other.id }).project_id, mine.id);
  assert.deepEqual((scopeResult(bot, "list_projects", callTool(bot, "list_projects", {})) as any[]).map((p) => p.id), [mine.id]);

  // an AI with a full token cannot link a folder far from your projects
  assert.throws(() => call({ ...a, source: "agent" }, "create_project", { workspace_id: ws.id, name: "Far", folder: process.cwd() }), /next to your existing projects/);
});

test("changes view lists, diffs and commits", async () => {
  const { git } = await import("../lib/gitflow.ts");
  const dir = mkdtempSync(path.join(os.tmpdir(), "pm-ch-"));
  await git(dir, ["init", "-q"]);
  await git(dir, ["config", "user.name", "t"]);
  await git(dir, ["config", "user.email", "t@t"]);
  writeFileSync(path.join(dir, "a.txt"), "one");
  await git(dir, ["add", "-A"]);
  await git(dir, ["commit", "-qm", "start"]);
  writeFileSync(path.join(dir, "a.txt"), "two");
  writeFileSync(path.join(dir, "b.txt"), "new");
  const ws = call(a, "create_workspace", { name: "Ch2" }) as any;
  const p = call(a, "create_project", { workspace_id: ws.id, name: "Ch2", folder: dir }) as any;
  const now = await hubActions.git_changes(a, { project_id: p.id }) as any;
  assert.deepEqual(now.files.map((f: any) => [f.path, f.added]).sort(), [["a.txt", 1], ["b.txt", 1]]);
  assert.match((await hubActions.git_file(a, { project_id: p.id, path: "a.txt" }) as any).diff, /\+two/);
  await assert.rejects(async () => hubActions.git_file(a, { project_id: p.id, path: "../x" }), /no changes/);
  await hubActions.github_do(a, { project_id: p.id, action: "commit", title: "change", files: ["a.txt", "b.txt"] });
  assert.equal((await hubActions.git_changes(a, { project_id: p.id }) as any).files.length, 0);
});
