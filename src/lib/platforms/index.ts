import "server-only";
import type { AppSettings } from "../settings-schema";
import type { Platform } from "../types";
import { instagram } from "./instagram";
import { linkedin } from "./linkedin";
import { twitter } from "./twitter";
import type { PlatformAdapter } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const adapters: Record<Platform, PlatformAdapter<any>> = { instagram, twitter, linkedin };

export function adapterWithConfig(p: Platform, s: AppSettings) {
  return { adapter: adapters[p], cfg: s[p] };
}
