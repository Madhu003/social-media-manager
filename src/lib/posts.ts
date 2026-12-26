import "server-only";
import { exec, newId, now, one, query } from "./db";
import { getMedia } from "./media";
import type { Platform, PostRow, PostStatus, PostWithDetails, TargetRow } from "./types";

export async function getPostWithDetails(id: string): Promise<PostWithDetails | null> {
  const post = await one<PostRow>("SELECT * FROM posts WHERE id = ?", [id]);
  if (!post) return null;
  const [media, targets] = await Promise.all([
    post.media_id ? getMedia(post.media_id) : null,
    query<TargetRow>("SELECT * FROM post_targets WHERE post_id = ? ORDER BY platform", [id]),
  ]);
  return { ...post, media, targets };
}

export async function listPosts(filter: { status?: string; platform?: string; q?: string } = {}) {
  const where: string[] = [];
  const args: string[] = [];
  if (filter.status) {
    where.push("p.status = ?");
    args.push(filter.status);
  }
  if (filter.platform) {
    where.push("EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.platform = ?)");
    args.push(filter.platform);
  }
  if (filter.q) {
    where.push("p.caption LIKE ?");
    args.push(`%${filter.q}%`);
  }
  const posts = await query<PostRow>(
    `SELECT p.* FROM posts p ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY COALESCE(p.published_at, p.scheduled_at, p.created_at) DESC LIMIT 500`,
    args,
  );
  if (!posts.length) return [];
  const ids = posts.map((p) => p.id);
  const ph = ids.map(() => "?").join(",");
  const targets = await query<TargetRow>(`SELECT * FROM post_targets WHERE post_id IN (${ph})`, ids);
  const mediaIds = [...new Set(posts.map((p) => p.media_id).filter(Boolean))] as string[];
  const media = mediaIds.length
    ? await query<import("./types").MediaRow>(
        `SELECT * FROM media WHERE id IN (${mediaIds.map(() => "?").join(",")})`,
        mediaIds,
      )
    : [];
  const mediaById = new Map(media.map((m) => [m.id, m]));
  return posts.map(
    (p): PostWithDetails => ({
      ...p,
      media: p.media_id ? (mediaById.get(p.media_id) ?? null) : null,
      targets: targets.filter((t) => t.post_id === p.id),
    }),
  );
}

export interface CreatePostInput {
  caption: string;
  mediaId: string | null;
  platforms: Platform[];
  overrides?: Partial<Record<Platform, string>>;
  status: Extract<PostStatus, "draft" | "scheduled" | "queued">;
  scheduledAt?: string | null;
}

export async function createPost(input: CreatePostInput): Promise<string> {
  const id = newId();
  const ts = now();
  await exec(
    "INSERT INTO posts (id, caption, media_id, status, scheduled_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?)",
    [id, input.caption, input.mediaId, input.status, input.scheduledAt ?? null, ts, ts],
  );
  await replaceTargets(id, input.platforms, input.overrides);
  return id;
}

export async function replaceTargets(
  postId: string,
  platforms: Platform[],
  overrides: Partial<Record<Platform, string>> = {},
) {
  await exec("DELETE FROM post_targets WHERE post_id = ? AND status != 'published'", [postId]);
  const existing = await query<{ platform: string }>("SELECT platform FROM post_targets WHERE post_id = ?", [postId]);
  const have = new Set(existing.map((e) => e.platform));
  for (const p of platforms) {
    if (have.has(p)) continue;
    const o = overrides[p]?.trim();
    await exec("INSERT INTO post_targets (id, post_id, platform, caption, status) VALUES (?,?,?,?, 'pending')", [
      newId(),
      postId,
      p,
      o ? o : null,
    ]);
  }
}
