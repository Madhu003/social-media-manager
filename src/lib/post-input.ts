import "server-only";
import { getMedia } from "./media";
import { getSettings, platformReady } from "./settings";
import { CAPTION_LIMITS, PLATFORM_LABELS, PLATFORMS, type Platform } from "./types";

export interface PostBody {
  caption?: string;
  mediaId?: string | null;
  platforms?: string[];
  overrides?: Partial<Record<Platform, string>>;
  action?: "draft" | "schedule" | "publish";
  scheduledAt?: string | null;
}

/** Validate a compose/edit request; throws a user-facing error. */
export async function validatePostBody(body: PostBody) {
  const caption = (body.caption ?? "").trim();
  const platforms = [...new Set(body.platforms ?? [])].filter((p): p is Platform =>
    PLATFORMS.includes(p as Platform),
  );
  const action = body.action ?? "draft";
  const media = body.mediaId ? await getMedia(body.mediaId) : null;
  if (body.mediaId && !media) throw new Error("Selected media no longer exists.");

  let scheduledAt: string | null = null;
  if (action === "schedule") {
    const d = body.scheduledAt ? new Date(body.scheduledAt) : null;
    if (!d || Number.isNaN(d.getTime())) throw new Error("Pick a date and time to schedule.");
    if (d.getTime() < Date.now() - 60_000) throw new Error("The scheduled time is in the past.");
    scheduledAt = d.toISOString();
  }

  if (action !== "draft") {
    if (!platforms.length) throw new Error("Select at least one platform.");
    if (!caption && !media) throw new Error("Add a caption or media.");
    const s = await getSettings();
    for (const p of platforms) {
      const label = PLATFORM_LABELS[p];
      if (!platformReady(s, p)) throw new Error(`${label} is not enabled/configured in Settings.`);
      const text = (body.overrides?.[p]?.trim() || caption);
      if (text.length > CAPTION_LIMITS[p]) {
        throw new Error(`${label} caption is ${text.length} chars (limit ${CAPTION_LIMITS[p]}). Add a shorter override.`);
      }
      if (p === "instagram" && !media) throw new Error("Instagram requires an image or a video.");
    }
  }
  return { caption, platforms, action, media, scheduledAt, overrides: body.overrides ?? {} };
}
