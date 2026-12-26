import "server-only";
import { exec, now } from "./db";
import type { ActivityRow, Platform } from "./types";

export async function logActivity(
  level: ActivityRow["level"],
  message: string,
  opts: { postId?: string | null; platform?: Platform | null } = {},
) {
  await exec(
    "INSERT INTO activity (post_id, platform, level, message, created_at) VALUES (?, ?, ?, ?, ?)",
    [opts.postId ?? null, opts.platform ?? null, level, message, now()],
  );
}
