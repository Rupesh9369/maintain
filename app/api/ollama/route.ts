// Downloading a model into the local Ollama, with its progress streamed back. Owner of this computer only.
import { AppError, checkOrigin } from "@/lib/auth";
import { hostOnly } from "@/lib/core";
import { fail, sessionUser } from "@/lib/http";

const OLLAMA = process.env.OLLAMA_URL || "http://127.0.0.1:11434";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const user = await sessionUser();
    if (!user) throw new AppError("Please log in", 401);
    hostOnly({ user, source: "ui" });
    const model = String((await req.json()).model ?? "").trim();
    if (!/^[\w][\w.\-/]{0,80}(:[\w.\-]{1,40})?$/.test(model)) throw new AppError("That is not a model name, e.g. llama3.2:3b");
    let r: Response;
    try {
      r = await fetch(`${OLLAMA}/api/pull`, { method: "POST", body: JSON.stringify({ model, stream: true }), signal: req.signal });
    } catch {
      throw new AppError("Cannot reach Ollama. Install it from ollama.com and start it.", 502);
    }
    if (!r.ok || !r.body) throw new AppError((await r.json().catch(() => null))?.error ?? "Ollama could not download it", 502);
    return new Response(r.body, { headers: { "content-type": "application/x-ndjson" } });
  } catch (e) {
    return fail(e);
  }
}
