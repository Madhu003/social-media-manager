"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, FileText, Loader2, Send, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { AiStudio } from "@/components/ai-studio";
import { MediaPicker } from "@/components/media-picker";
import { MediaThumb } from "@/components/media-thumb";
import { PlatformIcon } from "@/components/platform-icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, fmtBytes, toLocalInput } from "@/lib/client";
import { CAPTION_LIMITS, PLATFORM_LABELS, PLATFORMS, type MediaRow, type Platform, type PostWithDetails } from "@/lib/types";
import { cn } from "@/lib/utils";

type Mode = "publish" | "schedule" | "draft";

export function Composer({ postId }: { postId?: string }) {
  const router = useRouter();
  const [caption, setCaption] = useState("");
  const [overrides, setOverrides] = useState<Partial<Record<Platform, string>>>({});
  const [useOverrides, setUseOverrides] = useState(false);
  const [selected, setSelected] = useState<Platform[]>([]);
  const [media, setMedia] = useState<MediaRow | null>(null);
  const [mode, setMode] = useState<Mode>("publish");
  const [when, setWhen] = useState(() => toLocalInput(null));
  const [connected, setConnected] = useState<Record<Platform, boolean> | null>(null);
  const [geminiReady, setGeminiReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loaded, setLoaded] = useState(!postId);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ connected: Record<Platform, boolean>; geminiReady: boolean }>("/api/stats")
      .then((s) => {
        setConnected(s.connected);
        setGeminiReady(s.geminiReady);
        if (!postId) setSelected(PLATFORMS.filter((p) => s.connected[p]));
      })
      .catch((e) => toast.error(e.message));
  }, [postId]);

  useEffect(() => {
    if (!postId) return;
    api<{ post: PostWithDetails }>(`/api/posts/${postId}`)
      .then(({ post }) => {
        setCaption(post.caption);
        setMedia(post.media);
        setSelected(post.targets.filter((t) => t.status !== "published").map((t) => t.platform));
        const o: Partial<Record<Platform, string>> = {};
        for (const t of post.targets) if (t.caption) o[t.platform] = t.caption;
        setOverrides(o);
        setUseOverrides(Object.keys(o).length > 0);
        if (post.scheduled_at) {
          setMode("schedule");
          setWhen(toLocalInput(post.scheduled_at));
        } else setMode("draft");
        setLoaded(true);
      })
      .catch((e) => toast.error(e.message));
  }, [postId]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      setMedia(await api<MediaRow>("/api/media", { method: "POST", body: fd }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  const toggle = (p: Platform, on: boolean) =>
    setSelected((s) => (on ? [...new Set([...s, p])] : s.filter((x) => x !== p)));

  const textFor = (p: Platform) => (useOverrides && overrides[p]?.trim() ? overrides[p]! : caption);
  const problems = selected.flatMap((p) => {
    const out: string[] = [];
    const len = textFor(p).length;
    if (len > CAPTION_LIMITS[p]) out.push(`${PLATFORM_LABELS[p]}: ${len}/${CAPTION_LIMITS[p]} characters`);
    if (p === "instagram" && !media) out.push("Instagram needs an image or video");
    return out;
  });

  async function submit() {
    setSubmitting(true);
    try {
      const body = {
        caption,
        mediaId: media?.id ?? null,
        platforms: selected,
        overrides: useOverrides ? overrides : {},
        action: mode,
        scheduledAt: mode === "schedule" ? new Date(when).toISOString() : null,
      };
      const r = postId
        ? await api<{ id: string }>(`/api/posts/${postId}`, { method: "PATCH", json: body })
        : await api<{ id: string }>("/api/posts", { method: "POST", json: body });
      toast.success(mode === "publish" ? "Publishing…" : mode === "schedule" ? "Post scheduled" : "Draft saved");
      router.push(`/posts/${r.id}`);
    } catch (e) {
      toast.error((e as Error).message);
      setSubmitting(false);
    }
  }

  if (!loaded)
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );

  return (
    <div className="grid gap-6 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Caption</CardTitle>
            <CardDescription>Write it yourself or generate one in the AI studio below.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={7}
              placeholder="What do you want to share?"
            />
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {selected.map((p) => {
                const len = textFor(p).length;
                const over = len > CAPTION_LIMITS[p];
                return (
                  <span key={p} className={cn("flex items-center gap-1", over ? "text-destructive font-medium" : "text-muted-foreground")}>
                    <PlatformIcon platform={p} className="size-3" /> {len}/{CAPTION_LIMITS[p]}
                  </span>
                );
              })}
              <Label className="ml-auto flex items-center gap-2 font-normal">
                <Switch checked={useOverrides} onCheckedChange={setUseOverrides} /> Customize per platform
              </Label>
            </div>
            {useOverrides && (
              <div className="space-y-3 rounded-lg border p-3">
                {selected.map((p) => (
                  <div key={p} className="space-y-1">
                    <Label className="flex items-center gap-2">
                      <PlatformIcon platform={p} /> {PLATFORM_LABELS[p]} caption
                    </Label>
                    <Textarea
                      rows={3}
                      placeholder="Leave empty to use the main caption"
                      value={overrides[p] ?? ""}
                      onChange={(e) => setOverrides((o) => ({ ...o, [p]: e.target.value }))}
                    />
                  </div>
                ))}
                {!selected.length && <p className="text-sm text-muted-foreground">Select platforms first.</p>}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Media</CardTitle>
            <CardDescription>One image or video. Upload, pick from the library, or generate with AI.</CardDescription>
          </CardHeader>
          <CardContent>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
            {media ? (
              <div className="flex flex-col gap-4 sm:flex-row">
                <MediaThumb media={media} controls className="max-h-80 w-full object-contain sm:w-auto sm:max-w-sm" />
                <div className="space-y-2 text-sm">
                  <p className="font-medium">{media.kind === "video" ? "Video" : "Image"} · {fmtBytes(media.size)}</p>
                  {media.prompt && <p className="text-muted-foreground">✨ {media.prompt}</p>}
                  <Button variant="outline" size="sm" onClick={() => setMedia(null)}>
                    <X /> Remove
                  </Button>
                </div>
              </div>
            ) : (
              <div
                className="flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 text-center"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) upload(f);
                }}
              >
                {uploading ? (
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                ) : (
                  <Upload className="size-6 text-muted-foreground" />
                )}
                <p className="text-sm text-muted-foreground">Drag & drop an image or video, or</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    <Upload /> Upload
                  </Button>
                  <MediaPicker onPick={setMedia} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <AiStudio ready={geminiReady} platforms={selected} caption={caption} onCaption={setCaption} onMedia={setMedia} />
      </div>

      <div className="space-y-6 xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Platforms</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {PLATFORMS.map((p) => {
              const ok = connected?.[p];
              return (
                <label
                  key={p}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border p-3",
                    ok ? "cursor-pointer hover:bg-muted/50" : "opacity-60",
                  )}
                >
                  <Checkbox checked={selected.includes(p)} disabled={!ok} onCheckedChange={(v) => toggle(p, v)} />
                  <PlatformIcon platform={p} className="size-5" />
                  <span className="flex-1 text-sm font-medium">{PLATFORM_LABELS[p]}</span>
                  {!ok && connected && (
                    <Link href="/settings" className="text-xs text-muted-foreground underline">
                      Connect
                    </Link>
                  )}
                </label>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>When</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)} className="gap-2">
              {(
                [
                  ["publish", "Publish now", Send],
                  ["schedule", "Schedule", CalendarClock],
                  ["draft", "Save as draft", FileText],
                ] as const
              ).map(([v, label, Icon]) => (
                <Label key={v} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-data-checked:border-primary">
                  <RadioGroupItem value={v} />
                  <Icon className="size-4 text-muted-foreground" /> {label}
                </Label>
              ))}
            </RadioGroup>
            {mode === "schedule" && (
              <div className="space-y-1">
                <Label htmlFor="when">Date & time (your local time)</Label>
                <Input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </div>
            )}
            {mode !== "draft" && problems.length > 0 && (
              <ul className="list-inside list-disc text-xs text-destructive">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <Button
              className="w-full"
              size="lg"
              onClick={submit}
              disabled={submitting || uploading || (mode !== "draft" && (!selected.length || problems.length > 0 || (!caption.trim() && !media)))}
            >
              {submitting && <Loader2 className="animate-spin" />}
              {mode === "publish" ? "Publish now" : mode === "schedule" ? "Schedule post" : "Save draft"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-lg border">
              {media && <MediaThumb media={media} className="max-h-72 w-full rounded-none object-cover" />}
              <p className="whitespace-pre-wrap p-3 text-sm">{caption || <span className="text-muted-foreground">Your caption…</span>}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
