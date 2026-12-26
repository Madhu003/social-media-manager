export const PLATFORMS = ["instagram", "twitter", "linkedin"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram",
  twitter: "X / Twitter",
  linkedin: "LinkedIn",
};

/** Practical caption limits per platform. */
export const CAPTION_LIMITS: Record<Platform, number> = {
  instagram: 2200,
  twitter: 280,
  linkedin: 3000,
};

export type MediaKind = "image" | "video";

export type PostStatus =
  | "draft"
  | "scheduled"
  | "queued"
  | "publishing"
  | "published"
  | "partial"
  | "failed";

export type TargetStatus = "pending" | "publishing" | "published" | "failed";

export interface MediaRow {
  id: string;
  kind: MediaKind;
  mime: string;
  filename: string;
  size: number;
  storage: "local" | "blob";
  location: string;
  source: "upload" | "ai";
  prompt: string | null;
  created_at: string;
}

export interface PostRow {
  id: string;
  caption: string;
  media_id: string | null;
  status: PostStatus;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Metrics {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  impressions: number | null;
  reach: number | null;
  saves: number | null;
  views: number | null;
}

export interface TargetRow extends Metrics {
  id: string;
  post_id: string;
  platform: Platform;
  caption: string | null;
  status: TargetStatus;
  external_id: string | null;
  permalink: string | null;
  error: string | null;
  published_at: string | null;
  metrics_updated_at: string | null;
  sync_error: string | null;
}

export interface CommentRow {
  id: string;
  target_id: string;
  platform: Platform;
  external_id: string;
  author: string | null;
  text: string;
  like_count: number | null;
  created_at: string | null;
  fetched_at: string;
}

export interface ActivityRow {
  id: number;
  post_id: string | null;
  platform: Platform | null;
  level: "info" | "success" | "error";
  message: string;
  created_at: string;
}

export interface SnapshotRow extends Metrics {
  id: number;
  target_id: string;
  captured_at: string;
}

export interface PostWithDetails extends PostRow {
  media: MediaRow | null;
  targets: TargetRow[];
}

export const METRIC_KEYS = [
  "likes",
  "comments",
  "shares",
  "impressions",
  "reach",
  "saves",
  "views",
] as const satisfies readonly (keyof Metrics)[];
