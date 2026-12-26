import "server-only";
import type { InstagramSettings } from "../settings-schema";
import type { Metrics } from "../types";
import { num, sleep, type PlatformAdapter, type RemoteComment } from "./types";

type Json = Record<string, unknown> & { error?: { message?: string } };

async function graph(
  cfg: InstagramSettings,
  path: string,
  params: Record<string, string> = {},
  method: "GET" | "POST" = "GET",
): Promise<Json> {
  const base = cfg.apiBase.replace(/\/+$/, "");
  const all = new URLSearchParams({ ...params, access_token: cfg.accessToken });
  const res =
    method === "GET"
      ? await fetch(`${base}/${path}?${all}`)
      : await fetch(`${base}/${path}`, { method: "POST", body: all });
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok || json.error) {
    throw new Error(`Instagram: ${json.error?.message ?? `HTTP ${res.status}`}`);
  }
  return json;
}

export const instagram: PlatformAdapter<InstagramSettings> = {
  id: "instagram",
  requiresMedia: true,

  async publish(cfg, { caption, media, publicUrl }) {
    if (!media) throw new Error("Instagram requires an image or a video.");
    if (!publicUrl) {
      throw new Error(
        "Instagram fetches media from a public URL. Set a Public base URL (e.g. an ngrok tunnel) or a Vercel Blob token in Settings → General.",
      );
    }
    const params: Record<string, string> =
      media.kind === "image"
        ? { image_url: publicUrl, caption }
        : { media_type: "REELS", video_url: publicUrl, caption, share_to_feed: "true" };
    const container = await graph(cfg, `${cfg.igUserId}/media`, params, "POST");
    const containerId = String(container.id);

    // Wait for Instagram to finish processing the container.
    const deadline = Date.now() + (media.kind === "video" ? 10 * 60_000 : 2 * 60_000);
    for (;;) {
      const st = await graph(cfg, containerId, { fields: "status_code,status" });
      if (st.status_code === "FINISHED") break;
      if (st.status_code === "ERROR" || st.status_code === "EXPIRED") {
        throw new Error(`Instagram processing failed: ${String(st.status ?? st.status_code)}`);
      }
      if (Date.now() > deadline) throw new Error("Instagram processing timed out.");
      await sleep(media.kind === "video" ? 5000 : 2000);
    }

    const published = await graph(cfg, `${cfg.igUserId}/media_publish`, { creation_id: containerId }, "POST");
    const id = String(published.id);
    const info = await graph(cfg, id, { fields: "permalink" }).catch(() => ({}) as Json);
    return { externalId: id, permalink: (info.permalink as string) ?? null };
  },

  async fetchMetrics(cfg, id) {
    const base = await graph(cfg, id, { fields: "like_count,comments_count" });
    const m: Partial<Metrics> = { likes: num(base.like_count), comments: num(base.comments_count) };
    const tryInsights = async (metric: string) => {
      const res = await graph(cfg, `${id}/insights`, { metric });
      const data = (res.data as Array<{ name: string; values?: { value: unknown }[]; total_value?: { value: unknown } }>) ?? [];
      for (const d of data) {
        const v = num(d.total_value?.value ?? d.values?.[0]?.value);
        if (d.name === "reach") m.reach = v;
        if (d.name === "saved") m.saves = v;
        if (d.name === "shares") m.shares = v;
        if (d.name === "views" || d.name === "plays") m.views = v;
        if (d.name === "impressions") m.impressions = v;
      }
    };
    // Available metrics differ by media type and API version: try richest set first.
    await tryInsights("reach,saved,shares,views").catch(() => tryInsights("reach,saved").catch(() => {}));
    if (m.impressions == null && m.views != null) m.impressions = m.views;
    return m;
  },

  async fetchComments(cfg, id) {
    const res = await graph(cfg, `${id}/comments`, {
      fields: "id,text,username,timestamp,like_count",
      limit: "50",
    });
    const data = (res.data as Array<Record<string, unknown>>) ?? [];
    return data.map(
      (c): RemoteComment => ({
        externalId: String(c.id),
        author: (c.username as string) ?? null,
        text: String(c.text ?? ""),
        likeCount: num(c.like_count),
        createdAt: (c.timestamp as string) ?? null,
      }),
    );
  },

  async test(cfg) {
    const me = await graph(cfg, cfg.igUserId, { fields: "username,followers_count,media_count" });
    return {
      ok: true,
      message: `Connected as @${me.username} (${me.followers_count ?? "?"} followers, ${me.media_count ?? "?"} posts)`,
    };
  },
};
