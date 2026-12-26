import { query } from "@/lib/db";
import { handle } from "@/lib/http";
import { getSettings, platformReady } from "@/lib/settings";
import { PLATFORMS } from "@/lib/types";

export const GET = handle(async () => {
  const settings = await getSettings();
  const byStatus = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM posts GROUP BY status");
  const byPlatform = await query<{
    platform: string;
    posts: number;
    likes: number;
    comments: number;
    shares: number;
    impressions: number;
    reach: number;
    saves: number;
    views: number;
  }>(
    `SELECT platform, COUNT(*) AS posts,
      COALESCE(SUM(likes),0) AS likes, COALESCE(SUM(comments),0) AS comments, COALESCE(SUM(shares),0) AS shares,
      COALESCE(SUM(impressions),0) AS impressions, COALESCE(SUM(reach),0) AS reach,
      COALESCE(SUM(saves),0) AS saves, COALESCE(SUM(views),0) AS views
     FROM post_targets WHERE status = 'published' GROUP BY platform`,
  );
  const upcoming = await query<{ id: string; caption: string; scheduled_at: string }>(
    "SELECT id, caption, scheduled_at FROM posts WHERE status = 'scheduled' ORDER BY scheduled_at LIMIT 5",
  );
  const daily = await query<{ day: string; n: number }>(
    "SELECT substr(published_at, 1, 10) AS day, COUNT(*) AS n FROM posts WHERE published_at IS NOT NULL AND published_at >= ? GROUP BY day ORDER BY day",
    [new Date(Date.now() - 30 * 86400_000).toISOString()],
  );
  return Response.json({
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    byPlatform,
    upcoming,
    daily,
    connected: Object.fromEntries(PLATFORMS.map((p) => [p, platformReady(settings, p)])),
    geminiReady: Boolean(settings.gemini.apiKey),
  });
});
