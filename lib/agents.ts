// Runs local coding-agent CLIs on an issue. Owner of this computer only, from the app only:
// none of these actions are reachable with an API token.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, readdirSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { all, DATA_DIR, get, run } from "./db.ts";
import { addApiToken, AppError, dropApiToken } from "./auth.ts";
import { call, hostOnly, linkedFolder, type Ctx } from "./core.ts";
import { openTree, sealTree } from "./gitflow.ts";
import { parseCalls, runTool, snapshot, toolGuide } from "./assistant.ts";

const exec = promisify(execFile);
const TIMEOUT = 15 * 60_000;

// opencode installs as a .cmd shim on Windows; start the real exe so no shell ever sees issue text
const bundled = path.join(process.env.APPDATA ?? "", "npm", "node_modules", "@opencode", "cli", "bin", "opencode.exe");
const BIN = { claude: "claude", antigravity: "agy", opencode: process.platform === "win32" && existsSync(bundled) ? bundled : "opencode" };
export type Agent = keyof typeof BIN;

// Claude Code takes a model alias (always the latest of that family) and an effort level.
// The first one is the default, so it stays the cheap one.
const FAMILIES: [string, string, string[]][] = [
  ["haiku", "Haiku", ["medium", "high", "low"]],
  ["sonnet", "Sonnet", ["medium", "low", "high", "xhigh", "max"]],
  ["opus", "Opus", ["medium", "low", "high", "xhigh", "max"]],
  ["fable", "Fable", ["medium", "low", "high", "xhigh", "max"]],
];
export const CLAUDE_MODELS = FAMILIES.flatMap(([id, name, efforts]) => efforts.map((e) => ({ id: `${id}:${e}`, name: `${name} · ${e}` })));

// opencode may only read, search and edit; no shell, no network, nothing outside the folder
const permissions = (actions: string[]) => JSON.stringify({
  permissions: [{ action: "*", resource: "*", effect: "deny" }, ...actions.map((action) => ({ action, resource: "*", effect: "allow" }))],
});

function env(readOnly = false) {
  const e: NodeJS.ProcessEnv = { ...process.env, OPENCODE_CONFIG_CONTENT: permissions(["read", "glob", "grep", ...(readOnly ? [] : ["edit"])]) };
  // use the signed-in subscription, never an API key that happens to be set
  for (const key of Object.keys(e)) if (key.startsWith("CLAUDE") || key === "ANTHROPIC_API_KEY") delete e[key];
  return e;
}

/** How each CLI is started: edit files yes, run commands no. */
export function command(agent: Agent, model: string, prompt: string, readOnly = false) {
  if (agent === "claude") {
    const [name, effort] = model.split(":");
    return {
      args: ["-p", "--model", name, "--effort", effort, "--permission-mode", "acceptEdits", "--output-format", "stream-json", "--verbose",
        "--strict-mcp-config", "--disallowedTools", "Bash", "PowerShell", "WebFetch", "WebSearch", "Task", ...(readOnly ? ["Edit", "Write", "NotebookEdit"] : [])],
      input: prompt,
    };
  }
  if (agent === "antigravity") return { args: ["--model", model, "--mode", readOnly ? "plan" : "accept-edits", `--print=${prompt.slice(-30_000)}`], input: "" };
  return { args: ["run", "--standalone", "--model", model], input: prompt };
}

let cache: { at: number; list: Promise<Record<Agent, { id: string; name: string }[]>> } | null = null;
const listing = async (bin: string) => {
  try {
    return (await exec(bin, ["models"], { env: env(), timeout: 60_000, windowsHide: true })).stdout.split("\n").map((l) => l.trim()).filter(Boolean);
  } catch {
    return [];
  }
};
const installed = async (bin: string) => exec(bin, ["--version"], { env: env(), timeout: 20_000, windowsHide: true }).then(() => true, () => false);

async function models() {
  if (!cache || Date.now() - cache.at > 5 * 60_000) {
    cache = {
      at: Date.now(),
      list: (async () => {
        const [claude, agy, open] = await Promise.all([installed(BIN.claude), listing(BIN.antigravity), listing(BIN.opencode)]);
        return {
          claude: claude ? CLAUDE_MODELS : [],
          antigravity: agy.filter((l) => l.includes("\t")).map((l) => ({ id: l.split("\t")[0], name: l.split("\t")[1] })),
          // everything your OpenCode login offers, paid ones included
          opencode: open.filter((l) => /^[\w.-]+\/[\w.\-/:]+$/.test(l)).map((id) => ({ id, name: id.replace(/^opencode\//, "") })),
        };
      })(),
    };
  }
  return cache.list;
}

// runs in progress in this server process
const g = globalThis as unknown as { _runs?: Map<number, ChildProcess> };
const live = (g._runs ??= new Map());

const stop = (child: ChildProcess) => {
  if (process.platform === "win32") execFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], () => {});
  else child.kill("SIGTERM");
};

/**
 * Lets Claude read and change tasks here while it works: a token made for this one process, removed afterwards.
 * ponytail: only Claude gets it; OpenCode and Antigravity have no per-run MCP setting we rely on.
 */
function connect(ctx: Ctx, agent: Agent, projectId: number) {
  if (agent !== "claude" || !ctx.origin) return { args: [] as string[], close: () => {} };
  const token = addApiToken(ctx.user.id, projectId);
  const file = path.join(os.tmpdir(), `pm-mcp-${randomBytes(8).toString("hex")}.json`);
  writeFileSync(file, JSON.stringify({ mcpServers: { pm: { type: "http", url: `${ctx.origin}/api/mcp`, headers: { Authorization: `Bearer ${token}` } } } }), { mode: 0o600 });
  return { args: ["--mcp-config", file, "--allowedTools", "mcp__pm"], close: () => { dropApiToken(token); rmSync(file, { force: true }); } };
}

const TASK_RULES = "If the pm tools are available, use them to keep tasks current: create_issue for new work, update_issue for status and priority (1 urgent, 2 high, 3 medium, 4 low). Change a status as soon as the work does. Never trash issues or create projects unless asked.";

/** Runs a CLI agent once and returns what it said. */
function ask(agent: Agent, model: string, prompt: string, folder: string, readOnly = false) {
  const { args, input } = command(agent, model, prompt, readOnly);
  return new Promise<ReturnType<typeof parseReply>>((resolve, reject) => {
    const child = spawn(BIN[agent], args, { cwd: folder, env: env(readOnly), windowsHide: true });
    let out = "", err = "";
    const timer = setTimeout(() => stop(child), 5 * 60_000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    child.on("error", (e) => { clearTimeout(timer); reject(new AppError(`Could not start ${agent}: ${e.message}`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      const result = parseReply(agent, out);
      if (code !== 0 && !result.reply) return reject(new AppError(`${agent} failed: ${(err || out).trim().slice(-400)}`));
      resolve(result);
    });
  });
}

// what a running chat turn has done so far, so the panel can show it live
const progress = ((globalThis as unknown as { _progress?: Map<string, { name: string; error?: string }[]> })._progress ??= new Map());

/** A chat turn: the agent may use the app's tools and its own file tools until it has an answer. */
async function agentChat(ctx: Ctx, a: Record<string, any>) {
  // no project picked: the chat works across everything, from an empty folder of its own
  const everywhere = !Number(a.project_id);
  let folder: string;
  if (everywhere) {
    hostOnly(ctx);
    folder = path.join(/*turbopackIgnore: true*/ DATA_DIR, "workbench");
    mkdirSync(folder, { recursive: true });
  } else folder = linkedFolder(ctx, a.project_id);
  const agent = a.agent as Agent;
  const known = Object.hasOwn(BIN, agent) ? (await models())[agent] : [];
  if (!known.some((m) => m.id === a.model)) throw new AppError("That model is not available");
  const history = (Array.isArray(a.messages) ? a.messages : []).slice(-12)
    .map((m: any, i: number, all: any[]) => `${m.role === "assistant" ? "You" : "User"}: ${String(m.content).slice(0, i === all.length - 1 ? 70_000 : 4000)}`).join("\n\n");
  if (!history) throw new AppError("Write a message");

  let transcript = [
    toolGuide(everywhere),
    everywhere
      ? "You can see every project, the inbox and the reviews. To work with a project's files use the list_files, read_file and write_file tools, not your own file tools. You cannot run commands."
      : "You are also inside the project folder: you can read, create and edit files there. You cannot run commands.",
    "Chat naturally: answer a greeting with a short greeting, without using any tool.",
    a.persona ? `Your role: ${String(a.persona).slice(0, 20_000)}` : "",
    snapshot(ctx, a.project_id),
    a.issue?.id ? `The selected issue is id ${Number(a.issue.id)}. If asked to complete it, do the work, then set its status to in_review.` : "",
    history,
  ].filter(Boolean).join("\n\n");

  const tools: { name: string; input: Record<string, unknown>; error?: string }[] = [];
  const key = `${ctx.user.id}:${String(a.key ?? "").slice(0, 40)}`;
  const steps: { name: string; error?: string }[] = [];
  progress.set(key, steps);
  const note = () => steps.splice(0, steps.length, ...tools.map(({ name, error }) => ({ name, error })));
  // ponytail: each round starts the CLI again; six rounds is plenty for chat work
  for (let round = 0; round < 6; round++) {
    const answer = await ask(agent, a.model, transcript, folder, !!a.readOnly);
    tools.push(...answer.tools);
    note();
    const { calls, text } = parseCalls(answer.reply);
    if (!calls.length) return (progress.delete(key), { reply: text, tools });
    const results = [];
    for (const c of calls.slice(0, 30)) {
      try {
        if (a.readOnly && !/^(list_|get_|read_|launch_|scan_|github_overview|project_summary|add_comment|save_fact|update_issue)/.test(c.tool)) throw new AppError("This automation may only look and report");
        const out = await runTool(ctx, c.tool, c.args);
        tools.push({ name: c.tool, input: c.args });
        results.push(`${c.tool}: ${JSON.stringify(out).slice(0, 3000)}`);
      } catch (e) {
        const message = e instanceof Error ? e.message : "failed";
        tools.push({ name: c.tool, input: c.args, error: message });
        results.push(`${c.tool} failed: ${message}`);
      }
      note();
    }
    transcript += `\n\nYou: ${answer.reply.slice(0, 4000)}\n\nResults:\n${results.join("\n").slice(0, 8000)}\n\nContinue. If everything is done, answer the user without pm blocks.`;
  }
  progress.delete(key);
  return { reply: "I stopped after several steps. Check the changes and tell me what is left.", tools };
}

export function parseReply(agent: Agent, out: string) {
  const tools: { name: string; input: Record<string, unknown> }[] = [];
  if (agent !== "claude") return { reply: out.replace(/\x1b\[[0-9;]*m/g, "").trim(), tools };
  let reply = "";
  for (const line of out.split("\n")) {
    try {
      const event = JSON.parse(line);
      if (event.type === "result") reply = String(event.result ?? "");
      if (event.type === "assistant")
        for (const c of event.message.content)
          if (c.type === "tool_use" && c.name !== "ToolSearch") tools.push({ name: c.name.replace(/^mcp__pm__/, ""), input: c.input ?? {} });
    } catch {}
  }
  return { reply, tools };
}

/** "BUG: title" lines from a planning run become backlog issues. */
export function planned(output: string) {
  return [...output.matchAll(/^\s*(?:[-*]|\d+\.)?\s*\**(TASK|BUG|FEATURE)\**\s*:\s*(.+)$/gim)]
    .map((m) => ({ type: m[1].toLowerCase(), title: m[2].replace(/\*\*/g, "").trim().slice(0, 200) }))
    .filter((x) => x.title)
    .slice(0, 25);
}

/** Turns one line of CLI output into something readable. */
export function readable(agent: Agent, line: string) {
  if (agent !== "claude") return line.replace(/\x1b\[[0-9;]*m/g, "");
  try {
    const event = JSON.parse(line);
    if (event.type !== "assistant") return event.type === "result" && event.is_error ? String(event.result) : "";
    return event.message.content
      .map((c: any) => (c.type === "text" ? c.text : c.type === "tool_use" ? `→ ${c.name} ${c.input?.file_path ?? c.input?.pattern ?? ""}` : ""))
      .filter(Boolean).join("\n");
  } catch {
    return line;
  }
}

async function startRun(ctx: Ctx, a: Record<string, any>) {
  const issue = call(ctx, "get_issue", { id: a.issue_id }) as any;
  const folder = linkedFolder(ctx, issue.project_id);
  const agent = a.agent as Agent;
  const known = Object.hasOwn(BIN, agent) ? (await models())[agent] : [];
  if (!known.some((m) => m.id === a.model)) throw new AppError("That model is not available");
  if (get("SELECT 1 FROM runs r JOIN issues i ON i.id=r.issue_id WHERE r.status='running' AND i.project_id=?", issue.project_id)) {
    const ids = all<{ id: number }>("SELECT id FROM runs WHERE status='running'").map((r) => r.id);
    if (ids.some((id) => live.has(id))) throw new AppError("An agent is already working in this project. Wait or stop it first.");
    run("UPDATE runs SET status='failed' WHERE status='running'"); // left over from a restart
  }

  const notes = issue.comments.slice(-5).map((c: any) => `- ${c.name}: ${c.body.slice(0, 500)}`).join("\n");
  const planning = !!a.plan;
  const prompt = planning ? [
    "Read the project in the current folder and plan the next work. Do not change any file.",
    issue.description && `Goal: ${issue.description}`,
    "Reply with at most 15 lines, each exactly one of:\nTASK: short title\nBUG: short title\nFEATURE: short title",
  ].filter(Boolean).join("\n\n") : [
    `Fix this issue in the project in the current folder by editing its files.`,
    `${issue.ref}: ${issue.title}`,
    issue.description,
    notes && `Comments:\n${notes}`,
    a.note && `Extra instructions: ${String(a.note).slice(0, 2000)}`,
    `This issue has id ${issue.id} and project id ${issue.project_id}. ${TASK_RULES}`,
    `You cannot run commands. Change only what the issue needs, then reply with a short summary of what you changed.`,
  ].filter(Boolean).join("\n\n");

  const id = Number(run("INSERT INTO runs(issue_id,user_id,agent,model) VALUES(?,?,?,?)", issue.id, ctx.user.id, agent, a.model).lastInsertRowid);
  const safe = !planning && (a.safe === true || a.safe === "true");
  let workdir = folder;
  if (safe) {
    try {
      workdir = await openTree(folder, id);
    } catch (e) {
      run("DELETE FROM runs WHERE id=?", id);
      throw e;
    }
  }
  const started = Date.now();
  if (issue.status !== "in_progress") call(ctx, "update_issue", { id: issue.id, status: "in_progress" });

  const { args, input } = command(agent, a.model, prompt, planning);
  const link = connect(ctx, planning || safe ? "antigravity" : agent, issue.project_id); // planning stays read-only
  const child = spawn(BIN[agent], [...args, ...link.args], { cwd: workdir, env: env(planning), windowsHide: true });
  live.set(id, child);
  let output = "", rest = "", saved = 0, ended = false, stopped = false;
  const save = () => run("UPDATE runs SET output=? WHERE id=?", output, id);
  const add = (text: string) => { if (text.trim()) output = (output + text.replaceAll(folder + path.sep, "") + "\n").slice(-20_000); };
  const onData = (chunk: Buffer) => {
    const lines = (rest + chunk.toString()).split("\n");
    rest = lines.pop()!;
    lines.forEach((l) => add(readable(agent, l.trimEnd())));
    if (Date.now() - saved > 700) { saved = Date.now(); save(); }
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.stdin.on("error", () => {});
  child.stdin.end(input);
  const timer = setTimeout(() => { add("Stopped: took longer than 15 minutes."); stop(child); }, TIMEOUT);

  const finish = async (code: number | null) => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    live.delete(id);
    link.close();
    add(readable(agent, rest));
    save();
    run("INSERT INTO time_entries(issue_id,user_id,kind,seconds) VALUES(?,?,'ai',?)", issue.id, ctx.user.id, Math.max(1, Math.round((Date.now() - started) / 1000)));
    if (safe) await sealTree(id).catch((e) => console.error("safe run", e));
    stopped = get<{ status: string }>("SELECT status FROM runs WHERE id=?", id)?.status === "stopped";
    if (stopped) return;
    const ok = code === 0;
    run("UPDATE runs SET status=? WHERE id=?", ok ? "done" : "failed", id);
    try {
      const agentCtx: Ctx = { user: ctx.user, source: "agent" };
      // failures reach the inbox too
      if (!ok) return void call(agentCtx, "add_comment", { issue_id: issue.id, body: `${agent} (${a.model}) could not finish:\n${output.slice(-800)}` });
      if (planning) {
        const items = planned(output);
        for (const item of items) call(agentCtx, "create_issue", { project_id: issue.project_id, status: "backlog", ...item });
        call(agentCtx, "add_comment", { issue_id: issue.id, body: items.length ? `Added ${items.length} items to the backlog:\n${items.map((x) => `- ${x.type}: ${x.title}`).join("\n")}` : `No plan items found in the reply:\n${output.slice(-800)}` });
        return void call(agentCtx, "update_issue", { id: issue.id, status: items.length ? "done" : "in_review" });
      }
      call(agentCtx, "add_comment", { issue_id: issue.id, body: `${agent} (${a.model}) worked on this:\n${output.slice(-1500)}` });
      // a person checks the change before it counts as done
      // the agent may already have moved it
      if ((call(agentCtx, "get_issue", { id: issue.id }) as any).status === "in_progress") call(agentCtx, "update_issue", { id: issue.id, status: "in_review" });
    } catch (e) {
      console.error(e);
    }
  };
  child.on("error", (e) => { add(`Could not start ${agent}: ${e.message}`); finish(1); });
  child.on("close", finish);
  return { id };
}

export const agentActions: Record<string, (ctx: Ctx, a: Record<string, any>) => unknown> = {
  agent_models: async (ctx) => (hostOnly(ctx), models()),
  start_run: startRun,
  agent_chat: agentChat,
  chat_progress: (ctx, a) => progress.get(`${ctx.user.id}:${String(a.key ?? "").slice(0, 40)}`) ?? [],
  // an agent reads the folder and fills the backlog
  plan_project: async (ctx, a) => {
    linkedFolder(ctx, a.project_id);
    const goal = String(a.goal ?? "").trim().slice(0, 2000);
    const made = call(ctx, "create_issue", { project_id: a.project_id, title: `Plan: ${goal.split("\n")[0].slice(0, 80) || "next work"}`, description: goal, status: "todo" }) as any;
    await startRun(ctx, { issue_id: made.id, agent: a.agent, model: a.model, plan: true });
    return made;
  },
  list_runs: (ctx, a) => {
    hostOnly(ctx);
    call(ctx, "get_issue", { id: a.issue_id });
    return all("SELECT id, agent, model, status, output, created, branch FROM runs WHERE issue_id=? ORDER BY id DESC LIMIT 5", Number(a.issue_id))
      .map((r: any) => (r.status === "running" && !live.has(r.id) ? { ...r, status: "failed" } : r));
  },
  stop_run: (ctx, a) => {
    hostOnly(ctx);
    const child = live.get(Number(a.id));
    run("UPDATE runs SET status='stopped' WHERE id=? AND status='running'", Number(a.id));
    if (child) stop(child);
    return { ok: true };
  },
  // folder chooser: the browser cannot give real paths, so the server lists directories
  browse_folders: (ctx, a) => {
    hostOnly(ctx);
    const current = a.path ? path.resolve(String(a.path)) : os.homedir();
    let folders: string[] = [];
    try {
      folders = readdirSync(current, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !e.name.startsWith("$") && e.name !== "node_modules")
        .map((e) => e.name).sort((x, y) => x.localeCompare(y));
    } catch {
      throw new AppError("Cannot open that folder");
    }
    const drives = process.platform === "win32" ? [..."CDEFGH"].map((d) => `${d}:\\`).filter((d) => existsSync(d)) : ["/"];
    return { path: current, parent: path.dirname(current), folders: folders.map((name) => ({ name, path: path.join(current, name) })), drives };
  },
};
