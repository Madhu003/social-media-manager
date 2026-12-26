import "server-only";
import { logActivity } from "./activity";
import { exec, now, query } from "./db";
import { publicMediaUrl, readMedia } from "./media";
import { adapters } from "./platforms";
import { getPostWithDetails } from "./posts";
import { getSettings, platformConfigured } from "./settings";
import { CAPTION_LIMITS, METRIC_KEYS, PLATFORM_LABELS, type Metrics, type PostRow, type TargetRow } from "./types";

/** Publish all not-yet-published targets of a post. Safe to call concurrently: only one caller wins. */
export async function publishPost(postId: string): Promise<void> {
  const claimed = await exec(
    "UPDATE posts SET status = 'publishing', updated_at = ? WHERE id = ? AND status IN ('draft','scheduled','queued','failed','partial')",
    [now(), postId],
  );
  if (!claimed) return;

  const post = await getPostWithDetails(postId);
  if (!post) return;
  const settings = await getSettings();
  let buffer: Promise<Buffer> | null = null;
  const loadMedia = () => {
    if (!post.media) throw new Error("No media attached");
    buffer ??= readMedia(post.media);
    return buffer;
  };
  const publicUrl = post.media ? publicMediaUrl(post.media, settings) : null;

  await logActivity("info", "Publishing started", { postId });

  await Promise.all(
    post.targets
      .filter((t) => t.status !== "published")
      .map(async (t) => {
        const label = PLATFORM_LABELS[t.platform];
        const caption = (t.caption ?? post.caption).trim();
        try {
          if (!platformConfigured(settings, t.platform)) throw new Error(`${label} is not configured in Settings.`);
          if (caption.length > CAPTION_LIMITS[t.platform]) {
            throw new Error(`Caption is ${caption.length} chars; ${label} allows ${CAPTION_LIMITS[t.platform]}.`);
          }
          const adapter = adapters[t.platform];
          if (adapter.requiresMedia && !post.media) throw new Error(`${label} requires an image or video.`);
          if (!caption && !post.media) throw new Error("Nothing to post.");
          await exec("UPDATE post_targets SET status = 'publishing', error = NULL WHERE id = ?", [t.id]);
          const res = await adapter.publish(settings[t.platform], {
            caption,
            media: post.media,
            loadMedia,
            publicUrl,
          });
          await exec(
            "UPDATE post_targets SET status = 'published', external_id = ?, permalink = ?, published_at = ?, error = NULL WHERE id = ?",
            [res.externalId, res.permalink, now(), t.id],
          );
          await logActivity("success", `Published to ${label}`, { postId, platform: t.platform });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          await exec("UPDATE post_targets SET status = 'failed', error = ? WHERE id = ?", [msg, t.id]);
          await logActivity("error", msg.startsWith(label) || msg.includes(":") ? msg : `${label}: ${msg}`, { postId, platform: t.platform });
        }
      }),
  );

  const targets = await query<TargetRow>("SELECT * FROM post_targets WHERE post_id = ?", [postId]);
  const ok = targets.filter((t) => t.status === "published").length;
  const status = ok === targets.length && ok > 0 ? "published" : ok > 0 ? "partial" : "failed";
  await exec(
    "UPDATE posts SET status = ?, published_at = CASE WHEN ? > 0 THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ? WHERE id = ?",
    [status, ok, now(), now(), postId],
  );
  await logActivity(status === "failed" ? "error" : status === "partial" ? "info" : "success", `Post ${status}`, {
    postId,
  });
}

/** Fetch metrics + comments for one published target and record them. */
export async function syncTarget(t: TargetRow): Promise<void> {
  if (!t.external_id) return;
  const settings = await getSettings();
  const adapter = adapters[t.platform];
  const cfg = settings[t.platform];
  const ts = now();
  const errors: string[] = [];

  let metrics: Partial<Metrics> = {};
  try {
    metrics = await adapter.fetchMetrics(cfg, t.external_id);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }
  const merged = Object.fromEntries(METRIC_KEYS.map((k) => [k, metrics[k] ?? t[k] ?? null])) as unknown as Metrics;
  await exec(
    `UPDATE post_targets SET ${METRIC_KEYS.map((k) => `${k} = ?`).join(", ")}, metrics_updated_at = ?, sync_error = ? WHERE id = ?`,
    [...METRIC_KEYS.map((k) => merged[k]), ts, null, t.id],
  );
  if (Object.keys(metrics).length) {
    await exec(
      `INSERT INTO metric_snapshots (target_id, captured_at, ${METRIC_KEYS.join(", ")}) VALUES (?, ?, ${METRIC_KEYS.map(() => "?").join(", ")})`,
      [t.id, ts, ...METRIC_KEYS.map((k) => merged[k])],
    );
  }

  try {
    const comments = await adapter.fetchComments(cfg, t.external_id);
    for (const c of comments) {
      await exec(
        `INSERT INTO comments (id, target_id, platform, external_id, author, text, like_count, created_at, fetched_at)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET text = excluded.text, like_count = excluded.like_count, fetched_at = excluded.fetched_at`,
        [`${t.platform}:${c.externalId}`, t.id, t.platform, c.externalId, c.author, c.text, c.likeCount, c.createdAt, ts],
      );
    }
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }
  if (errors.length) {
    await exec("UPDATE post_targets SET sync_error = ? WHERE id = ?", [errors.join(" | "), t.id]);
  }
}

export async function syncInsights(postId?: string): Promise<{ synced: number; errors: number }> {
  const targets = await query<TargetRow>(
    `SELECT * FROM post_targets WHERE status = 'published' AND external_id IS NOT NULL ${postId ? "AND post_id = ?" : ""}`,
    postId ? [postId] : [],
  );
  let errors = 0;
  for (const t of targets) {
    await syncTarget(t);
    const fresh = await query<{ sync_error: string | null }>("SELECT sync_error FROM post_targets WHERE id = ?", [t.id]);
    if (fresh[0]?.sync_error) errors++;
  }
  return { synced: targets.length, errors };
}

type G = typeof globalThis & { __smmJobsRunning?: boolean };

/** Publish due scheduled posts, recover stuck ones, refresh stale insights. */
export async function runDueJobs(): Promise<{ published: number; synced: number }> {
  const g = globalThis as G;
  if (g.__smmJobsRunning) return { published: 0, synced: 0 };
  g.__smmJobsRunning = true;
  try {
    // Recover posts stuck in "publishing" (e.g. server restarted mid-publish).
    const stale = new Date(Date.now() - 30 * 60_000).toISOString();
    await exec("UPDATE post_targets SET status = 'failed', error = 'Interrupted while publishing' WHERE status = 'publishing' AND post_id IN (SELECT id FROM posts WHERE status = 'publishing' AND updated_at < ?)", [stale]);
    await exec("UPDATE posts SET status = 'failed', updated_at = ? WHERE status = 'publishing' AND updated_at < ?", [now(), stale]);

    const due = await query<PostRow>(
      "SELECT * FROM posts WHERE status IN ('scheduled','queued') AND (scheduled_at IS NULL OR scheduled_at <= ?) ORDER BY scheduled_at",
      [now()],
    );
    for (const p of due) await publishPost(p.id);

    const settings = await getSettings();
    const cutoff = new Date(Date.now() - settings.general.autoSyncHours * 3600_000).toISOString();
    const staleTargets = await query<TargetRow>(
      "SELECT * FROM post_targets WHERE status = 'published' AND external_id IS NOT NULL AND (metrics_updated_at IS NULL OR metrics_updated_at < ?) LIMIT 25",
      [cutoff],
    );
    for (const t of staleTargets) await syncTarget(t);
    return { published: due.length, synced: staleTargets.length };
  } finally {
    g.__smmJobsRunning = false;
  }
}
