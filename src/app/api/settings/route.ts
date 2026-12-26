import { handle } from "@/lib/http";
import { getMaskedSettings, saveSection } from "@/lib/settings";
import type { SettingsSection } from "@/lib/settings-schema";

export const GET = handle(async () => Response.json(await getMaskedSettings()));

export const PUT = handle(async (req: Request) => {
  const { section, values } = (await req.json()) as { section: SettingsSection; values: Record<string, unknown> };
  await saveSection(section, values);
  return Response.json(await getMaskedSettings());
});
