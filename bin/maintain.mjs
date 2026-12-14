#!/usr/bin/env node
// `npx maintain`: keeps a copy of the app and your data in ~/.maintain, builds it once, then starts it.
//   npx maintain [--port 4321] [--app]     --app opens it in its own window like a desktop app
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error("Maintain needs Node 24 or newer: https://nodejs.org");
  process.exit(1);
}
const args = process.argv.slice(2);
const asked = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) || 4321 : 4321;
const free = (p) => new Promise((done) => {
  const probe = net.createServer().once("error", () => done(false)).once("listening", () => probe.close(() => done(true))).listen(p, "127.0.0.1");
});
const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(readFileSync(path.join(source, "package.json"), "utf8"));
const home = process.env.MAINTAIN_HOME || path.join(os.homedir(), ".maintain");
const app = path.join(home, `app-${version}`);
// npm run through npx passes its own settings down (which package to run, and so on); our npm must not see them
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_(config_(package|call)|package_|lifecycle_)/i.test(k)));
const run = (cmd) => {
  if (spawnSync(cmd, { cwd: app, stdio: "inherit", shell: true, env: clean }).status !== 0) process.exit(1);
};

if (!existsSync(path.join(app, ".next", "BUILD_ID"))) {
  console.log("Setting up Maintain (first run only, a few minutes)...");
  mkdirSync(app, { recursive: true });
  const keep = ["app", "components", "lib", "instrumentation.ts", "next.config.mjs", "postcss.config.mjs", "tsconfig.json", "package.json", "package-lock.json"];
  for (const name of keep) if (existsSync(path.join(source, name))) cpSync(path.join(source, name), path.join(app, name), { recursive: true });
  run("npm install --no-audit --no-fund");
  run("npx next build");
}

// another copy of the app may already be on the usual port
let port = asked;
while (port < asked + 20 && !(await free(port))) port++;
if (port !== asked) console.log(`Port ${asked} is in use, so this copy uses ${port}.`);
const url = `http://localhost:${port}`;
const server = spawn(`npx next start -H 127.0.0.1 -p ${port}`, { cwd: app, stdio: "inherit", shell: true, env: { ...clean, MAINTAIN_LOCAL: "1", DATA_DIR: process.env.DATA_DIR || path.join(home, "data") } });
server.on("exit", (code) => process.exit(code ?? 0));

// open the browser once the server answers
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  if (!(await fetch(url).then(() => true, () => false))) continue;
  const window_ = args.includes("--app");
  if (process.platform === "win32") spawn(window_ ? `start msedge --app=${url}` : `start ${url}`, { shell: true });
  else if (process.platform === "darwin") spawn("open", window_ ? ["-na", "Google Chrome", "--args", `--app=${url}`] : [url]);
  else spawn(window_ ? "google-chrome" : "xdg-open", [window_ ? `--app=${url}` : url]).on("error", () => {});
  console.log(`\nMaintain is running at ${url}. Your data is in ${home}. Press Ctrl+C to stop.`);
  break;
}
