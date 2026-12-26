import { after } from "next/server";
import { exec, now } from "@/lib/db";
import { errorResponse, handle } from "@/lib/http";
import { getPostWithDetails } from "@/lib/posts";
import { publishPost } from "@/lib/publisher";

export const maxDuration = 300;

/** Publish now (also retries failed targets of a partial/failed post). */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/posts/[id]/publish">) => {
  const { id } = await ctx.params;
  const post = await getPostWithDetails(id);
  if (!post) return errorResponse("Not found", 404);
  if (!post.targets.length) return errorResponse("Select at least one platform first.");
  if (post.status === "publishing") return errorResponse("Already publishing.");
  if (post.status === "published") return errorResponse("Already published everywhere.");
  await exec("UPDATE posts SET status = 'queued', updated_at = ? WHERE id = ?", [now(), id]);
  after(() => publishPost(id));
  return Response.json({ ok: true });
});
