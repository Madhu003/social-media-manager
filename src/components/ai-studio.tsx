"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Film, ImageIcon, Loader2, Sparkles, Type } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/simple-select";
import { api } from "@/lib/client";
import type { MediaRow, Platform } from "@/lib/types";

const TONES = ["Engaging", "Professional", "Casual", "Witty", "Inspirational", "Informative", "Bold"].map((t) => ({
  value: t,
  label: t,
}));

export function AiStudio({
  ready,
  platforms,
  caption,
  onCaption,
  onMedia,
}: {
  ready: boolean;
  platforms: Platform[];
  caption: string;
  onCaption: (c: string) => void;
  onMedia: (m: MediaRow) => void;
}) {
  const [capPrompt, setCapPrompt] = useState("");
  const [tone, setTone] = useState("Engaging");
  const [hashtags, setHashtags] = useState(true);
  const [emojis, setEmojis] = useState(true);
  const [capBusy, setCapBusy] = useState(false);

  const [imgPrompt, setImgPrompt] = useState("");
  const [imgAspect, setImgAspect] = useState("1:1");
  const [imgBusy, setImgBusy] = useState(false);

  const [vidPrompt, setVidPrompt] = useState("");
  const [vidAspect, setVidAspect] = useState("9:16");
  const [vidJob, setVidJob] = useState<{ id: string; started: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const onMediaRef = useRef(onMedia);
  useEffect(() => {
    onMediaRef.current = onMedia;
  });

  useEffect(() => {
    if (!vidJob) return;
    let stop = false;
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - vidJob.started) / 1000)), 1000);
    const poll = async () => {
      while (!stop) {
        await new Promise((r) => setTimeout(r, 8000));
        if (stop) return;
        try {
          const r = await api<{ status: string; media: MediaRow | null; error: string | null }>(
            `/api/ai/video?id=${vidJob.id}`,
          );
          if (r.status === "done" && r.media) {
            onMediaRef.current(r.media);
            toast.success("Video generated and attached");
            setVidJob(null);
            return;
          }
          if (r.status === "failed") throw new Error(r.error ?? "Video generation failed");
        } catch (e) {
          toast.error((e as Error).message);
          setVidJob(null);
          return;
        }
      }
    };
    poll();
    return () => {
      stop = true;
      clearInterval(tick);
    };
  }, [vidJob]);

  async function genCaption(rewrite: boolean) {
    setCapBusy(true);
    try {
      const r = await api<{ caption: string }>("/api/ai/caption", {
        method: "POST",
        json: { prompt: capPrompt || "Improve this caption", platforms, tone, hashtags, emojis, current: rewrite ? caption : undefined },
      });
      onCaption(r.caption);
      toast.success("Caption generated");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCapBusy(false);
    }
  }

  async function genImage() {
    setImgBusy(true);
    try {
      const m = await api<MediaRow>("/api/ai/image", { method: "POST", json: { prompt: imgPrompt, aspectRatio: imgAspect } });
      onMedia(m);
      toast.success("Image generated and attached");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImgBusy(false);
    }
  }

  async function genVideo() {
    try {
      const r = await api<{ jobId: string }>("/api/ai/video", { method: "POST", json: { prompt: vidPrompt, aspectRatio: vidAspect } });
      setElapsed(0);
      setVidJob({ id: r.jobId, started: Date.now() });
      toast.info("Video generation started. This usually takes 1–5 minutes.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-violet-500" /> AI studio
        </CardTitle>
        <CardDescription>Generate captions, images and videos with Gemini.</CardDescription>
      </CardHeader>
      <CardContent>
        {!ready && (
          <Alert className="mb-4">
            <AlertDescription>
              Add your Gemini API key in{" "}
              <Link href="/settings" className="underline">
                Settings
              </Link>{" "}
              to use AI generation.
            </AlertDescription>
          </Alert>
        )}
        <Tabs defaultValue="caption">
          <TabsList className="w-full">
            <TabsTrigger value="caption">
              <Type /> Caption
            </TabsTrigger>
            <TabsTrigger value="image">
              <ImageIcon /> Image
            </TabsTrigger>
            <TabsTrigger value="video">
              <Film /> Video
            </TabsTrigger>
          </TabsList>

          <TabsContent value="caption" className="space-y-3 pt-3">
            <Textarea
              placeholder="e.g. Announce our summer sale: 30% off all sneakers this weekend only"
              value={capPrompt}
              onChange={(e) => setCapPrompt(e.target.value)}
              rows={3}
            />
            <div className="flex flex-wrap items-center gap-4">
              <SimpleSelect value={tone} onChange={setTone} options={TONES} className="w-40" />
              <Label className="flex items-center gap-2 font-normal">
                <Switch checked={hashtags} onCheckedChange={setHashtags} /> Hashtags
              </Label>
              <Label className="flex items-center gap-2 font-normal">
                <Switch checked={emojis} onCheckedChange={setEmojis} /> Emojis
              </Label>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => genCaption(false)} disabled={!ready || capBusy || !capPrompt.trim()}>
                {capBusy ? <Loader2 className="animate-spin" /> : <Sparkles />} Generate caption
              </Button>
              <Button variant="outline" onClick={() => genCaption(true)} disabled={!ready || capBusy || !caption.trim()}>
                Rewrite current
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="image" className="space-y-3 pt-3">
            <Textarea
              placeholder="e.g. A flat-lay photo of white sneakers on a pastel yellow background, soft daylight"
              value={imgPrompt}
              onChange={(e) => setImgPrompt(e.target.value)}
              rows={3}
            />
            <div className="flex items-center gap-2">
              <SimpleSelect
                value={imgAspect}
                onChange={setImgAspect}
                className="w-48"
                options={[
                  { value: "1:1", label: "Square 1:1" },
                  { value: "3:4", label: "Portrait 3:4" },
                  { value: "4:3", label: "Landscape 4:3" },
                  { value: "9:16", label: "Story 9:16" },
                  { value: "16:9", label: "Wide 16:9" },
                ]}
              />
              <Button onClick={genImage} disabled={!ready || imgBusy || !imgPrompt.trim()}>
                {imgBusy ? <Loader2 className="animate-spin" /> : <Sparkles />} Generate image
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="video" className="space-y-3 pt-3">
            <Textarea
              placeholder="e.g. Slow cinematic orbit around a steaming coffee cup on a wooden table at sunrise"
              value={vidPrompt}
              onChange={(e) => setVidPrompt(e.target.value)}
              rows={3}
            />
            <div className="flex items-center gap-2">
              <SimpleSelect
                value={vidAspect}
                onChange={setVidAspect}
                className="w-48"
                options={[
                  { value: "9:16", label: "Vertical 9:16 (Reels)" },
                  { value: "16:9", label: "Landscape 16:9" },
                ]}
              />
              <Button onClick={genVideo} disabled={!ready || !!vidJob || !vidPrompt.trim()}>
                {vidJob ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {vidJob ? `Generating… ${elapsed}s` : "Generate video"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Uses Veo. Generation runs in the background; keep this page open.</p>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
