import { logActivity } from "@/lib/activity";
import { exec, now, query } from "@/lib/db";
import { errorResponse, handle } from "@/lib/http";
import { validatePostBody, type PostBody } from "@/lib/post-input";
import { getPostWithDetails, replaceTargets } from "@/lib/posts";
import { after } from "next/server";
import { publishPost } from "@/lib/publisher";
import type { ActivityRow, CommentRow, SnapshotRow } from "@/lib/types";

export const maxDuration = 300;

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/posts/[id]">) => {
  const { id } = await ctx.params;
  const post = await getPostWithDetails(id);
  if (!post) return errorResponse("Not found", 404);
  const tIds = post.targets.map((t) => t.id);
  const ph = tIds.map(() => "?").join(",") || "''";
  const [comments, snapshots, activity] = await Promise.all([
    query<CommentRow>(`SELECT * FROM comments WHERE target_id IN (${ph}) ORDER BY created_at DESC`, tIds),
    query<SnapshotRow>(`SELECT * FROM metric_snapshots WHERE target_id IN (${ph}) ORDER BY captured_at`, tIds),
    query<ActivityRow>("SELECT * FROM activity WHERE post_id = ? ORDER BY id DESC LIMIT 100", [id]),
  ]);
  return Response.json({ post, comments, snapshots, activity });
});

/** Edit a post that has not been fully published (draft / scheduled / failed). */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/posts/[id]">) => {
  const { id } = await ctx.params;
  const post = await getPostWithDetails(id);
  if (!post) return errorResponse("Not found", 404);
  if (post.status === "publishing" || post.status === "published") {
    return errorResponse(`A ${post.status} post cannot be edited.`);
  }
  const body = (await req.json()) as PostBody & { cancelSchedule?: boolean };
  if (body.cancelSchedule) {
    await exec("UPDATE posts SET status = 'draft', scheduled_at = NULL, updated_at = ? WHERE id = ?", [now(), id]);
    await logActivity("info", "Schedule cancelled, moved to drafts", { postId: id });
    return Response.json({ ok: true });
  }
  let v;
  try {
    v = await validatePostBody(body);
  } catch (e) {
    return errorResponse(e);
  }
  const status = v.action === "schedule" ? "scheduled" : v.action === "publish" ? "queued" : "draft";
  await exec(
    "UPDATE posts SET caption = ?, media_id = ?, status = ?, scheduled_at = ?, updated_at = ? WHERE id = ?",
    [v.caption, v.media?.id ?? null, status, v.scheduledAt, now(), id],
  );
  await replaceTargets(id, v.platforms, v.overrides);
  await logActivity("info", status === "scheduled" ? `Rescheduled for ${v.scheduledAt}` : `Updated (${status})`, {
    postId: id,
  });
  if (status === "queued") after(() => publishPost(id));
  return Response.json({ id });
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/posts/[id]">) => {
  const { id } = await ctx.params;
  await exec("DELETE FROM posts WHERE id = ?", [id]);
  await exec("DELETE FROM activity WHERE post_id = ?", [id]);
  return Response.json({ ok: true });
});
