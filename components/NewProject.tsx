"use client";
import { useState } from "react";
import { CATEGORY, ICONS, PRIORITY, PROJECT_STATUS, type Ctx } from "./api";
import { FolderField } from "./FolderField";

// what changes with the category: the words, and which fields make sense
const FORM: Record<string, { title: string; name: string; summary: string; description: string; icon: string }> = {
  saas: { title: "New software project", name: "Project name (optional, uses the folder name)", summary: "Short summary", description: "Description, goals, plan...", icon: "" },
  youtube: { title: "New YouTube channel", name: "Channel name", summary: "What is the channel about?", description: "Channel goals, content pillars, style...", icon: "🎬" },
  planning: { title: "New plan", name: "Plan name", summary: "Short summary", description: "Goal and the steps you have in mind...", icon: "🧠" },
};

/** Field names match create_project. */
export function NewProject({ ctx, create, cancel }: { ctx: Ctx; create: (data: Record<string, string>) => void; cancel: () => void }) {
  const [category, setCategory] = useState("saas");
  const [picked, setIcon] = useState<string | null>(null);
  const form = FORM[category];
  const icon = picked ?? form.icon;
  const channel = category === "youtube", software = category === "saas";
  const many = (name: string, label: string, options: [number, string][]) =>
    options.length > 0 && (
      <fieldset className="rounded-md border border-line p-2">
        <legend className="px-1 text-xs text-mut">{label}</legend>
        <div className="flex max-h-24 flex-wrap gap-x-4 gap-y-1 overflow-y-auto">
          {options.map(([id, text]) => <label key={id} className="flex items-center gap-1.5"><input type="checkbox" name={name} value={id} />{text}</label>)}
        </div>
      </fieldset>
    );
  const field = (label: string, control: React.ReactNode) => <label className="block text-xs text-mut">{label}<span className="mt-1 block text-fg">{control}</span></label>;

  return (
    <form role="dialog" aria-label="New project" className="max-h-[85vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-xl border border-line bg-panel p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const values = new FormData(e.currentTarget);
        const data = Object.fromEntries(values) as Record<string, string>;
        data.icon = icon;
        data.member_ids = values.getAll("member_ids").join(",");
        if (software) data.depends = values.getAll("depends").join(",");
        create(data);
      }}>
      <h2 className="text-base font-semibold">{form.title}</h2>
      <div role="radiogroup" aria-label="Category" className="grid grid-cols-3 gap-2">
        {Object.entries(CATEGORY).map(([v, l]) => (
          <button type="button" key={v} role="radio" aria-checked={category === v} onClick={() => setCategory(v)}
            className="cursor-pointer rounded-lg border border-line py-2 font-medium text-mut aria-checked:border-accent aria-checked:bg-hover aria-checked:text-fg">{l}</button>
        ))}
      </div>
      <input type="hidden" name="category" value={category} />
      <div role="radiogroup" aria-label="Icon" className="flex flex-wrap gap-1">
        {ICONS.map((i) => (
          <button type="button" key={i} role="radio" aria-checked={icon === i} onClick={() => setIcon(i)}
            className="grid size-8 cursor-pointer place-items-center rounded-md border border-line text-base aria-checked:border-accent aria-checked:bg-hover">{i || "▢"}</button>
        ))}
      </div>
      <input key={`name-${category}`} name="name" required={!software} className="input text-base" placeholder={form.name} aria-label={form.name} />
      <input name="summary" className="input" placeholder={form.summary} aria-label="Summary" />
      <FolderField />
      {channel && (
        <div className="grid gap-3 md:grid-cols-2">
          {field("Channel link", <input name="channel_url" type="url" className="input" placeholder="https://youtube.com/@yourchannel" />)}
          {field("Niche", <input name="niche" className="input" placeholder="Tech, gaming, cooking..." />)}
          {field("Audience", <input name="audience" className="input" placeholder="Who watches?" />)}
          {field("Upload schedule", <input name="cadence" className="input" placeholder="2 videos + 5 Shorts a week" />)}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {field("Status", <select name="status" className="input" defaultValue="planned">{Object.entries(PROJECT_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
        {field("Priority", <select name="priority" className="input">{PRIORITY.map((l, i) => <option key={l} value={i}>{l}</option>)}</select>)}
        {field(channel ? "Channel lead" : "Lead", <select name="lead_id" className="input"><option value="">No lead</option>{ctx.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>)}
        {field("Start date", <input type="date" name="start" className="input" />)}
        {!channel && field("Target date", <input type="date" name="target" className="input" />)}
      </div>
      {software && <input name="labels" className="input" placeholder="Labels, separated by commas" aria-label="Labels" />}
      {many("member_ids", channel ? "Team" : "Members", ctx.members.map((m) => [m.id, m.name]))}
      {software && many("depends", "Depends on", ctx.projects.map((p) => [p.id, p.name]))}
      <textarea name="description" className="input min-h-24" placeholder={form.description} aria-label="Description" />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn2" onClick={cancel}>Cancel</button>
        <button className="btn">{channel ? "Create channel" : "Create project"}</button>
      </div>
    </form>
  );
}
