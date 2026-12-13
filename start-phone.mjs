// Opens the app to other devices on your Wi-Fi (run `start-phone.bat`). Only do this on a network you trust:
// it is plain http, so others on the same network could read the traffic.
import { spawn } from "node:child_process";
import os from "node:os";

const addresses = Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === "IPv4" && !n.internal).map((n) => n.address);
console.log("\nOn your phone (same Wi-Fi), open:");
for (const a of addresses) console.log(`  http://${a}:4321`);
console.log("Log in with your account. New accounts cannot be made while this is running.\n");

spawn("npx next start -H 0.0.0.0 -p 4321", {
  stdio: "inherit", shell: true,
  env: { ...process.env, LAN: "1", APP_HOSTS: ["localhost", "127.0.0.1", ...addresses].join(",") },
});
