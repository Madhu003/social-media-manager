import { handle } from "@/lib/http";
import { syncInsights } from "@/lib/publisher";

export const maxDuration = 300;

export const POST = handle(async (req: Request) => {
  const body = (await req.json().catch(() => ({}))) as { postId?: string };
  return Response.json(await syncInsights(body.postId));
});
