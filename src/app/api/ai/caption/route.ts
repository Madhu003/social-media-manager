import { generateCaption, type CaptionRequest } from "@/lib/ai";
import { errorResponse } from "@/lib/http";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CaptionRequest;
    if (!body.prompt?.trim()) return errorResponse("Describe what the caption should say.");
    return Response.json({ caption: await generateCaption(body) });
  } catch (e) {
    return errorResponse(e);
  }
}
