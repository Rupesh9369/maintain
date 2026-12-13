/** Rows of a CSV file as objects keyed by the header line. Quoted fields may hold commas and new lines. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += c;
  }
  if (cell) rows.at(-1)!.push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return head ? body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), r[i] ?? ""]))) : [];
}

const STATUS: Record<string, string> = { backlog: "backlog", todo: "todo", "in progress": "in_progress", "in review": "in_review", done: "done", canceled: "canceled", cancelled: "canceled", duplicate: "duplicate" };
const PRIORITY: Record<string, number> = { urgent: 1, high: 2, medium: 3, low: 4 };

/** A Linear CSV export as issues this app understands. */
export const fromLinear = (text: string) => parseCsv(text).filter((r) => r.title).map((r) => ({
  title: r.title, description: r.description ?? "", status: STATUS[(r.status ?? "").toLowerCase()] ?? "todo",
  priority: PRIORITY[(r.priority ?? "").toLowerCase()] ?? 0, labels: r.labels ?? "",
}));
