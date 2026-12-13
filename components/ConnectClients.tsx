"use client";
// Ready-to-paste MCP setup for the common AI coding tools.
import { useState } from "react";
import { toast } from "./ui";
import { clients } from "@/lib/clients";

export function ConnectClients({ token }: { token: string }) {
  const [id, setId] = useState("claude-code");
  const all = clients(`${location.origin}/api/mcp`, token || "YOUR_TOKEN");
  const c = all.find((x) => x.id === id)!;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">{all.map((x) => <button key={x.id} className={`chip ${x.id === id ? "chip-on" : ""}`} aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.name}</button>)}</div>
      <p className="text-xs text-mut">{c.where}{token ? "" : " Generate a token above to fill it in."}</p>
      <div className="relative">
        <pre className="overflow-x-auto rounded-lg bg-raised p-3 pr-20 text-xs">{c.text}</pre>
        <button className="chipbtn absolute top-2 right-2" onClick={() => navigator.clipboard.writeText(c.text).then(() => toast("Copied", "success")).catch(() => toast("Select the text and copy it", "failed"))}>Copy</button>
      </div>
    </div>
  );
}
