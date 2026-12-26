import "server-only";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { experimental_getVideoStatus, experimental_startVideo, generateImage, generateText, type JSONValue } from "ai";
import { exec, newId, now, one } from "./db";
import { getMedia, saveMedia } from "./media";
import { getSettings } from "./settings";
import { CAPTION_LIMITS, PLATFORM_LABELS, type MediaRow, type Platform } from "./types";

async function google() {
  const s = await getSettings();
  if (!s.gemini.apiKey) throw new Error("Add your Gemini API key in Settings → Gemini.");
  return { provider: createGoogleGenerativeAI({ apiKey: s.gemini.apiKey }), cfg: s.gemini };
}

export interface CaptionRequest {
  prompt: string;
  platforms: Platform[];
  tone?: string;
  hashtags?: boolean;
  emojis?: boolean;
  current?: string;
}

export async function generateCaption(req: CaptionRequest): Promise<string> {
  const { provider, cfg } = await google();
  const limit = req.platforms.length ? Math.min(...req.platforms.map((p) => CAPTION_LIMITS[p])) : 2200;
  const targets = req.platforms.map((p) => PLATFORM_LABELS[p]).join(", ") || "social media";
  const { text } = await generateText({
    model: provider(cfg.textModel),
    system: [
      "You write social media captions. Output ONLY the caption text: no preamble, no quotes, no markdown.",
      `It will be posted to: ${targets}. It must be at most ${limit} characters.`,
      `Tone: ${req.tone || "engaging and natural"}.`,
      req.hashtags === false ? "Do not use hashtags." : "End with 3-6 relevant hashtags.",
      req.emojis === false ? "Do not use emojis." : "Use emojis sparingly where they fit.",
    ].join("\n"),
    prompt: req.current
      ? `Current caption:\n${req.current}\n\nInstruction: ${req.prompt}`
      : req.prompt,
  });
  return text.trim().replace(/^"|"$/g, "");
}

export async function generateImageMedia(prompt: string, aspectRatio = "1:1"): Promise<MediaRow> {
  const { provider, cfg } = await google();
  const { image } = await generateImage({
    model: provider.image(cfg.imageModel),
    prompt,
    aspectRatio: aspectRatio as `${number}:${number}`,
  });
  return saveMedia({ data: image.uint8Array, mime: image.mediaType || "image/png", source: "ai", prompt });
}

export interface VideoJob {
  id: string;
  status: "running" | "done" | "failed";
  media: MediaRow | null;
  error: string | null;
}

export async function startVideoJob(prompt: string, aspectRatio = "9:16"): Promise<string> {
  const { provider, cfg } = await google();
  const { operation } = await experimental_startVideo({
    model: provider.video(cfg.videoModel),
    prompt,
    aspectRatio: aspectRatio as `${number}:${number}`,
  });
  const id = newId();
  await exec(
    "INSERT INTO ai_jobs (id, kind, prompt, model, status, operation, created_at, updated_at) VALUES (?, 'video', ?, ?, 'running', ?, ?, ?)",
    [id, prompt, cfg.videoModel, JSON.stringify(operation), now(), now()],
  );
  return id;
}

type JobRow = { id: string; prompt: string; model: string; status: VideoJob["status"]; operation: string; media_id: string | null; error: string | null };

export async function pollVideoJob(id: string): Promise<VideoJob> {
  const job = await one<JobRow>("SELECT * FROM ai_jobs WHERE id = ?", [id]);
  if (!job) throw new Error("Job not found");
  const done = async (): Promise<VideoJob> => ({
    id,
    status: job.status,
    media: job.media_id ? await getMedia(job.media_id) : null,
    error: job.error,
  });
  if (job.status !== "running") return done();

  const { provider, cfg } = await google();
  const status = await experimental_getVideoStatus(provider.video(job.model), {
    operation: JSON.parse(job.operation) as JSONValue,
  });
  if (status.status === "pending") return { id, status: "running", media: null, error: null };
  if (status.status === "error") {
    await exec("UPDATE ai_jobs SET status = 'failed', error = ?, updated_at = ? WHERE id = ?", [status.error, now(), id]);
    return { id, status: "failed", media: null, error: status.error };
  }
  const v = status.videos[0];
  if (!v) throw new Error("No video returned");
  let data: Uint8Array;
  if (v.type === "base64") data = Buffer.from(v.data, "base64");
  else if (v.type === "binary") data = v.data;
  else if (v.type === "url") {
    const res = await fetch(v.url, { headers: { "x-goog-api-key": cfg.apiKey } });
    if (!res.ok) throw new Error(`Could not download generated video (${res.status})`);
    data = new Uint8Array(await res.arrayBuffer());
  } else throw new Error("Video was stored remotely and cannot be downloaded");
  const mime = v.mediaType || "video/mp4";
  const media = await saveMedia({ data, mime, source: "ai", prompt: job.prompt });
  await exec("UPDATE ai_jobs SET status = 'done', media_id = ?, updated_at = ? WHERE id = ?", [media.id, now(), id]);
  return { id, status: "done", media, error: null };
}

export async function testGemini(): Promise<string> {
  const { provider, cfg } = await google();
  const { text } = await generateText({ model: provider(cfg.textModel), prompt: "Reply with the single word: OK" });
  return `Gemini responded: ${text.trim().slice(0, 40)} (model ${cfg.textModel})`;
}
