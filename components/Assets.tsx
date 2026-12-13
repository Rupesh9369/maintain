"use client";
// Everything you need to show the project to others: words, links and pictures.
import { useEffect, useState } from "react";
import { rpc, type Ctx, type Project } from "./api";
import { Icon, Progress, sure, toast, upload } from "./ui";

type File_ = { id: number; name: string; kind: string; caption: string };
type Fact = { id: number; kind: string; name: string; detail: string };
const WORDS: [string, string, boolean?][] = [
  ["Tagline", "One line that says what it is"], ["Short description", "Two or three sentences for directories", true], ["Long description", "The full story, for launch pages", true],
  ["Brand colors", "e.g. #e4f222, #5a52e0"], ["Website", "https://..."], ["Repository", "https://github.com/..."],
];
export const ASSET_SLOTS: [string, string, string][] = [
  ["logo", "Logo", "image/*"], ["icon", "App icon and favicon", "image/*"], ["screenshot", "Screenshots", "image/*"], ["banner", "Banner and cover", "image/*"],
  ["social", "Social share image", "image/*"], ["demo", "Demo video", "video/*"], ["other", "Other", "image/*,video/*,audio/*"],
];
const card = "space-y-3 rounded-2xl border border-line bg-bg p-4";

export function Assets({ ctx, project, ask }: { ctx: Ctx; project: Project; ask: (text: string) => void }) {
  const [files, setFiles] = useState<File_[]>([]);
  const [facts, setFacts] = useState<Fact[]>([]);
  useEffect(() => {
    rpc<File_[]>("list_attachments", { project_id: project.id }).then(setFiles).catch(ctx.fail);
    rpc<Fact[]>("list_facts", { project_id: project.id }).then((all) => setFacts(all.filter((f) => f.kind === "asset"))).catch(ctx.fail);
  }, [project.id, ctx.version]);
  const value = (name: string) => facts.find((f) => f.name === name)?.detail ?? "";
  const save = (name: string, detail: string) => ctx.act("save_fact", { project_id: project.id, kind: "asset", name, detail }).catch(() => {});
  const add = async (slot: string, list: File[]) => {
    for (const f of list) await upload(`/api/upload?project=${project.id}&slot=${slot}&name=${encodeURIComponent(f.name)}`, f).catch(ctx.fail);
    ctx.act("list_workspaces", {}).catch(() => {});
  };
  const ready = WORDS.filter(([n]) => value(n)).length + ASSET_SLOTS.filter(([s]) => s !== "other" && files.some((f) => f.caption === `asset:${s}`)).length;
  const others = facts.filter((f) => !WORDS.some(([n]) => n === f.name));

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">Assets</h2>
        <button className="chipbtn" onClick={() => ask(`Write the launch words for ${project.name}: read the project, then save each with save_fact (kind asset): names "Tagline" (under 80 characters), "Short description", "Long description" and "Brand colors". If the folder has a logo or screenshots, add them with add_attachment and slot logo or screenshot.`)}><Icon name="bolt" />Fill with AI</button>
      </div>
      <Progress label={`${ready} of ${WORDS.length + ASSET_SLOTS.length - 1} ready`} value={ready} max={WORDS.length + ASSET_SLOTS.length - 1} />

      <section className={card}>
        {ASSET_SLOTS.map(([slot, label, accept]) => {
          const mine = files.filter((f) => f.caption === `asset:${slot}`);
          return (
            <div key={slot}>
              <p className="mb-1 text-xs text-mut">{mine.length ? "✓ " : ""}{label}</p>
              <div className="flex flex-wrap gap-2">
                {mine.map((f) => (
                  <span key={f.id} className="group relative">
                    <a href={`/api/media/${f.id}`} target="_blank" rel="noreferrer" title={f.name}>
                      {f.kind === "video" ? <video src={`/api/media/${f.id}`} className="h-24 rounded-md border border-line" muted />
                        : f.kind === "image" ? <img src={`/api/media/${f.id}`} alt={f.name} className="size-24 rounded-md border border-line object-contain" />
                        : <span className="pill">{f.name}</span>}
                    </a>
                    <button type="button" className="iconbtn absolute -top-1 -right-1 size-5 bg-raised opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Remove ${f.name}`} onClick={async () => { if (await sure(`Remove "${f.name}"?`, "Remove")) ctx.act("delete_attachment", { id: f.id }).catch(() => {}); }}><Icon name="close" size={11} /></button>
                  </span>
                ))}
                <label className="grid size-24 cursor-pointer place-items-center rounded-md border border-dashed border-line text-xs text-mut hover:border-smoke">+ Add
                  <input type="file" accept={accept} multiple={slot === "screenshot" || slot === "other"} className="sr-only" onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; add(slot, list); }} />
                </label>
              </div>
            </div>
          );
        })}
      </section>

      <section className={card}>
        {WORDS.map(([name, hint, long]) => (
          <label key={name} className="block text-xs text-mut">
            <span className="flex items-center gap-2">{name}
              {value(name) && <button type="button" className="ml-auto cursor-pointer hover:text-fg" onClick={() => navigator.clipboard.writeText(value(name)).then(() => toast("Copied", "success")).catch(ctx.fail)}>Copy</button>}
            </span>
            {long
              ? <textarea key={value(name)} className="input mt-1 min-h-20 text-sm text-mist" placeholder={hint} defaultValue={value(name)} maxLength={500} onBlur={(e) => { if (e.target.value !== value(name)) save(name, e.target.value); }} />
              : <input key={value(name)} className="input mt-1 text-sm text-mist" placeholder={hint} defaultValue={value(name)} maxLength={500} onBlur={(e) => { if (e.target.value !== value(name)) save(name, e.target.value); }} />}
          </label>
        ))}
        {others.map((f) => (
          <p key={f.id} className="flex gap-2"><b className="text-fg">{f.name}</b><span className="min-w-0 flex-1 wrap-anywhere">{f.detail}</span>
            <button type="button" className="iconbtn size-5" aria-label={`Remove ${f.name}`} onClick={() => ctx.act("delete_fact", { id: f.id }).catch(() => {})}><Icon name="close" /></button>
          </p>
        ))}
      </section>
    </div>
  );
}
