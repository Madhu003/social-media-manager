"use client";

import { useEffect, useState } from "react";
import { Images, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MediaThumb } from "@/components/media-thumb";
import { api } from "@/lib/client";
import type { MediaRow } from "@/lib/types";

export function MediaPicker({ onPick }: { onPick: (m: MediaRow) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<MediaRow[] | null>(null);

  useEffect(() => {
    if (!open) return;
    api<MediaRow[]>("/api/media").then(setItems).catch((e) => toast.error(e.message));
  }, [open]);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Images /> Library
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Media library</DialogTitle>
            <DialogDescription>Pick an uploaded or AI-generated image or video.</DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-[60vh]">
            {!items ? (
              <div className="flex h-40 items-center justify-center">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No media yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 pr-3 sm:grid-cols-4">
                {items.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="group overflow-hidden rounded-lg border text-left hover:ring-2 hover:ring-ring"
                    onClick={() => {
                      onPick(m);
                      setOpen(false);
                    }}
                  >
                    <MediaThumb media={m} className="aspect-square w-full rounded-none" />
                    <p className="truncate px-2 py-1 text-xs text-muted-foreground">
                      {m.source === "ai" ? "✨ " : ""}
                      {m.prompt ?? m.filename}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
