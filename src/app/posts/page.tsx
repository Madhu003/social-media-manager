"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Loader2, RefreshCw, Search, SquarePen } from "lucide-react";
import { toast } from "sonner";
import { MediaThumb } from "@/components/media-thumb";
import { PageHeader } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-icon";
import { SimpleSelect } from "@/components/simple-select";
import { StatTile } from "@/components/stat-tile";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, fmtDate, fmtNum } from "@/lib/client";
import { PLATFORM_LABELS, PLATFORMS, type PostWithDetails, type TargetRow } from "@/lib/types";

const sum = (ts: TargetRow[], k: "likes" | "comments" | "shares" | "impressions" | "views" | "reach" | "saves") =>
  ts.reduce((a, t) => a + (t[k] ?? 0), 0);

export default function PostsPage() {
  const router = useRouter();
  const [posts, setPosts] = useState<PostWithDetails[] | null>(null);
  const [status, setStatus] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [q, setQ] = useState("");
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (status !== "all") p.set("status", status);
    if (platform !== "all") p.set("platform", platform);
    if (q.trim()) p.set("q", q.trim());
    api<PostWithDetails[]>(`/api/posts?${p}`).then(setPosts).catch((e) => toast.error(e.message));
  }, [status, platform, q]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function sync() {
    setSyncing(true);
    try {
      const r = await api<{ synced: number; errors: number }>("/api/insights/sync", { method: "POST", json: {} });
      toast.success(`Synced ${r.synced} platform posts${r.errors ? ` (${r.errors} with errors)` : ""}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  const visibleTargets = useMemo(
    () => (posts ?? []).flatMap((p) => p.targets.filter((t) => t.status === "published" && (platform === "all" || t.platform === platform))),
    [posts, platform],
  );

  return (
    <>
      <PageHeader
        title="Bookkeeping"
        description="Every post, where it went, and how it performed"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={sync} disabled={syncing}>
              {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync insights
            </Button>
            <Button variant="outline" size="sm" render={<a href="/api/export" />}>
              <Download /> CSV
            </Button>
            <Button size="sm" render={<Link href="/compose" />}>
              <SquarePen /> New
            </Button>
          </>
        }
      />
      <div className="space-y-6 p-4 md:p-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <StatTile label="Posts" value={fmtNum(posts?.length ?? 0)} hint={`${visibleTargets.length} live platform posts`} />
          <StatTile label="Likes" value={fmtNum(sum(visibleTargets, "likes"))} />
          <StatTile label="Comments" value={fmtNum(sum(visibleTargets, "comments"))} />
          <StatTile label="Shares / reposts" value={fmtNum(sum(visibleTargets, "shares"))} />
          <StatTile label="Impressions" value={fmtNum(sum(visibleTargets, "impressions"))} />
          <StatTile label="Saves / bookmarks" value={fmtNum(sum(visibleTargets, "saves"))} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-xs">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search captions" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <SimpleSelect
            value={status}
            onChange={setStatus}
            className="w-40"
            options={[
              { value: "all", label: "All statuses" },
              ...["published", "partial", "scheduled", "draft", "queued", "publishing", "failed"].map((s) => ({
                value: s,
                label: s[0].toUpperCase() + s.slice(1),
              })),
            ]}
          />
          <SimpleSelect
            value={platform}
            onChange={setPlatform}
            className="w-44"
            options={[{ value: "all", label: "All platforms" }, ...PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] }))]}
          />
        </div>

        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[40%]">Post</TableHead>
                <TableHead>Platforms</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Likes</TableHead>
                <TableHead className="text-right">Comments</TableHead>
                <TableHead className="text-right">Shares</TableHead>
                <TableHead className="text-right">Impr./views</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!posts &&
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8}>
                      <Skeleton className="h-10 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {posts?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                    No posts yet. <Link href="/compose" className="underline">Create one</Link>.
                  </TableCell>
                </TableRow>
              )}
              {posts?.map((p) => {
                const live = p.targets.filter((t) => t.status === "published");
                return (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => router.push(`/posts/${p.id}`)}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <MediaThumb media={p.media} className="size-10 shrink-0" />
                        <span className="line-clamp-2 max-w-md text-sm whitespace-normal">
                          {p.caption || <span className="text-muted-foreground italic">No caption</span>}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1.5">
                        {p.targets.map((t) => (
                          <Tooltip key={t.id}>
                            <TooltipTrigger
                              render={
                                <span className="relative inline-flex">
                                  <PlatformIcon platform={t.platform} />
                                  <span
                                    className={`absolute -right-1 -bottom-1 size-2 rounded-full ring-2 ring-background ${
                                      t.status === "published" ? "bg-emerald-500" : t.status === "failed" ? "bg-red-500" : "bg-muted-foreground/50"
                                    }`}
                                  />
                                </span>
                              }
                            />
                            <TooltipContent>
                              {PLATFORM_LABELS[t.platform]}: {t.status}
                              {t.error ? ` — ${t.error}` : ""}
                            </TooltipContent>
                          </Tooltip>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{live.length ? fmtNum(sum(live, "likes")) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{live.length ? fmtNum(sum(live, "comments")) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{live.length ? fmtNum(sum(live, "shares")) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {live.length ? fmtNum(sum(live, "impressions") || sum(live, "views")) : "—"}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                      {p.status === "scheduled" ? `⏰ ${fmtDate(p.scheduled_at)}` : fmtDate(p.published_at ?? p.created_at)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      </div>
    </>
  );
}
