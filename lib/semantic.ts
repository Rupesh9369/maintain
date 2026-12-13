// Search by meaning. Uses a local Ollama embedding model when there is one, otherwise ranks by words.
import { createHash } from "node:crypto";
import { all, get, run } from "./db.ts";
import { call, type Ctx } from "./core.ts";

const OLLAMA = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
type Entry = { kind: "issue" | "document" | "fact"; id: number; title: string; text: string; project_id: number | null };

const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).map((w) => w.replace(/(ing|ed|es|s)$/u, ""));

/** Rare words count for more, and a match in the title counts double. */
export function rankByWords<T extends { title: string; text: string }>(query: string, entries: T[]) {
  const wanted = [...new Set(words(query))];
  const docs = entries.map((e) => ({ e, title: new Set(words(e.title)), body: words(e.text) }));
  const seen = new Map(wanted.map((w) => [w, docs.filter((d) => d.title.has(w) || d.body.includes(w)).length]));
  return docs
    .map((d) => ({ ...d.e, score: wanted.reduce((n, w) => {
      const hits = d.body.filter((x) => x === w).length + (d.title.has(w) ? 2 : 0);
      return n + (hits / (hits + 1.5)) * Math.log(1 + entries.length / (1 + (seen.get(w) ?? 0)));
    }, 0) }))
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score);
}

async function embed(model: string, input: string[]): Promise<number[][]> {
  const r = await fetch(`${OLLAMA}/api/embed`, { method: "POST", body: JSON.stringify({ model, input }), signal: AbortSignal.timeout(120_000) });
  return (await r.json()).embeddings;
}
const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return dot / Math.sqrt(na * nb || 1);
};

function entries(workspaceId: number, projectId: number): Entry[] {
  const where = projectId ? "AND p.id=?" : "";
  const p = projectId ? [workspaceId, projectId] : [workspaceId];
  return [
    ...all<Entry>(`SELECT 'issue' AS kind, i.id, p.key || '-' || i.num || ' ' || i.title AS title, i.status || '. ' || i.description || ' ' || coalesce((SELECT group_concat(body, ' ') FROM comments c WHERE c.issue_id=i.id), '') AS text, p.id AS project_id
      FROM issues i JOIN projects p ON p.id=i.project_id WHERE p.workspace_id=? ${where} AND i.deleted IS NULL`, ...p),
    ...all<Entry>(`SELECT 'document' AS kind, d.id, d.title, d.body AS text, d.project_id FROM documents d LEFT JOIN projects p ON p.id=d.project_id WHERE d.workspace_id=? ${projectId ? "AND (d.project_id=? OR d.project_id IS NULL)" : ""}`, ...p),
    ...all<Entry>(`SELECT 'fact' AS kind, f.id, f.name AS title, f.kind || ': ' || f.detail AS text, p.id AS project_id FROM facts f JOIN projects p ON p.id=f.project_id WHERE p.workspace_id=? ${where}`, ...p),
  ];
}

export async function semanticSearch(ctx: Ctx, workspaceId: number, projectId: number, query: string) {
  call(ctx, "list_members", { workspace_id: workspaceId }); // membership check
  const all_ = entries(workspaceId, projectId);
  let ranked: (Entry & { score: number })[] | null = null, mode = "words";
  try {
    if (!process.env.NO_TRACKER) {
      const tags = await (await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(2000) })).json();
      const model: string | undefined = tags.models?.map((m: { name: string }) => m.name).find((n: string) => /embed|minilm|bge/i.test(n));
      if (model) {
        const vectors: number[][] = [];
        for (const e of all_) {
          const text = `${e.title}\n${e.text}`.slice(0, 4000);
          const hash = createHash("sha1").update(model + text).digest("hex");
          let row = get<{ vector: string }>("SELECT vector FROM embeddings WHERE hash=?", hash);
          if (!row) {
            row = { vector: JSON.stringify((await embed(model, [text]))[0]) };
            run("INSERT OR REPLACE INTO embeddings(hash,vector) VALUES(?,?)", hash, row.vector);
          }
          vectors.push(JSON.parse(row.vector));
        }
        const [q] = await embed(model, [query]);
        ranked = all_.map((e, i) => ({ ...e, score: cosine(q, vectors[i]) })).sort((a, b) => b.score - a.score);
        mode = model;
      }
    }
  } catch {}
  return { mode, results: (ranked ?? rankByWords(query, all_)).slice(0, 12).map(({ text, ...e }) => ({ ...e, snippet: text.slice(0, 220) })) };
}
