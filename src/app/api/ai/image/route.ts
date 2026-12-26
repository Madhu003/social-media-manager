import { generateImageMedia } from "@/lib/ai";
import { errorResponse } from "@/lib/http";

export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const { prompt, aspectRatio } = (await req.json()) as { prompt: string; aspectRatio?: string };
    if (!prompt?.trim()) return errorResponse("Describe the image to generate.");
    return Response.json(await generateImageMedia(prompt, aspectRatio));
  } catch (e) {
    return errorResponse(e);
  }
}
