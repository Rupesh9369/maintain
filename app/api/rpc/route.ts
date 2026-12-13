import { cookies } from "next/headers";
import { AppError, checkOrigin, login, logout, newSession, signup, userByApiToken } from "@/lib/auth";
import { call, callTool, type Ctx } from "@/lib/core";
import { gitActions } from "@/lib/gitflow";
import { semanticSearch } from "@/lib/semantic";
import { agentActions } from "@/lib/agents";
import { hubActions } from "@/lib/hub";
import { automationActions } from "@/lib/automations";
import { fail, sessionUser } from "@/lib/http";

// only for the logged-in app, never for tokens
const appActions: Record<string, (ctx: Ctx, a: Record<string, any>) => unknown> = {
  ...agentActions, ...hubActions, ...automationActions, ...gitActions,
  semantic_search: (ctx: Ctx, a: Record<string, any>) => semanticSearch(ctx, Number(a.workspace_id), Number(a.project_id) || 0, String(a.query ?? "").slice(0, 500)),
};

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const { action, args = {} } = await req.json();
    const jar = await cookies();

    if (action === "signup" || action === "login") {
      const id = action === "signup" ? signup(args.email, args.password, args.name) : login(args.email, args.password);
      const s = newSession(id);
      jar.set("session", s.token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: s.maxAge, secure: new URL(req.url).protocol === "https:" });
      return Response.json({ ok: true });
    }
    if (action === "logout") {
      logout(jar.get("session")?.value ?? "");
      jar.delete("session");
      return Response.json({ ok: true });
    }

    // REST access for scripts and agents: same actions, Bearer token instead of cookie
    const bearer = req.headers.get("authorization")?.replace(/^Bearer /i, "");
    const user = bearer ? userByApiToken(bearer) : await sessionUser();
    if (action === "me") return Response.json(user ?? null);
    if (!user) throw new AppError("Please log in", 401);
    // tokens get the same short list of tools as MCP; only the app itself can use everything
    const result = bearer ? callTool({ user, source: "agent" }, action, args)
      : await (Object.hasOwn(appActions, action) ? appActions[action]({ user, source: "ui", origin: `http://127.0.0.1:${/:(\d+)$/.exec(req.headers.get("host") ?? "")?.[1] ?? 80}` }, args ?? {}) : call({ user, source: "ui" }, action, args));
    return Response.json(result ?? null);
  } catch (e) {
    return fail(e);
  }
}
