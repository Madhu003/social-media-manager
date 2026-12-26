import "server-only";
import { exec, now, query } from "./db";
import {
  DEFAULT_SETTINGS,
  MASK_PREFIX,
  SECRET_FIELDS,
  SETTINGS_SECTIONS,
  type AppSettings,
  type SettingsSection,
} from "./settings-schema";
import type { Platform } from "./types";

export async function getSettings(): Promise<AppSettings> {
  const rows = await query<{ key: string; value: string }>("SELECT key, value FROM settings");
  const out = structuredClone(DEFAULT_SETTINGS) as AppSettings;
  for (const row of rows) {
    if (!SETTINGS_SECTIONS.includes(row.key as SettingsSection)) continue;
    try {
      const k = row.key as SettingsSection;
      Object.assign(out[k], JSON.parse(row.value));
    } catch {
      /* ignore corrupt row */
    }
  }
  return out;
}

function mask(v: unknown): string {
  const s = String(v ?? "");
  if (!s) return "";
  return MASK_PREFIX + s.slice(-4);
}

/** Settings safe to send to the browser: secrets replaced by a mask. */
export async function getMaskedSettings(): Promise<AppSettings> {
  const s = await getSettings();
  for (const section of SETTINGS_SECTIONS) {
    const obj = s[section] as unknown as Record<string, unknown>;
    for (const f of SECRET_FIELDS[section]) obj[f] = mask(obj[f]);
  }
  return s;
}

/** Save one section. Masked secret values (unchanged in the form) keep the stored value. */
export async function saveSection(section: SettingsSection, input: Record<string, unknown>) {
  if (!SETTINGS_SECTIONS.includes(section)) throw new Error("Unknown settings section");
  const current = (await getSettings())[section] as unknown as Record<string, unknown>;
  const defaults = DEFAULT_SETTINGS[section] as unknown as Record<string, unknown>;
  const next: Record<string, unknown> = { ...current };
  for (const key of Object.keys(defaults)) {
    if (!(key in input)) continue;
    let v = input[key];
    if (SECRET_FIELDS[section].includes(key) && typeof v === "string" && v.startsWith(MASK_PREFIX)) {
      continue;
    }
    const d = defaults[key];
    if (typeof d === "boolean") v = Boolean(v);
    else if (typeof d === "number") v = Number(v) || d;
    else v = String(v ?? "").trim();
    next[key] = v;
  }
  await exec(
    "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    [section, JSON.stringify(next), now()],
  );
}

export function platformConfigured(s: AppSettings, p: Platform): boolean {
  switch (p) {
    case "instagram":
      return Boolean(s.instagram.accessToken && s.instagram.igUserId);
    case "twitter":
      return Boolean(s.twitter.apiKey && s.twitter.apiSecret && s.twitter.accessToken && s.twitter.accessSecret);
    case "linkedin":
      return Boolean(s.linkedin.accessToken && s.linkedin.authorUrn);
  }
}

export function platformReady(s: AppSettings, p: Platform): boolean {
  return s[p].enabled && platformConfigured(s, p);
}
