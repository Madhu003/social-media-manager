export async function register() {
  // Local / self-hosted scheduler: check for due posts every minute.
  // On Vercel, /api/cron is triggered by Vercel Cron instead (see vercel.json).
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL || process.env.DISABLE_LOCAL_SCHEDULER) return;
  const { runDueJobs } = await import("./lib/publisher");
  const tick = () => runDueJobs().catch((e) => console.error("[scheduler]", e));
  setTimeout(tick, 5_000);
  setInterval(tick, 60_000);
  console.log("[scheduler] local scheduler running (every 60s)");
}
