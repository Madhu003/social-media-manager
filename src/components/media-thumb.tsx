import { FileText, Film } from "lucide-react";
import { mediaUrl } from "@/lib/client";
import type { MediaRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export function MediaThumb({ media, className, controls }: { media: MediaRow | null; className?: string; controls?: boolean }) {
  const cls = cn("rounded-md bg-muted object-cover", className);
  if (!media)
    return (
      <div className={cn(cls, "flex items-center justify-center text-muted-foreground")}>
        <FileText className="size-5" />
      </div>
    );
  if (media.kind === "video")
    return controls ? (
      <video src={mediaUrl(media.id)} className={cls} controls playsInline />
    ) : (
      <div className={cn("relative", className)}>
        <video src={`${mediaUrl(media.id)}#t=0.1`} className={cn(cls, "size-full")} muted playsInline preload="metadata" />
        <Film className="absolute right-1 bottom-1 size-4 text-white drop-shadow" />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(media.id)} alt={media.prompt ?? media.filename} className={cls} loading="lazy" />;
}
