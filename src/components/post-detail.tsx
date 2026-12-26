"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarX, ExternalLink, Loader2, Pencil, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MediaThumb } from "@/components/media-thumb";
import { PageHeader } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-icon";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, fmtDate, fmtNum, fmtRelative } from "@/lib/client";
import {
  METRIC_KEYS,
  PLATFORM_LABELS,
  type ActivityRow,
  type CommentRow,
  type PostWithDetails,
  type SnapshotRow,
} from "@/lib/types";

interface Detail {
  post: PostWithDetails;
  comments: CommentRow[];
  snapshots: SnapshotRow[];
  activity: ActivityRow[];
}

const METRIC_LABELS: Record<(typeof METRIC_KEYS)[number], string> = {
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  impressions: "Impressions",
  reach: "Reach",
  saves: "Saves",
  views: "Views",
};

export function PostDetail({ id }: { id: string }) {
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(
    () => api<Detail>(`/api/posts/${id}`).then(setD).catch((e) => toast.error(e.message)),
    [id],
  );
  useEffect(() => {
    load();
  }, [load]);

  // Poll while publishing.
  const status = d?.post.status;
  useEffect(() => {
    if (status !== "queued" && status !== "publishing") return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [status, load]);

  async function act(name: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(name);
    try {
      await fn();
      toast.success(ok);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!d)
    return (
      <>
        <PageHeader title="Post" />
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      </>
    );

  const { post } = d;
  const editable = !["published", "publishing", "queued"].includes(post.status);
  const anyLive = post.targets.some((t) => t.status === "published");
  const canPublish = ["draft", "scheduled", "failed", "partial"].includes(post.status) && post.targets.length > 0;
  const commentsByTarget = (tid: string) => d.comments.filter((c) => c.target_id === tid);

  return (
    <>
      <PageHeader
        title="Post details"
        description={`Created ${fmtDate(post.created_at)}`}
        actions={
          <>
            {anyLive && (
              <Button
                variant="outline"
                size="sm"
                disabled={!!busy}
                onClick={() => act("sync", () => api("/api/insights/sync", { method: "POST", json: { postId: id } }), "Insights synced")}
              >
                {busy === "sync" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync insights
              </Button>
            )}
            {post.status === "scheduled" && (
              <Button
                variant="outline"
                size="sm"
                disabled={!!busy}
                onClick={() => act("cancel", () => api(`/api/posts/${id}`, { method: "PATCH", json: { cancelSchedule: true } }), "Moved to drafts")}
              >
                <CalendarX /> Unschedule
              </Button>
            )}
            {editable && (
              <Button variant="outline" size="sm" render={<Link href={`/posts/${id}/edit`} />}>
                <Pencil /> Edit
              </Button>
            )}
            {canPublish && (
              <Button
                size="sm"
                disabled={!!busy}
                onClick={() => act("publish", () => api(`/api/posts/${id}/publish`, { method: "POST" }), "Publishing…")}
              >
                {busy === "publish" ? <Loader2 className="animate-spin" /> : <Send />}
                {post.status === "failed" || post.status === "partial" ? "Retry failed" : "Publish now"}
              </Button>
            )}
            <Button variant="destructive" size="icon-sm" onClick={() => setConfirmDelete(true)} aria-label="Delete">
              <Trash2 />
            </Button>
          </>
        }
      />

      <div className="grid gap-6 p-4 md:p-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StatusBadge status={post.status} />
                {(post.status === "queued" || post.status === "publishing") && <Loader2 className="size-4 animate-spin" />}
              </CardTitle>
              <CardDescription>
                {post.status === "scheduled"
                  ? `Scheduled for ${fmtDate(post.scheduled_at)} (${fmtRelative(post.scheduled_at)})`
                  : post.published_at
                    ? `Published ${fmtDate(post.published_at)}`
                    : `Last updated ${fmtDate(post.updated_at)}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {post.media && <MediaThumb media={post.media} controls className="w-full object-contain" />}
              <p className="text-sm whitespace-pre-wrap">{post.caption || <span className="text-muted-foreground italic">No caption</span>}</p>
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {post.targets.map((t) => (
              <Card key={t.id} size="sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <PlatformIcon platform={t.platform} className="size-5" /> {PLATFORM_LABELS[t.platform]}
                  </CardTitle>
                  <CardAction>
                    <StatusBadge status={t.status} />
                  </CardAction>
                  <CardDescription>
                    {t.published_at ? `Posted ${fmtRelative(t.published_at)}` : "Not posted yet"}
                    {t.metrics_updated_at && ` · synced ${fmtRelative(t.metrics_updated_at)}`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {t.error && (
                    <Alert variant="destructive">
                      <AlertDescription className="text-xs break-words">{t.error}</AlertDescription>
                    </Alert>
                  )}
                  {t.caption && <p className="text-xs text-muted-foreground">Custom caption: {t.caption}</p>}
                  {t.status === "published" && (
                    <>
                      <dl className="grid grid-cols-3 gap-2">
                        {METRIC_KEYS.filter((k) => t[k] != null).map((k) => (
                          <div key={k} className="rounded-md bg-muted/60 p-2">
                            <dt className="text-[11px] text-muted-foreground">{METRIC_LABELS[k]}</dt>
                            <dd className="text-base font-semibold tabular-nums">{fmtNum(t[k])}</dd>
                          </div>
                        ))}
                      </dl>
                      {!t.metrics_updated_at && <p className="text-xs text-muted-foreground">No insights yet — click “Sync insights”.</p>}
                      {t.sync_error && <p className="text-xs break-words text-amber-700 dark:text-amber-400">Sync: {t.sync_error}</p>}
                      {t.permalink && (
                        <Button variant="link" size="sm" className="h-auto px-0" render={<a href={t.permalink} target="_blank" rel="noreferrer" />}>
                          View on {PLATFORM_LABELS[t.platform]} <ExternalLink />
                        </Button>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            ))}
            {!post.targets.length && <p className="text-sm text-muted-foreground">No platforms selected.</p>}
          </div>

          <Tabs defaultValue="comments">
            <TabsList>
              <TabsTrigger value="comments">Comments ({d.comments.length})</TabsTrigger>
              <TabsTrigger value="history">Metrics history</TabsTrigger>
              <TabsTrigger value="activity">Activity log</TabsTrigger>
            </TabsList>

            <TabsContent value="comments" className="pt-3">
              <Card>
                <CardContent className="divide-y">
                  {d.comments.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted-foreground">No comments fetched yet. Sync insights to pull them.</p>
                  )}
                  {post.targets.flatMap((t) =>
                    commentsByTarget(t.id).map((c) => (
                      <div key={c.id} className="flex gap-3 py-3">
                        <PlatformIcon platform={c.platform} className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2 text-xs">
                            <span className="font-medium">{c.author ?? "Unknown"}</span>
                            <span className="text-muted-foreground">{fmtDate(c.created_at)}</span>
                            {c.like_count ? <span className="text-muted-foreground">♥ {c.like_count}</span> : null}
                          </div>
                          <p className="text-sm break-words">{c.text}</p>
                        </div>
                      </div>
                    )),
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="history" className="pt-3">
              <Card className="py-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Captured</TableHead>
                      <TableHead>Platform</TableHead>
                      {METRIC_KEYS.map((k) => (
                        <TableHead key={k} className="text-right">
                          {METRIC_LABELS[k]}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.snapshots.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={9} className="py-6 text-center text-muted-foreground">
                          No snapshots yet. Each insights sync records one.
                        </TableCell>
                      </TableRow>
                    )}
                    {[...d.snapshots].reverse().map((s) => {
                      const t = post.targets.find((x) => x.id === s.target_id);
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="text-xs whitespace-nowrap">{fmtDate(s.captured_at)}</TableCell>
                          <TableCell>{t && <PlatformIcon platform={t.platform} />}</TableCell>
                          {METRIC_KEYS.map((k) => (
                            <TableCell key={k} className="text-right tabular-nums">
                              {fmtNum(s[k])}
                            </TableCell>
                          ))}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            </TabsContent>

            <TabsContent value="activity" className="pt-3">
              <Card>
                <CardContent className="space-y-2">
                  {d.activity.map((a) => (
                    <div key={a.id} className="flex items-start gap-3 text-sm">
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          a.level === "error" ? "bg-red-500" : a.level === "success" ? "bg-emerald-500" : "bg-muted-foreground/50"
                        }`}
                      />
                      <span className="w-40 shrink-0 text-xs text-muted-foreground">{fmtDate(a.created_at)}</span>
                      {a.platform && <PlatformIcon platform={a.platform} className="mt-0.5" />}
                      <span className="break-words">{a.message}</span>
                    </div>
                  ))}
                  {!d.activity.length && <p className="text-sm text-muted-foreground">No activity.</p>}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post record?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes it from bookkeeping here (including metrics history and comments). Posts already live on
              Instagram, X or LinkedIn are <b>not</b> deleted from those platforms.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                try {
                  await api(`/api/posts/${id}`, { method: "DELETE" });
                  toast.success("Deleted");
                  router.push("/posts");
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
