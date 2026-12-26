import { query } from "@/lib/db";
import { errorResponse, handle } from "@/lib/http";
import { kindFromMime, saveMedia } from "@/lib/media";
import type { MediaRow } from "@/lib/types";

export const GET = handle(async () =>
  Response.json(await query<MediaRow>("SELECT * FROM media ORDER BY created_at DESC LIMIT 500")),
);

export const POST = handle(async (req: Request) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return errorResponse("No file uploaded");
  if (!kindFromMime(file.type)) return errorResponse("Only image and video files are supported");
  const media = await saveMedia({
    data: new Uint8Array(await file.arrayBuffer()),
    mime: file.type,
    filename: file.name,
    source: "upload",
  });
  return Response.json(media);
});
