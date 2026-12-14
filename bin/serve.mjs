// `npm start` and `npm run dev`: listens on this computer only, which is what makes skipping the login safe.
import { spawn } from "node:child_process";

const mode = process.argv[2] === "dev" ? "dev" : "start";
spawn(`npx next ${mode} -H 127.0.0.1 -p 4321`, { stdio: "inherit", shell: true, env: { ...process.env, MAINTAIN_LOCAL: "1" } })
  .on("exit", (code) => process.exit(code ?? 0));
