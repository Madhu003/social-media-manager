import { pollVideoJob, startVideoJob } from "@/lib/ai";
import { errorResponse } from "@/lib/http";

export const maxDuration = 60;

/** Start a Veo video generation job. */
export async function POST(req: Request) {
  try {
    const { prompt, aspectRatio } = (await req.json()) as { prompt: string; aspectRatio?: string };
    if (!prompt?.trim()) return errorResponse("Describe the video to generate.");
    return Response.json({ jobId: await startVideoJob(prompt, aspectRatio) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Poll a job: ?id=<jobId> */
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return errorResponse("Missing id");
    return Response.json(await pollVideoJob(id));
  } catch (e) {
    return errorResponse(e);
  }
}
