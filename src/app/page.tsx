"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CircleAlert, Settings, SquarePen } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-icon";
import { StatTile } from "@/components/stat-tile";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, fmtDate, fmtNum, fmtRelative } from "@/lib/client";
import { PLATFORM_LABELS, PLATFORMS, type ActivityRow, type Platform } from "@/lib/types";

interface Stats {
  byStatus: Record<string, number>;
  byPlatform: { platform: Platform; posts: number; likes: number; comments: number; shares: number; impressions: number; reach: number; saves: number; views: number }[];
  upcoming: { id: string; caption: string; scheduled_at: string }[];
  connected: Record<Platform, boolean>;
  geminiReady: boolean;
}

export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);

  useEffect(() => {
    api<Stats>("/api/stats").then(setS).catch((e) => toast.error(e.message));
    api<ActivityRow[]>("/api/activity").then(setActivity).catch(() => {});
  }, []);

  const total = (k: "likes" | "comments" | "shares" | "impressions") => s?.byPlatform.reduce((a, r) => a + r[k], 0) ?? 0;
  const postsTotal = s ? Object.values(s.byStatus).reduce((a, b) => a + b, 0) : 0;
  const noneConnected = s && !PLATFORMS.some((p) => s.connected[p]);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Overview of your publishing and engagement"
        actions={
          <Button size="sm" render={<Link href="/compose" />}>
            <SquarePen /> Create post
          </Button>
        }
      />
      <div className="space-y-6 p-4 md:p-6">
        {noneConnected && (
          <Alert>
            <CircleAlert />
            <AlertTitle>Connect a platform to get started</AlertTitle>
            <AlertDescription>Add your Instagram, X or LinkedIn credentials and a Gemini key in Settings.</AlertDescription>
            <AlertAction>
              <Button size="sm" variant="outline" render={<Link href="/settings" />}>
                <Settings /> Settings
              </Button>
            </AlertAction>
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <StatTile label="Total posts" value={fmtNum(postsTotal)} hint={`${s?.byStatus.draft ?? 0} drafts`} />
          <StatTile label="Published" value={fmtNum((s?.byStatus.published ?? 0) + (s?.byStatus.partial ?? 0))} hint={`${s?.byStatus.failed ?? 0} failed`} />
          <StatTile label="Scheduled" value={fmtNum(s?.byStatus.scheduled ?? 0)} />
          <StatTile label="Likes" value={fmtNum(total("likes"))} />
          <StatTile label="Comments" value={fmtNum(total("comments"))} />
          <StatTile label="Impressions" value={fmtNum(total("impressions"))} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Card className="pb-0">
            <CardHeader>
              <CardTitle>By platform</CardTitle>
              <CardDescription>Totals across all published posts (from the last insights sync)</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" render={<Link href="/posts" />}>
                  Bookkeeping <ArrowRight />
                </Button>
              </CardAction>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Platform</TableHead>
                  <TableHead>Connected</TableHead>
                  <TableHead className="text-right">Posts</TableHead>
                  <TableHead className="text-right">Likes</TableHead>
                  <TableHead className="text-right">Comments</TableHead>
                  <TableHead className="text-right">Shares</TableHead>
                  <TableHead className="pr-6 text-right">Impressions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {PLATFORMS.map((p) => {
                  const r = s?.byPlatform.find((x) => x.platform === p);
                  return (
                    <TableRow key={p}>
                      <TableCell className="pl-6">
                        <span className="flex items-center gap-2 font-medium">
                          <PlatformIcon platform={p} /> {PLATFORM_LABELS[p]}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">{s?.connected[p] ? "✓ Yes" : "— No"}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(r?.posts ?? 0)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(r?.likes ?? 0)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(r?.comments ?? 0)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(r?.shares ?? 0)}</TableCell>
                      <TableCell className="pr-6 text-right tabular-nums">{fmtNum(r ? r.impressions || r.views : 0)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-4" /> Up next
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {s?.upcoming.length === 0 && <p className="text-sm text-muted-foreground">Nothing scheduled.</p>}
              {s?.upcoming.map((u) => (
                <Link key={u.id} href={`/posts/${u.id}`} className="block rounded-lg border p-3 hover:bg-muted/50">
                  <p className="line-clamp-2 text-sm">{u.caption || "(media only)"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {fmtDate(u.scheduled_at)} · {fmtRelative(u.scheduled_at)}
                  </p>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {activity.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
            {activity.slice(0, 15).map((a) => (
              <div key={a.id} className="flex items-start gap-3 text-sm">
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${
                    a.level === "error" ? "bg-red-500" : a.level === "success" ? "bg-emerald-500" : "bg-muted-foreground/50"
                  }`}
                />
                <span className="w-24 shrink-0 text-xs text-muted-foreground">{fmtRelative(a.created_at)}</span>
                {a.platform && <PlatformIcon platform={a.platform} className="mt-0.5" />}
                {a.post_id ? (
                  <Link href={`/posts/${a.post_id}`} className="min-w-0 break-words hover:underline">
                    {a.message}
                  </Link>
                ) : (
                  <span className="min-w-0 break-words">{a.message}</span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
