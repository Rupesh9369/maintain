// Runs a project's AI automations: on a schedule, or when something happens to an issue.
import { all, get, run } from "./db.ts";
import { AppError } from "./auth.ts";
import { call, hostOnly, type Ctx } from "./core.ts";
import { scanAll } from "./gitflow.ts";
import { agentActions } from "./agents.ts";

type Bot = { id: number; project_id: number; user_id: number; name: string; trigger: string; instructions: string; ai: string; model: string; can_edit: number; enabled: number; cursor: string; last_run: string };
type Hit = { id: number; updated: string };

// which issues set each event off
const EVENTS: Record<string, string> = {
  new_bug: "type='bug'", new_security: "type='security'", new_request: "type='request'", new_feature: "type='feature'",
  in_review: "status='in_review'", rejected: "status='canceled'",
};
const EVERY: Record<string, number> = { daily: 86_400_000, weekly: 7 * 86_400_000 };

/** The next issue this automation has not seen, oldest first. */
export const nextIssue = (b: Pick<Bot, "project_id" | "trigger" | "cursor">) =>
  EVENTS[b.trigger]
    ? get<Hit>(`SELECT id, updated FROM issues WHERE project_id=? AND deleted IS NULL AND ${EVENTS[b.trigger]} AND updated>? ORDER BY updated, id LIMIT 1`, b.project_id, b.cursor)
    : undefined;

const busy = ((globalThis as unknown as { _bots?: Set<number> })._bots ??= new Set<number>());
const now = () => get<{ t: string }>("SELECT CURRENT_TIMESTAMP AS t")!.t;

async function execute(ctx: Ctx, bot: Bot, issueId?: number) {
  if (busy.size) throw new AppError("An automation is already running. Try again when it finishes.");
  busy.add(bot.id);
  run("UPDATE ai_automations SET last_run=CURRENT_TIMESTAMP, last_result='Running...' WHERE id=?", bot.id);
  let result: string;
  try {
    const issue = issueId ? (call(ctx, "get_issue", { id: issueId }) as any) : null;
    const content = [
      `Run the automation "${bot.name}" now.`,
      bot.instructions,
      issue && `It was triggered by issue id ${issue.id} ${issue.ref}: ${issue.title} (status ${issue.status}).\n${issue.description}\n${issue.comments.slice(-3).map((c: any) => `Comment: ${c.body.slice(0, 800)}`).join("\n")}`,
      bot.can_edit ? "You may edit project files." : "Do not change any file. Only investigate and report.",
      "Finish with a short report of what you did and what is left.",
    ].filter(Boolean).join("\n\n");
    const reply = (await agentActions.agent_chat(ctx, {
      project_id: bot.project_id, agent: bot.ai, model: bot.model, messages: [{ role: "user", content }], readOnly: !bot.can_edit,
      persona: "You are an automation in this project. Act on your own; nobody is there to answer questions.",
    })) as { reply: string };
    result = reply.reply.slice(0, 4000) || "Finished without a report.";
    if (issue) call({ ...ctx, source: "agent" }, "add_comment", { issue_id: issue.id, body: `Automation "${bot.name}":\n${result}` });
  } catch (e) {
    result = `Failed: ${e instanceof Error ? e.message : "unknown error"}`;
  }
  // what the automation itself changed must not set it off again
  run("UPDATE ai_automations SET last_result=?, cursor=CURRENT_TIMESTAMP WHERE id=?", result, bot.id);
  busy.delete(bot.id);
  return { result };
}

const owner = (userId: number): Ctx => ({ user: get<Ctx["user"]>("SELECT id, name, email FROM users WHERE id=?", userId)!, source: "ui" });

/** One pass: at most one automation runs, so a burst of bugs is handled one after another. */
export async function tick() {
  await scanAll().catch((e) => console.error("commits", e));
  if (busy.size) return;
  for (const bot of all<Bot>("SELECT * FROM ai_automations WHERE enabled=1 ORDER BY last_run")) {
    const issue = nextIssue(bot);
    const due = EVERY[bot.trigger] && (!bot.last_run || Date.parse(`${now()}Z`) - Date.parse(`${bot.last_run}Z`) >= EVERY[bot.trigger]);
    if (!issue && !due) continue;
    // moved on before running, so a crash does not repeat the same issue for ever
    if (issue) run("UPDATE ai_automations SET cursor=? WHERE id=?", issue.updated, bot.id);
    await execute(owner(bot.user_id), bot, issue?.id).catch((e) => console.error("automation", e));
    return;
  }
}

export function startAutomations() {
  const g = globalThis as unknown as { _botTimer?: NodeJS.Timeout };
  g._botTimer ??= setInterval(() => tick().catch((e) => console.error("automations", e)), 30_000);
  g._botTimer.unref?.();
}

export const automationActions: Record<string, (ctx: Ctx, a: Record<string, any>) => unknown> = {
  run_ai_automation: async (ctx, a) => {
    hostOnly(ctx);
    const bot = get<Bot>("SELECT * FROM ai_automations WHERE id=?", Number(a.id));
    if (!bot) throw new AppError("Automation not found", 404);
    call(ctx, "list_ai_automations", { project_id: bot.project_id }); // membership check
    return execute(ctx, bot, nextIssue({ ...bot, cursor: "" })?.id);
  },
};
