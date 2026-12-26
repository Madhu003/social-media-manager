import { one } from "@/lib/db";
import { errorResponse, handle } from "@/lib/http";
import { deleteMedia, getMedia } from "@/lib/media";

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/media/[id]">) => {
  const { id } = await ctx.params;
  const m = await getMedia(id);
  if (!m) return errorResponse("Not found", 404);
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM posts WHERE media_id = ?", [id]);
  if (used && used.n > 0) return errorResponse("This media is used by a post. Delete the post first.");
  await deleteMedia(m);
  return Response.json({ ok: true });
});
