"use client";
import { useState } from "react";
import { rpc } from "./api";
import { Icon } from "./ui";

type Listing = { path: string; parent: string; folders: { name: string; path: string }[]; drives: string[] };

/** A required folder input with a chooser. Submits as `folder`. */
export function FolderField({ defaultValue = "" }: { defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [list, setList] = useState<Listing | null>(null);
  const [error, setError] = useState("");
  const browse = (path: string) => rpc<Listing>("browse_folders", { path }).then((l) => { setList(l); setValue(l.path); setError(""); }).catch((e) => setError(e.message));

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <input className="input" name="folder" required value={value} onChange={(e) => setValue(e.target.value)} placeholder="Project folder (required)" aria-label="Project folder" />
        <button type="button" className="btn2 shrink-0" onClick={() => (list ? setList(null) : browse(value))}>{list ? "Use this folder" : "Browse..."}</button>
      </div>
      {error && <p role="alert" className="text-coral">{error}</p>}
      {list && (
        <div className="max-h-52 overflow-y-auto rounded-md border border-line bg-bg p-1">
          <div className="flex flex-wrap gap-1 p-1">
            <button type="button" className="chipbtn" disabled={list.parent === list.path} onClick={() => browse(list.parent)}>↑ Up</button>
            {list.drives.map((d) => <button type="button" key={d} className="chipbtn" onClick={() => browse(d)}>{d}</button>)}
          </div>
          {list.folders.map((f) => (
            <button type="button" key={f.path} className="nav" onClick={() => browse(f.path)}>
              <span className="flex min-w-0 items-center gap-2"><Icon name="box" /><span className="truncate">{f.name}</span></span>
            </button>
          ))}
          {!list.folders.length && <p className="p-2 text-mut">No folders inside.</p>}
        </div>
      )}
    </div>
  );
}
