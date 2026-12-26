"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, Pencil, Send, SquarePen } from "lucide-react";
import { toast } from "sonner";
import { MediaThumb } from "@/components/media-thumb";
import { PageHeader } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-icon";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, fmtRelative } from "@/lib/client";
import type { PostWithDetails } from "@/lib/types";

export default function ScheduledPage() {
  const [view, setView] = useState<"scheduled" | "draft">("scheduled");
  const [posts, setPosts] = useState<PostWithDetails[] | null>(null);

  const load = useCallback(() => {
    api<PostWithDetails[]>(`/api/posts?status=${view}`).then(setPosts).catch((e) => toast.error(e.message));
  }, [view]);
  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => {
    const sorted = [...(posts ?? [])].sort((a, b) =>
      (a.scheduled_at ?? a.updated_at).localeCompare(b.scheduled_at ?? b.updated_at),
    );
    const m = new Map<string, PostWithDetails[]>();
    for (const p of sorted) {
      const key =
        view === "scheduled" && p.scheduled_at
          ? new Date(p.scheduled_at).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })
          : "Drafts";
      m.set(key, [...(m.get(key) ?? []), p]);
    }
    return [...m.entries()];
  }, [posts, view]);

  async function publishNow(id: string) {
    try {
      await api(`/api/posts/${id}/publish`, { method: "POST" });
      toast.success("Publishing…");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Scheduled"
        description="Upcoming posts are published automatically at their time"
        actions={
          <Button size="sm" render={<Link href="/compose" />}>
            <SquarePen /> New post
          </Button>
        }
      />
      <div className="space-y-6 p-4 md:p-6">
        <Tabs
          value={view}
          onValueChange={(v) => {
            setPosts(null);
            setView(v as typeof view);
          }}
        >
          <TabsList>
            <TabsTrigger value="scheduled">
              <CalendarClock /> Scheduled
            </TabsTrigger>
            <TabsTrigger value="draft">Drafts</TabsTrigger>
          </TabsList>
        </Tabs>
        {!posts && <Skeleton className="h-24 w-full" />}
        {posts?.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Nothing here yet. <Link href="/compose" className="underline">Create a post</Link>.
            </CardContent>
          </Card>
        )}
        {groups.map(([day, items]) => (
          <section key={day} className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">{day}</h2>
            {items.map((p) => (
              <Card key={p.id} size="sm">
                <CardContent className="flex items-center gap-4">
                  <MediaThumb media={p.media} className="size-14 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <Link href={`/posts/${p.id}`} className="line-clamp-2 text-sm hover:underline">
                      {p.caption || <span className="italic text-muted-foreground">No caption</span>}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <StatusBadge status={p.status} />
                      {p.scheduled_at && (
                        <span>
                          {new Date(p.scheduled_at).toLocaleTimeString(undefined, { timeStyle: "short" })} ·{" "}
                          {fmtRelative(p.scheduled_at)}
                        </span>
                      )}
                      {p.targets.map((t) => (
                        <PlatformIcon key={t.id} platform={t.platform} />
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" render={<Link href={`/posts/${p.id}/edit`} />}>
                      <Pencil /> Edit
                    </Button>
                    <Button size="sm" onClick={() => publishNow(p.id)} disabled={!p.targets.length}>
                      <Send /> Post now
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
