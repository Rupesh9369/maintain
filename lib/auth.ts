import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { get, run, tx } from "./db.ts";

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type User = { id: number; email: string; name: string; onboarded: number };
const FIELDS = "u.id, u.email, u.name, u.onboarded";
const SESSION_DAYS = 30;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function hashPass(pass: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(pass, salt, 64).toString("hex")}`;
}

export function newSession(userId: number) {
  const token = randomBytes(32).toString("hex");
  run("DELETE FROM sessions WHERE expires < ?", Date.now());
  run("INSERT INTO sessions VALUES(?,?,?)", sha(token), userId, Date.now() + SESSION_DAYS * 864e5);
  return { token, maxAge: SESSION_DAYS * 86400 };
}

export function signup(email: unknown, pass: unknown, name: unknown) {
  const e = String(email ?? "").trim().toLowerCase();
  const n = String(name ?? "").trim();
  const p = String(pass ?? "");
  if (!/^\S+@\S+\.\S+$/.test(e)) throw new AppError("Enter a valid email");
  if (p.length < 8) throw new AppError("Password needs at least 8 characters");
  if (!n) throw new AppError("Enter your name");
  return tx(() => {
    // while the app is open to the network (start-phone), only the machine owner's first account can be made
    if (process.env.LAN && get("SELECT 1 FROM users")) throw new AppError("New accounts are off while the app is shared on the network", 403);
    if (get("SELECT 1 FROM users WHERE email=?", e)) throw new AppError("Email already registered");
    return Number(run("INSERT INTO users(email,name,pass) VALUES(?,?,?)", e, n, hashPass(p)).lastInsertRowid);
  });
}

// ponytail: in-memory login throttle, resets on restart; use a shared store if hosted on several servers
const fails = new Map<string, { n: number; until: number }>();

export function login(email: unknown, pass: unknown) {
  const e = String(email ?? "").trim().toLowerCase();
  if (process.env.LAN && e === "demo@maintain.local") throw new AppError("The demo account is off while the app is shared on the network", 403);
  const f = fails.get(e);
  if (f && f.n >= 5 && f.until > Date.now()) throw new AppError("Too many attempts, wait a minute", 429);
  const u = get<{ id: number; pass: string }>("SELECT id, pass FROM users WHERE email=?", e);
  const salt = u?.pass.split(":")[0] ?? "x";
  const given = Buffer.from(hashPass(String(pass ?? ""), salt));
  const real = Buffer.from(u?.pass ?? "");
  if (!u || given.length !== real.length || !timingSafeEqual(given, real)) {
    fails.set(e, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 60_000 });
    throw new AppError("Wrong email or password", 401);
  }
  fails.delete(e);
  return u.id;
}

export const logout = (token: string) => run("DELETE FROM sessions WHERE hash=?", sha(token));

export const userBySession = (token?: string) =>
  token ? get<User>(`SELECT ${FIELDS} FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?`, sha(token), Date.now()) : undefined;

export function userByApiToken(token?: string) {
  if (!token) return undefined;
  // remember that the agent really connected, so the app can stop offering to connect it
  run("UPDATE tokens SET used=CURRENT_TIMESTAMP WHERE hash=? AND used IS NULL", sha(token));
  // `only` is the project a token was made for; a token from Settings has none
  return get<User & { only: number | null }>(`SELECT ${FIELDS}, (SELECT project_id FROM tokens WHERE hash=?) AS only FROM users u WHERE u.token_hash=? OR u.id=(SELECT user_id FROM tokens WHERE hash=?)`, sha(token), sha(token), sha(token));
}

/** An extra token, so connecting one more agent never disconnects the others. */
export function addApiToken(userId: number, projectId: number | null = null) {
  const token = "pm_" + randomBytes(24).toString("hex");
  run("INSERT INTO tokens(hash,user_id,project_id) VALUES(?,?,?)", sha(token), userId, projectId);
  return token;
}

export const dropApiToken = (token: string) => run("DELETE FROM tokens WHERE hash=?", sha(token));

export function revokeApiTokens(userId: number) {
  run("DELETE FROM tokens WHERE user_id=?", userId);
  run("UPDATE users SET token_hash=NULL WHERE id=?", userId);
}

export function newApiToken(userId: number) {
  const token = "pm_" + randomBytes(24).toString("hex");
  run("UPDATE users SET token_hash=? WHERE id=?", sha(token), userId);
  return token;
}

/** Blocks other websites (CSRF, DNS rebinding). Set APP_HOSTS when you publish. */
export function checkOrigin(req: Request, type = "application/json") {
  const hosts = (process.env.APP_HOSTS || "localhost,127.0.0.1").split(",");
  const hostname = (v: string) => v.replace(/:\d+$/, "").toLowerCase();
  const host = req.headers.get("host") ?? "";
  const origin = req.headers.get("origin");
  if (!hosts.includes(hostname(host))) throw new AppError("Host not allowed", 403);
  if (origin && new URL(origin).host !== host) throw new AppError("Origin not allowed", 403);
  // a non-simple content type means another website cannot send this without a preflight
  if (!(req.headers.get("content-type") ?? "").includes(type)) throw new AppError(`Expected ${type}`, 415);
}
