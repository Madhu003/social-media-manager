import "server-only";
import { TwitterApi, type EUploadMimeType } from "twitter-api-v2";
import type { TwitterSettings } from "../settings-schema";
import { num, type PlatformAdapter, type RemoteComment } from "./types";

function client(cfg: TwitterSettings) {
  return new TwitterApi({
    appKey: cfg.apiKey,
    appSecret: cfg.apiSecret,
    accessToken: cfg.accessToken,
    accessSecret: cfg.accessSecret,
  });
}

function wrap(e: unknown): Error {
  const err = e as { data?: { detail?: string; title?: string; errors?: { message?: string }[] }; message?: string };
  const detail = err.data?.detail ?? err.data?.errors?.[0]?.message ?? err.data?.title ?? err.message;
  return new Error(`X: ${detail ?? "request failed"}`);
}

export const twitter: PlatformAdapter<TwitterSettings> = {
  id: "twitter",
  requiresMedia: false,

  async publish(cfg, { caption, media, loadMedia }) {
    try {
      const c = client(cfg);
      let mediaIds: [string] | undefined;
      if (media) {
        const id = await c.v2.uploadMedia(await loadMedia(), {
          media_type: media.mime as `${EUploadMimeType}`,
          media_category: media.kind === "video" ? "tweet_video" : "tweet_image",
        });
        mediaIds = [id];
      }
      const res = await c.v2.tweet({ text: caption, ...(mediaIds ? { media: { media_ids: mediaIds } } : {}) });
      const id = res.data.id;
      return { externalId: id, permalink: `https://x.com/i/web/status/${id}` };
    } catch (e) {
      throw wrap(e);
    }
  },

  async fetchMetrics(cfg, id) {
    try {
      const t = await client(cfg).v2.singleTweet(id, { "tweet.fields": ["public_metrics"] });
      const pm = t.data.public_metrics;
      if (!pm) return {};
      return {
        likes: num(pm.like_count),
        comments: num(pm.reply_count),
        shares: (num(pm.retweet_count) ?? 0) + (num(pm.quote_count) ?? 0),
        impressions: num(pm.impression_count),
        saves: num(pm.bookmark_count),
      };
    } catch (e) {
      throw wrap(e);
    }
  },

  async fetchComments(cfg, id) {
    try {
      const res = await client(cfg).v2.search(`conversation_id:${id}`, {
        "tweet.fields": ["author_id", "created_at", "public_metrics"],
        expansions: ["author_id"],
        "user.fields": ["username"],
        max_results: 50,
      });
      const users = new Map((res.includes?.users ?? []).map((u) => [u.id, u.username]));
      return res.tweets.map(
        (t): RemoteComment => ({
          externalId: t.id,
          author: t.author_id ? `@${users.get(t.author_id) ?? t.author_id}` : null,
          text: t.text,
          likeCount: num(t.public_metrics?.like_count),
          createdAt: t.created_at ?? null,
        }),
      );
    } catch (e) {
      throw wrap(e);
    }
  },

  async test(cfg) {
    try {
      const me = await client(cfg).v2.me();
      return { ok: true, message: `Connected as @${me.data.username}` };
    } catch (e) {
      throw wrap(e);
    }
  },
};
