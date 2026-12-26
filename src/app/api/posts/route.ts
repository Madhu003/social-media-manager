import { after } from "next/server";
import { logActivity } from "@/lib/activity";
import { errorResponse, handle } from "@/lib/http";
import { validatePostBody, type PostBody } from "@/lib/post-input";
import { createPost, listPosts } from "@/lib/posts";
import { publishPost } from "@/lib/publisher";

export const maxDuration = 300;

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url).searchParams;
  return Response.json(
    await listPosts({
      status: u.get("status") || undefined,
      platform: u.get("platform") || undefined,
      q: u.get("q") || undefined,
    }),
  );
});

export async function POST(req: Request) {
  let v;
  try {
    v = await validatePostBody((await req.json()) as PostBody);
  } catch (e) {
    return errorResponse(e);
  }
  const status = v.action === "schedule" ? "scheduled" : v.action === "publish" ? "queued" : "draft";
  const id = await createPost({
    caption: v.caption,
    mediaId: v.media?.id ?? null,
    platforms: v.platforms,
    overrides: v.overrides,
    status,
    scheduledAt: v.scheduledAt,
  });
  await logActivity(
    "info",
    status === "scheduled" ? `Scheduled for ${v.scheduledAt}` : status === "draft" ? "Draft saved" : "Queued for publishing",
    { postId: id },
  );
  if (status === "queued") after(() => publishPost(id));
  return Response.json({ id });
}
