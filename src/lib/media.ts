import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { put, del } from "@vercel/blob";
import { exec, newId, now, one } from "./db";
import { getSettings } from "./settings";
import type { AppSettings } from "./settings-schema";
import type { MediaKind, MediaRow } from "./types";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

export function kindFromMime(mime: string): MediaKind | null {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return null;
}

export async function saveMedia(opts: {
  data: Uint8Array;
  mime: string;
  filename?: string;
  source: "upload" | "ai";
  prompt?: string;
}): Promise<MediaRow> {
  const kind = kindFromMime(opts.mime);
  if (!kind) throw new Error(`Unsupported media type: ${opts.mime}`);
  const settings = await getSettings();
  const id = newId();
  const ext = EXT[opts.mime] ?? opts.mime.split("/")[1] ?? "bin";
  const name = `${id}.${ext}`;
  let storage: MediaRow["storage"];
  let location: string;

  if (settings.general.blobToken) {
    const blob = await put(`media/${name}`, Buffer.from(opts.data), {
      access: "public",
      token: settings.general.blobToken,
      contentType: opts.mime,
    });
    storage = "blob";
    location = blob.url;
  } else {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOAD_DIR, name), opts.data);
    storage = "local";
    location = name;
  }

  const row: MediaRow = {
    id,
    kind,
    mime: opts.mime,
    filename: opts.filename || name,
    size: opts.data.byteLength,
    storage,
    location,
    source: opts.source,
    prompt: opts.prompt ?? null,
    created_at: now(),
  };
  await exec(
    "INSERT INTO media (id, kind, mime, filename, size, storage, location, source, prompt, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    [row.id, row.kind, row.mime, row.filename, row.size, row.storage, row.location, row.source, row.prompt, row.created_at],
  );
  return row;
}

export function getMedia(id: string) {
  return one<MediaRow>("SELECT * FROM media WHERE id = ?", [id]);
}

export function localPath(m: MediaRow) {
  return path.join(UPLOAD_DIR, path.basename(m.location));
}

export async function readMedia(m: MediaRow): Promise<Buffer> {
  if (m.storage === "blob") {
    const res = await fetch(m.location);
    if (!res.ok) throw new Error(`Could not download media (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  return fs.readFile(localPath(m));
}

/** URL that the social platforms can fetch from (Instagram needs this). */
export function publicMediaUrl(m: MediaRow, s: AppSettings): string | null {
  if (m.storage === "blob") return m.location;
  const base = s.general.publicBaseUrl.replace(/\/+$/, "");
  return base ? `${base}/api/media/${m.id}/file` : null;
}

export async function deleteMedia(m: MediaRow) {
  if (m.storage === "blob") {
    const s = await getSettings();
    await del(m.location, { token: s.general.blobToken }).catch(() => {});
  } else {
    await fs.unlink(localPath(m)).catch(() => {});
  }
  await exec("DELETE FROM media WHERE id = ?", [m.id]);
}
