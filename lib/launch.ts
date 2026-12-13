// The launch checklist, built from the user's own documents in lib/launch-docs (kept word for word).
// Every numbered point of every document is a "source". Sources that say the same thing are merged into one
// checkbox, and the checkbox keeps the full text of each, so nothing is lost by merging.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const DOCS = path.join(/*turbopackIgnore: true*/ process.cwd(), "lib", "launch-docs");

// short name -> [file without .md, category for points that are not merged]
const FILES: Record<string, [string, string]> = {
  seo: ["10-10-10-seo", "SEO & AI search"],
  bill: ["10-ai-and-cloud-billing-attacks", "AI safety & cost"],
  ux: ["10-ui-ux-design-hacks", "UX & polish"],
  hack: ["14-hacker-attacks-ai-app-audit", "Security"],
  saas: ["16-launch-week-saas-attacks", "Accounts & sign-in"],
  priv: ["16-privacy-and-gdpr-compliance-checklist", "Privacy & legal"],
  set: ["18-security-settings-before-launch", "Accounts & sign-in"],
  trap: ["2-hidden-ai-coding-agent-traps", "Working with AI"],
  adv: ["20-advanced-security-vulnerabilities", "Advanced security"],
  rel: ["20-production-reliability-engineering-checklist", "Reliability"],
  psy: ["20-psychology-principles-for-building-apps", "Product psychology"],
  viral: ["20-viral-launch-scaling-checklist", "Performance & scaling"],
  pre: ["22-pre-launch-production-checklist", "Security"],
  three: ["3-ways-ai-coded-websites-get-hacked", "Security"],
  core: ["5-core-pre-launch-security-checks", "Security"],
  habit: ["5-security-habits-for-ai-builders", "Working with AI"],
  legal: ["6-day-one-legal-traps-before-launch", "Privacy & legal"],
  doors: ["7-open-doors-vibecoded-websites", "Security"],
  costly: ["9-costly-legal-security-mistakes", "Privacy & legal"],
  stress: ["9-real-user-stress-tests-ai-app", "Testing"],
  fail: ["9-real-world-failure-scenarios-to-test", "Testing"],
  fast: ["9-things-to-make-your-app-feel-fast", "Performance & scaling"],
  play: ["ai-app-security-and-performance-playbook", "Working with AI"],
  env: ["env-files-and-api-key-security", "Security"],
  eula: ["eula-and-dmca-policy-before-launch", "Privacy & legal"],
  oauth: ["oauth-redirect-hijack-protection", "Accounts & sign-in"],
  pass: ["password-security-4-levels-hashing", "Accounts & sign-in"],
  rls: ["row-level-security-rls-guide", "Database"],
  polish: ["website-polish-fixes-and-ux-features", "UX & polish"],
};

export const CATEGORIES = ["Security", "Accounts & sign-in", "Database", "Payments", "Advanced security", "AI safety & cost", "Reliability", "Performance & scaling", "Testing", "Privacy & legal", "UX & polish", "SEO & AI search", "Working with AI", "Product psychology"];

// [category, title, the sources that say it]
const MERGED: [string, string, string][] = [
  ["Security", "Keep secret API keys on the server, never in the browser", "hack:3 pre:1 three:1 doors:1 costly:2 env:1 play:1"],
  ["Security", "Block .env, .git and secret files from the web", "pre:6 doors:2"],
  ["Security", "Rotate any key ever committed to Git", "saas:13 hack:13"],
  ["Database", "Turn on Row-Level Security for every table", "saas:3 three:2 doors:5 costly:4 rls:1"],
  ["Security", "Users can only reach their own records (IDOR)", "hack:2 pre:2 three:3 doors:4"],
  ["Security", "Check the admin role on the server", "hack:1 doors:6"],
  ["Security", "Serve everything over HTTPS", "pre:8 doors:7"],
  ["Security", "Escape user content (XSS)", "hack:11 core:3 stress:9"],
  ["Security", "Use parameterized queries (SQL / NoSQL injection)", "hack:14 core:1"],
  ["Security", "Validate uploads: size, type and content", "hack:12 pre:20 rel:15 set:8 core:5 saas:12"],
  ["Security", "Keep storage private and use signed URLs", "saas:4 set:7"],
  ["Security", "Redirect only to your own domain", "set:5 oauth:2"],
  ["Security", "Keep dependencies updated and watched", "set:14 core:2 habit:5"],
  ["Payments", "Take prices from the server, never the browser", "hack:4 pre:3"],
  ["Payments", "Verify payment webhook signatures", "hack:6 saas:16"],
  ["Payments", "Prevent double payments", "rel:10 stress:4"],
  ["Accounts & sign-in", "Require strong passwords and block leaked ones", "saas:2 set:2 set:3"],
  ["Accounts & sign-in", "Hash passwords with a slow salted hash", "pre:7 pass:1"],
  ["Accounts & sign-in", "Remove test accounts and debug flags", "saas:1 pre:18"],
  ["Accounts & sign-in", "Stop bot sign-ups with CAPTCHA and limits", "saas:10 set:4"],
  ["Accounts & sign-in", "Rate limit sign-in, password reset and public endpoints", "pre:9 rel:1"],
  ["AI safety & cost", "Require login and quotas on AI endpoints", "saas:8 bill:9"],
  ["AI safety & cost", "Per-user API limits and usage quotas", "rel:2 env:2"],
  ["AI safety & cost", "Set spending caps on every provider", "rel:3 viral:1 costly:7"],
  ["AI safety & cost", "Block SMS pumping and limit SMS countries", "viral:16 costly:6"],
  ["Reliability", "Stop duplicate submissions", "ux:1 rel:9 fail:4"],
  ["Reliability", "Handle failed requests and offline with a retry", "rel:7 ux:8 stress:1 fail:1"],
  ["Reliability", "Add error handling and error boundaries", "rel:4 fail:7"],
  ["Reliability", "Set timeouts on slow and external calls", "rel:8 pre:11 fail:2"],
  ["Reliability", "Get uptime and error alerts on your phone", "rel:17 viral:19"],
  ["Performance & scaling", "Paginate every list", "bill:4 rel:13 viral:7 pre:15"],
  ["Performance & scaling", "Index the columns you search", "rel:12 viral:6"],
  ["Performance & scaling", "Optimize queries and remove N+1", "rel:11 viral:8"],
  ["Performance & scaling", "Cache repeated requests and public pages", "rel:16 viral:9"],
  ["Performance & scaling", "Compress images and files", "pre:14 viral:10 fast:6 polish:9 rel:14"],
  ["Performance & scaling", "Show skeletons and loading states", "pre:13 fast:1 polish:u4 rel:5"],
  ["Performance & scaling", "Move slow work to a background queue", "pre:16 viral:12"],
  ["Testing", "Load test with many users at once", "rel:19 viral:18"],
  ["Working with AI", "Red-team your app before launch", "habit:3 play:2"],
  ["Working with AI", "Replace endless polling with real-time events", "trap:1 play:4"],
  ["Privacy & legal", "Publish a clear Privacy Policy", "priv:6 costly:1"],
  ["Privacy & legal", "Age gate and parental consent for children", "priv:8 legal:3 costly:5"],
  ["Privacy & legal", "Cookie banner: rejecting as easy as accepting", "priv:2 polish:u6"],
  ["Privacy & legal", "DMCA policy and registered agent", "legal:4 eula:2"],
  ["UX & polish", "Make every page mobile friendly with 44px tap targets", "ux:2 polish:19"],
  ["UX & polish", "Dark mode without a flash", "ux:3 polish:u2"],
  ["UX & polish", "Sticky header that does not hide anchors", "ux:6 polish:u5"],
  ["UX & polish", "Show clear error messages and form errors", "polish:12 polish:u19"],
  ["UX & polish", "Show success messages and states", "polish:11 polish:u20"],
  ["UX & polish", "Accessible mobile menu", "polish:2 polish:u10"],
  ["SEO & AI search", "Give every page its own title", "polish:4"],
  ["SEO & AI search", "Add meta descriptions", "polish:5"],
  ["SEO & AI search", "Add an Open Graph image", "ux:10"],
];

export type Source = { ref: string; file: string; title: string; text: string };
export type Item = { key: string; category: string; title: string; sources: Source[] };

const clean = (title: string) => title.replace(/\*\*/g, "").replace(/`/g, "").trim();

/** The numbered points of one document, each with its own full text. */
export function points(short: string, md: string): Source[] {
  const file = `${FILES[short][0]}.md`;
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const make = (n: string, title: string, text: string[]) => ({ ref: `${short}:${n}`, file, title: clean(title), text: text.join("\n").replace(/\n+---\s*$/, "").trim() });
  // one long explanation, not a list
  if (short === "pass") return [make("1", lines[0].replace(/^#\s*/, ""), lines.slice(1))];

  // lists written as "1. **Title**"; everything else uses "## 1. Title" headings
  const listed = short === "polish" || short === "oauth" || short === "rls";
  const start = listed ? /^(\d+)\. \*\*(.+?)\*\*\s*$/ : /^#{2,3} (\d+)\. (.+)$/;
  const out: { n: string; title: string; text: string[] }[] = [];
  let open = false, part = "", inside = short !== "oauth";
  for (const line of lines) {
    if (/^## Part 2/.test(line)) part = "u";
    if (/^## How to Prevent/.test(line)) inside = true;
    const found = inside ? start.exec(line) : null;
    if (found) {
      out.push({ n: part + found[1], title: found[2], text: [] });
      open = true;
    } else if (/^#{1,3} |^---\s*$/.test(line)) open = false;
    else if (open) out[out.length - 1].text.push(line);
  }
  return out.map((p) => make(p.n, p.title, p.text));
}

let cache: Item[] | null = null;

export function checklist(): Item[] {
  if (cache) return cache;
  const all = new Map<string, Source>();
  for (const [short, [file]] of Object.entries(FILES)) for (const s of points(short, readFileSync(path.join(DOCS, `${file}.md`), "utf8"))) all.set(s.ref, s);
  const items: Item[] = [];
  const used = new Set<string>();
  for (const [category, title, refs] of MERGED) {
    const sources = refs.split(" ").map((ref) => {
      const s = all.get(ref);
      if (!s || used.has(ref)) throw new Error(`Launch list: bad source ${ref}`);
      used.add(ref);
      return s;
    });
    items.push({ key: sources[0].ref, category, title, sources });
  }
  for (const s of all.values()) if (!used.has(s.ref)) items.push({ key: s.ref, category: FILES[s.ref.split(":")[0]][1], title: s.title, sources: [s] });
  return (cache = items.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category)));
}

export const docNames = () => readdirSync(DOCS).filter((f) => f.endsWith(".md")).sort();
/** A whole document, including its introduction and copy-paste audit prompts. */
export const readDoc = (name: string) => (docNames().includes(name) ? readFileSync(path.join(DOCS, name), "utf8") : null);
