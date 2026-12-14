// MCP over Streamable HTTP, stateless with plain JSON replies (tools only).
import { AppError, checkOrigin, userByApiToken } from "@/lib/auth";
import { CHAT_TOOLS, callTool } from "@/lib/core";
import { FILE_TOOLS, HUB_TOOLS, runTool } from "@/lib/assistant";
import { fail } from "@/lib/http";
import { scopeArgs, scopeResult } from "@/lib/scope";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const user = userByApiToken(req.headers.get("authorization")?.replace(/^Bearer /i, ""));
    if (!user) throw new AppError("Missing or wrong token", 401);
    const { id, method, params } = await req.json();
    if (id === undefined) return new Response(null, { status: 202 });
    const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });

    if (method === "initialize")
      return reply({ protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "project-manager", version: "1.0.0" } });
    if (method === "ping") return reply({});
    if (method === "tools/list") return reply({ tools: [...CHAT_TOOLS, ...FILE_TOOLS, ...HUB_TOOLS] });
    if (method === "tools/call") {
      try {
        const ctx = { user, source: "agent" as const, only: user.only };
        const extra = [...FILE_TOOLS, ...HUB_TOOLS].find((t) => t.name === params?.name);
        const args = scopeArgs(ctx, params?.name, params?.arguments, extra?.inputSchema.properties);
        const out = scopeResult(ctx, params?.name, extra ? await runTool(ctx, params.name, args) : callTool(ctx, params?.name, args));
        return reply({ content: [{ type: "text", text: JSON.stringify(out) }] });
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        return reply({ content: [{ type: "text", text: e.message }], isError: true });
      }
    }
    return Response.json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
  } catch (e) {
    return fail(e);
  }
}
