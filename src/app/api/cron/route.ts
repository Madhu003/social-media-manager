import { runDueJobs } from "@/lib/publisher";

export const maxDuration = 300;

/** Called by Vercel Cron (or any external scheduler). Protected by CRON_SECRET when set. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await runDueJobs());
}
