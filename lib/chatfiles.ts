// Which files a chat accepts. "text" travels inside the message; "file" is saved where the agent can open it.
const TEXT = "txt md markdown xml csv tsv json jsonl yaml yml toml ini log html css scss js jsx mjs cjs ts tsx py java c h cpp cs go rs rb php sh ps1 sql srt vtt env.example svg".split(" ");
export const FILES = ["pdf", "png", "jpg", "jpeg", "gif", "webp"];
export const ACCEPT = [...TEXT, ...FILES].map((e) => `.${e}`).join(",");

export function attachKind(name: string): "text" | "file" | null {
  const lower = name.toLowerCase();
  const ext = lower.slice(lower.lastIndexOf(".") + 1);
  if (FILES.includes(ext)) return "file";
  return TEXT.some((t) => lower.endsWith(`.${t}`)) ? "text" : null;
}
