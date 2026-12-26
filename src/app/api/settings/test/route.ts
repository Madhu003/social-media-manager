import { testGemini } from "@/lib/ai";
import { adapters } from "@/lib/platforms";
import { getSettings, platformConfigured } from "@/lib/settings";
import { PLATFORMS, type Platform } from "@/lib/types";

export async function POST(req: Request) {
  const { section } = (await req.json()) as { section: string };
  try {
    if (section === "gemini") return Response.json({ ok: true, message: await testGemini() });
    if (!PLATFORMS.includes(section as Platform)) return Response.json({ ok: false, message: "Nothing to test" });
    const p = section as Platform;
    const s = await getSettings();
    if (!platformConfigured(s, p) && p !== "linkedin") {
      return Response.json({ ok: false, message: "Fill in all required fields and save first." });
    }
    if (p === "linkedin" && !s.linkedin.accessToken) {
      return Response.json({ ok: false, message: "Add an access token and save first." });
    }
    return Response.json(await adapters[p].test(s[p]));
  } catch (e) {
    return Response.json({ ok: false, message: e instanceof Error ? e.message : String(e) });
  }
}
