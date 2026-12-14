// A token copied from one project reaches that project only. Rows are checked where they are loaded (core.ts);
// this covers the arguments and lists that are not tied to a row.
import { AppError } from "./auth.ts";
import { CHAT_TOOLS, type Ctx } from "./core.ts";
import { get } from "./db.ts";

// tools that name no project but are safe once their results are filtered
const NO_PROJECT = ["list_workspaces", "list_projects", "list_members", "list_documents", "stop_timer"];
const workspaceOf = (projectId: number) => get<{ workspace_id: number }>("SELECT workspace_id FROM projects WHERE id=?", projectId)?.workspace_id;

export function scopeArgs(ctx: Ctx, name: string, args: any, extra?: object): any {
  if (!ctx.only) return args;
  const properties: object = extra ?? CHAT_TOOLS.find((t) => t.name === name)?.inputSchema.properties ?? {};
  const out = { ...args };
  const refuse = () => { throw new AppError("This token is for one project. Use a token from Settings for that.", 403); };
  if (/^(create_project|create_workspace|update_workspace|inbox|search|reviews)$/.test(name)) refuse();
  if ("project_id" in properties) out.project_id = ctx.only;
  else if (!["id", "issue_id", "video_id"].some((k) => k in properties) && !NO_PROJECT.includes(name)) refuse();
  if ("workspace_id" in properties && out.workspace_id !== undefined && Number(out.workspace_id) !== workspaceOf(ctx.only)) refuse();
  return out;
}

export function scopeResult(ctx: Ctx, name: string, result: unknown): unknown {
  if (!ctx.only || !Array.isArray(result)) return result;
  if (name === "list_projects") return result.filter((p) => p.id === ctx.only);
  if (name === "list_workspaces") return result.filter((w) => w.id === workspaceOf(ctx.only!));
  if (name === "list_documents") return result.filter((d) => d.project_id === ctx.only);
  return result;
}
