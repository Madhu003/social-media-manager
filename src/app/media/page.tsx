"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { MediaThumb } from "@/components/media-thumb";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, fmtBytes, fmtDate } from "@/lib/client";
import type { MediaRow } from "@/lib/types";

export default function MediaPage() {
  const [items, setItems] = useState<MediaRow[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(() => api<MediaRow[]>("/api/media").then(setItems).catch((e) => toast.error(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function upload(files: FileList) {
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", f);
        await api("/api/media", { method: "POST", body: fd });
      }
      toast.success("Uploaded");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/media/${id}`, { method: "DELETE" });
      setItems((s) => s?.filter((m) => m.id !== id) ?? null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Media library"
        description="Uploaded and AI-generated images and videos"
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
              onChange={(e) => e.target.files && upload(e.target.files)}
            />
            <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="animate-spin" /> : <Upload />} Upload
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 md:p-6 lg:grid-cols-4 2xl:grid-cols-6">
        {!items && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}
        {items?.length === 0 && <p className="col-span-full py-12 text-center text-sm text-muted-foreground">No media yet.</p>}
        {items?.map((m) => (
          <Card key={m.id} size="sm" className="gap-2 overflow-hidden pt-0">
            <MediaThumb media={m} controls={m.kind === "video"} className="aspect-square w-full rounded-none" />
            <CardContent className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="secondary">{m.kind}</Badge>
                {m.source === "ai" && <Badge variant="outline">✨ AI</Badge>}
                <Button variant="ghost" size="icon-sm" className="ml-auto" onClick={() => remove(m.id)} aria-label="Delete">
                  <Trash2 />
                </Button>
              </div>
              <p className="line-clamp-2 text-xs">{m.prompt ?? m.filename}</p>
              <p className="text-[11px] text-muted-foreground">
                {fmtBytes(m.size)} · {fmtDate(m.created_at)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
