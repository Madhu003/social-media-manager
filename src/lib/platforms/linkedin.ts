import "server-only";
import type { LinkedInSettings } from "../settings-schema";
import type { Metrics } from "../types";
import { num, sleep, type PlatformAdapter, type RemoteComment } from "./types";

const API = "https://api.linkedin.com/rest";

function headers(cfg: LinkedInSettings, json = true): Record<string, string> {
  return {
    Authorization: `Bearer ${cfg.accessToken}`,
    "LinkedIn-Version": cfg.apiVersion,
    "X-Restli-Protocol-Version": "2.0.0",
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function li(cfg: LinkedInSettings, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API}/${path}`, {
    ...init,
    headers: { ...headers(cfg), ...(init.headers as Record<string, string>) },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let msg = body;
    try {
      msg = (JSON.parse(body) as { message?: string }).message ?? body;
    } catch {}
    throw new Error(`LinkedIn: ${msg || `HTTP ${res.status}`}`);
  }
  return res;
}

const liJson = async <T>(cfg: LinkedInSettings, path: string, init?: RequestInit) =>
  (await (await li(cfg, path, init)).json()) as T;

/** LinkedIn "little text" format: escape reserved chars, keep #hashtags as hashtags. */
export function toLittleText(text: string): string {
  const escape = (s: string) => s.replace(/[\\|{}@[\]()<>*_~#]/g, (c) => `\\${c}`);
  const out: string[] = [];
  let last = 0;
  for (const m of text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    out.push(escape(text.slice(last, m.index)));
    out.push(`{hashtag|\\#|${m[1]}}`);
    last = m.index! + m[0].length;
  }
  out.push(escape(text.slice(last)));
  return out.join("");
}

async function uploadImage(cfg: LinkedInSettings, data: Buffer): Promise<string> {
  const init = await liJson<{ value: { uploadUrl: string; image: string } }>(cfg, "images?action=initializeUpload", {
    method: "POST",
    body: JSON.stringify({ initializeUploadRequest: { owner: cfg.authorUrn } }),
  });
  const up = await fetch(init.value.uploadUrl, {
    method: "PUT",
    headers: { Authorization: `Bearer ${cfg.accessToken}` },
    body: new Uint8Array(data),
  });
  if (!up.ok) throw new Error(`LinkedIn image upload failed (${up.status})`);
  return init.value.image;
}

async function uploadVideo(cfg: LinkedInSettings, data: Buffer): Promise<string> {
  const init = await liJson<{
    value: {
      video: string;
      uploadToken: string;
      uploadInstructions: { uploadUrl: string; firstByte: number; lastByte: number }[];
    };
  }>(cfg, "videos?action=initializeUpload", {
    method: "POST",
    body: JSON.stringify({
      initializeUploadRequest: {
        owner: cfg.authorUrn,
        fileSizeBytes: data.byteLength,
        uploadCaptions: false,
        uploadThumbnail: false,
      },
    }),
  });
  const etags: string[] = [];
  for (const part of init.value.uploadInstructions) {
    const res = await fetch(part.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: new Uint8Array(data.subarray(part.firstByte, part.lastByte + 1)),
    });
    if (!res.ok) throw new Error(`LinkedIn video chunk upload failed (${res.status})`);
    etags.push(res.headers.get("etag") ?? "");
  }
  await li(cfg, "videos?action=finalizeUpload", {
    method: "POST",
    body: JSON.stringify({
      finalizeUploadRequest: {
        video: init.value.video,
        uploadToken: init.value.uploadToken,
        uploadedPartIds: etags,
      },
    }),
  });
  // Wait for processing.
  const deadline = Date.now() + 5 * 60_000;
  for (;;) {
    const v = await liJson<{ status?: string }>(cfg, `videos/${encodeURIComponent(init.value.video)}`);
    if (v.status === "AVAILABLE") break;
    if (v.status === "PROCESSING_FAILED") throw new Error("LinkedIn video processing failed.");
    if (Date.now() > deadline) throw new Error("LinkedIn video processing timed out.");
    await sleep(5000);
  }
  return init.value.video;
}

export const linkedin: PlatformAdapter<LinkedInSettings> = {
  id: "linkedin",
  requiresMedia: false,

  async publish(cfg, { caption, media, loadMedia }) {
    let content: Record<string, unknown> | undefined;
    if (media) {
      const data = await loadMedia();
      const id = media.kind === "image" ? await uploadImage(cfg, data) : await uploadVideo(cfg, data);
      content = { media: { id, ...(media.kind === "video" ? { title: caption.slice(0, 60) } : {}) } };
    }
    const res = await li(cfg, "posts", {
      method: "POST",
      body: JSON.stringify({
        author: cfg.authorUrn,
        commentary: toLittleText(caption),
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        ...(content ? { content } : {}),
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
    });
    const urn = res.headers.get("x-restli-id");
    if (!urn) throw new Error("LinkedIn did not return a post id.");
    return { externalId: urn, permalink: `https://www.linkedin.com/feed/update/${urn}/` };
  },

  async fetchMetrics(cfg, urn) {
    const m: Partial<Metrics> = {};
    const sa = await liJson<{
      likesSummary?: { totalLikes?: number };
      commentsSummary?: { aggregatedTotalComments?: number; totalFirstLevelComments?: number };
    }>(cfg, `socialActions/${encodeURIComponent(urn)}`);
    m.likes = num(sa.likesSummary?.totalLikes);
    m.comments = num(sa.commentsSummary?.aggregatedTotalComments ?? sa.commentsSummary?.totalFirstLevelComments);

    // Organization pages also expose impressions / shares.
    if (cfg.authorUrn.startsWith("urn:li:organization:")) {
      const key = urn.includes(":ugcPost:") ? "ugcPosts" : "shares";
      try {
        const st = await liJson<{
          elements?: { totalShareStatistics?: Record<string, number> }[];
        }>(
          cfg,
          `organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${encodeURIComponent(cfg.authorUrn)}&${key}=List(${encodeURIComponent(urn)})`,
        );
        const t = st.elements?.[0]?.totalShareStatistics;
        if (t) {
          m.impressions = num(t.impressionCount);
          m.reach = num(t.uniqueImpressionsCount);
          m.shares = num(t.shareCount);
          m.likes ??= num(t.likeCount);
          m.comments ??= num(t.commentCount);
        }
      } catch {
        /* needs r_organization_social / rw_organization_admin scope */
      }
    }
    return m;
  },

  async fetchComments(cfg, urn) {
    const res = await liJson<{
      elements?: {
        id?: string;
        $URN?: string;
        actor?: string;
        message?: { text?: string };
        created?: { time?: number };
        likesSummary?: { totalLikes?: number };
      }[];
    }>(cfg, `socialActions/${encodeURIComponent(urn)}/comments?count=50`);
    return (res.elements ?? []).map(
      (c): RemoteComment => ({
        externalId: String(c.id ?? c.$URN),
        author: c.actor ?? null,
        text: c.message?.text ?? "",
        likeCount: num(c.likesSummary?.totalLikes),
        createdAt: c.created?.time ? new Date(c.created.time).toISOString() : null,
      }),
    );
  },

  async test(cfg) {
    const res = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${cfg.accessToken}` },
    });
    if (res.ok) {
      const u = (await res.json()) as { sub: string; name?: string };
      const urn = `urn:li:person:${u.sub}`;
      return {
        ok: true,
        message: `Connected as ${u.name ?? u.sub} (${urn})`,
        suggestions: cfg.authorUrn ? undefined : { authorUrn: urn },
      };
    }
    if (cfg.authorUrn.startsWith("urn:li:organization:")) {
      const id = cfg.authorUrn.split(":").pop();
      const org = await liJson<{ localizedName?: string }>(cfg, `organizations/${id}`);
      return { ok: true, message: `Connected to organization ${org.localizedName ?? id}` };
    }
    throw new Error(`LinkedIn: token rejected (${res.status}). Needs openid + profile + w_member_social scopes.`);
  },
};
