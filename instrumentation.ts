// Runs once when the server starts, so daily view tracking does not wait for a page visit.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    (await import("./lib/youtube.ts")).startTracker();
    (await import("./lib/automations.ts")).startAutomations();
  }
}
