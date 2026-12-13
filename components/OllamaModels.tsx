"use client";
// Ollama: what is installed, and one click to download more.
import { useEffect, useState } from "react";
import { chat } from "./api";
import { Progress, toast } from "./ui";

// [name, approximate download in GB, what it is for]
const CATALOG: [string, number, string][] = [
  ["llama3.2:1b", 1.3, "Tiny, for very light work"], ["gemma3:1b", 0.8, "Tiny"], ["deepseek-r1:1.5b", 1.1, "Small reasoning"], ["qwen2.5-coder:3b", 1.9, "Small coder"],
  ["llama3.2:3b", 2, "Fast, good for chat"], ["qwen3:4b", 2.6, "Small all-rounder"], ["gemma3:4b", 3.3, "Compact, reads images"], ["phi4-mini:3.8b", 2.5, "Small and clever"],
  ["mistral:7b", 4.4, "Reliable general model"], ["qwen2.5-coder:7b", 4.7, "Writing and explaining code"], ["llava:7b", 4.7, "Looks at pictures"], ["llama3.1:8b", 4.9, "General model"],
  ["qwen3:8b", 5.2, "Strong all-rounder with tool use"], ["deepseek-r1:8b", 5.2, "Step by step reasoning"], ["mistral-nemo:12b", 7.1, "Long context"], ["gemma3:12b", 8.1, "Better writing, reads images"],
  ["llama3.2-vision:11b", 7.9, "Pictures and text"], ["phi4:14b", 9.1, "Strong reasoning for its size"], ["deepseek-r1:14b", 9, "Reasoning"], ["qwen3:14b", 9.3, "Very capable"], ["qwen2.5-coder:14b", 9, "Better coder"],
  ["gpt-oss:20b", 14, "Open model from OpenAI"], ["mistral-small:24b", 14, "Strong general model"], ["gemma3:27b", 17, "Large Gemma"], ["qwen3:30b", 19, "Large, mixture of experts"],
  ["deepseek-r1:32b", 20, "Large reasoning"], ["qwen3:32b", 20, "Large"], ["qwen2.5-coder:32b", 20, "Large coder"], ["mixtral:8x7b", 26, "Mixture of experts"],
  ["llama3.3:70b", 43, "Very large"], ["deepseek-r1:70b", 43, "Very large reasoning"], ["llama3.1:70b", 43, "Very large"], ["gpt-oss:120b", 65, "Needs a workstation"],
];
const GROUPS: [string, (gb: number) => boolean][] = [["Light: any computer (up to 3 GB)", (g) => g < 3], ["Medium: 8 GB memory", (g) => g >= 3 && g < 6.5], ["Large: 16 GB memory", (g) => g >= 6.5 && g < 15], ["Huge: 32 GB memory or more", (g) => g >= 15]];
type Pull = { pct: number; status: string; failed?: boolean };

export function OllamaModels({ changed }: { changed?: () => void }) {
  const [installed, setInstalled] = useState<string[] | null>(null);
  const [problem, setProblem] = useState("");
  const [pulls, setPulls] = useState<Record<string, Pull>>({});
  const [custom, setCustom] = useState("");
  const [query, setQuery] = useState("");
  const load = () => chat.models().then((m: string[]) => { setInstalled(m); setProblem(""); }).catch((e: Error) => { setInstalled([]); setProblem(e.message); });
  useEffect(() => { load(); }, []);

  async function download(model: string) {
    const set = (p: Pull) => setPulls((all) => ({ ...all, [model]: p }));
    set({ pct: 0, status: "Starting..." });
    try {
      const r = await fetch("/api/ollama", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model }) });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.error ?? "Download failed");
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "", pct = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line);
          if (event.error) throw new Error(event.error);
          if (event.total) pct = Math.round(((event.completed ?? 0) / event.total) * 100);
          set({ pct, status: event.status });
        }
      }
      set({ pct: 100, status: "Ready" });
      toast(`${model} is ready`, "success");
      await load();
      changed?.();
    } catch (e) {
      set({ pct: 0, status: (e as Error).message, failed: true });
    }
  }
  const has = (name: string) => installed?.some((m) => m === name || m === `${name}:latest`);

  return (
    <div className="space-y-2">
      {problem && <p className="text-mut">{problem} <a className="text-accent underline" href="https://ollama.com/download" target="_blank" rel="noreferrer">Get Ollama</a>, start it, then <button type="button" className="cursor-pointer underline" onClick={load}>check again</button>.</p>}
      {!!installed?.length && <p className="text-xs text-mut">Installed: {installed.join(", ")}</p>}
      <input className="input" type="search" aria-label="Search models" placeholder={`Search ${CATALOG.length} models...`} value={query} onChange={(e) => setQuery(e.target.value)} />
      {GROUPS.map(([group, fits]) => {
        const rows = CATALOG.filter(([name, gb, about]) => fits(gb) && `${name} ${about}`.toLowerCase().includes(query.toLowerCase()));
        return rows.length > 0 && (
          <section key={group} className="space-y-1.5">
            <h4 className="pt-1 text-[11px] font-medium text-ash">{group}</h4>
            {rows.map(([name, gb, about]) => {
              const pull = pulls[name];
              const busy = pull && !pull.failed && pull.status !== "Ready";
              return (
                <div key={name} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1"><span className="font-medium text-fg">{name}</span> <span className="text-xs text-mut">{gb} GB · {about}</span></span>
                    {has(name) ? <span className="text-xs text-green">✓ Installed</span>
                      : <button type="button" className="chipbtn shrink-0" disabled={busy || !!problem} onClick={() => download(name)}>{busy ? "Downloading..." : "Download"}</button>}
                  </div>
                  {pull && pull.status !== "Ready" && <Progress label={pull.status} value={pull.pct} state={pull.failed ? "failed" : "running"} />}
                </div>
              );
            })}
          </section>
        );
      })}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (custom.trim()) download(custom.trim()); }}>
        <input className="input" aria-label="Other model name" placeholder="Any other model, e.g. phi4-mini" value={custom} onChange={(e) => setCustom(e.target.value)} />
        <button className="btn2 shrink-0" disabled={!!problem || !custom.trim()}>Download</button>
      </form>
    </div>
  );
}
