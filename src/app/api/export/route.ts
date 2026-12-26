import { listPosts } from "@/lib/posts";
import { METRIC_KEYS } from "@/lib/types";

/** CSV export of the bookkeeping ledger: one row per post × platform. */
export async function GET() {
  const posts = await listPosts();
  const header = ["post_id", "post_status", "created_at", "scheduled_at", "published_at", "media_type", "platform", "platform_status", "permalink", "caption", ...METRIC_KEYS, "metrics_updated_at", "error"];
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(",")];
  for (const p of posts) {
    const targets = p.targets.length ? p.targets : [null];
    for (const t of targets) {
      lines.push(
        [p.id, p.status, p.created_at, p.scheduled_at, t?.published_at ?? p.published_at, p.media?.kind ?? "text", t?.platform ?? "", t?.status ?? "", t?.permalink ?? "", t?.caption ?? p.caption, ...METRIC_KEYS.map((k) => t?.[k] ?? ""), t?.metrics_updated_at ?? "", t?.error ?? ""]
          .map(esc)
          .join(","),
      );
    }
  }
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="posts-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
