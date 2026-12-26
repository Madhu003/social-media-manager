import type { MediaRow, Metrics, Platform } from "../types";

export interface PublishInput {
  caption: string;
  media: MediaRow | null;
  /** Lazily loads the media bytes. */
  loadMedia: () => Promise<Buffer>;
  /** Publicly reachable media URL, if one exists. */
  publicUrl: string | null;
}

export interface PublishResult {
  externalId: string;
  permalink: string | null;
}

export interface RemoteComment {
  externalId: string;
  author: string | null;
  text: string;
  likeCount: number | null;
  createdAt: string | null;
}

export interface TestResult {
  ok: boolean;
  message: string;
  /** Values the UI may offer to fill in (e.g. LinkedIn author URN). */
  suggestions?: Record<string, string>;
}

export interface PlatformAdapter<C> {
  id: Platform;
  requiresMedia: boolean;
  publish(cfg: C, input: PublishInput): Promise<PublishResult>;
  fetchMetrics(cfg: C, externalId: string): Promise<Partial<Metrics>>;
  fetchComments(cfg: C, externalId: string): Promise<RemoteComment[]>;
  test(cfg: C): Promise<TestResult>;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}
