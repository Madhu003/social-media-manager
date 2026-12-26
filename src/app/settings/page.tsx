"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, PlugZap, Save, Sparkles, XCircle, Globe } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-icon";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/client";
import type { AppSettings, SettingsSection } from "@/lib/settings-schema";

interface Field {
  key: string;
  label: string;
  secret?: boolean;
  type?: "number";
  placeholder?: string;
  help?: React.ReactNode;
}

const SECTIONS: {
  id: SettingsSection;
  title: string;
  icon: React.ReactNode;
  toggle?: boolean;
  description: string;
  fields: Field[];
  guide: React.ReactNode;
}[] = [
  {
    id: "instagram",
    title: "Instagram",
    icon: <PlatformIcon platform="instagram" />,
    toggle: true,
    description: "Instagram Graph API (Business or Creator account).",
    fields: [
      { key: "accessToken", label: "Access token", secret: true, help: "Long-lived token with instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_insights." },
      { key: "igUserId", label: "Instagram user ID", placeholder: "17841400000000000", help: "The IG Business account ID (not the Facebook Page ID)." },
      { key: "apiBase", label: "Graph API base URL", placeholder: "https://graph.facebook.com/v23.0", help: "Use https://graph.instagram.com/v23.0 for “Instagram API with Instagram Login” tokens." },
    ],
    guide: (
      <ol className="list-decimal space-y-1 pl-4">
        <li>Convert your Instagram account to Business/Creator.</li>
        <li>Create an app at developers.facebook.com and add the Instagram product.</li>
        <li>Generate a long-lived user token with the permissions above.</li>
        <li>Instagram downloads media from a public URL: set <b>Public base URL</b> or a <b>Blob token</b> under General.</li>
      </ol>
    ),
  },
  {
    id: "twitter",
    title: "X / Twitter",
    icon: <PlatformIcon platform="twitter" />,
    toggle: true,
    description: "X API v2 with OAuth 1.0a user context.",
    fields: [
      { key: "apiKey", label: "API key (consumer key)", secret: true },
      { key: "apiSecret", label: "API key secret", secret: true },
      { key: "accessToken", label: "Access token", secret: true },
      { key: "accessSecret", label: "Access token secret", secret: true },
    ],
    guide: (
      <ol className="list-decimal space-y-1 pl-4">
        <li>Create a project & app at developer.x.com.</li>
        <li>Set User authentication to <b>Read and write</b>, then regenerate the access token & secret.</li>
        <li>Fetching replies (comments) uses search, which needs a paid API tier.</li>
      </ol>
    ),
  },
  {
    id: "linkedin",
    title: "LinkedIn",
    icon: <PlatformIcon platform="linkedin" />,
    toggle: true,
    description: "LinkedIn Posts API (member or organization page).",
    fields: [
      { key: "accessToken", label: "Access token", secret: true, help: "Scopes: openid, profile, w_member_social (personal) or w_organization_social + r_organization_social (page)." },
      { key: "authorUrn", label: "Author URN", placeholder: "urn:li:person:abc123 or urn:li:organization:123", help: "Leave empty and click Test connection to detect your person URN." },
      { key: "apiVersion", label: "API version (YYYYMM)", placeholder: "202610" },
    ],
    guide: (
      <ol className="list-decimal space-y-1 pl-4">
        <li>Create an app at linkedin.com/developers.</li>
        <li>Add “Share on LinkedIn” and “Sign In with LinkedIn using OpenID Connect” products.</li>
        <li>Generate a token with the OAuth token tool. Likes/comments/impressions need the extra read scopes.</li>
      </ol>
    ),
  },
  {
    id: "gemini",
    title: "Gemini AI",
    icon: <Sparkles className="size-4 text-violet-500" />,
    description: "Google Gemini via the Vercel AI SDK for captions, images (Nano Banana / Imagen) and videos (Veo).",
    fields: [
      { key: "apiKey", label: "Gemini API key", secret: true, help: "Get one at aistudio.google.com/apikey." },
      { key: "textModel", label: "Caption model", placeholder: "gemini-3.5-flash" },
      { key: "imageModel", label: "Image model", placeholder: "gemini-3.1-flash-image-preview" },
      { key: "videoModel", label: "Video model", placeholder: "veo-3.1-fast-generate-preview" },
    ],
    guide: <p>Image and video models may require a paid Gemini API plan.</p>,
  },
  {
    id: "general",
    title: "General",
    icon: <Globe className="size-4" />,
    description: "Media hosting and background sync.",
    fields: [
      { key: "publicBaseUrl", label: "Public base URL", placeholder: "https://my-app.example.com", help: "Public address of this app (e.g. an ngrok / Cloudflare tunnel when running locally). Used to give Instagram media URLs." },
      { key: "blobToken", label: "Vercel Blob read-write token", secret: true, help: "Optional. If set, media is stored in Vercel Blob (public URLs, works on Vercel)." },
      { key: "autoSyncHours", label: "Auto-sync insights every (hours)", type: "number", placeholder: "6" },
    ],
    guide: (
      <p>
        The scheduler checks every minute while the server runs. On Vercel, <code>/api/cron</code> is called by Vercel Cron instead.
      </p>
    ),
  },
];

type Values = Record<string, string | number | boolean>;

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);

  useEffect(() => {
    api<AppSettings>("/api/settings").then(setSettings).catch((e) => toast.error(e.message));
  }, []);

  return (
    <>
      <PageHeader title="Settings" description="Connect platforms and configure AI" />
      <div className="p-4 md:p-6">
        {!settings ? (
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        ) : (
          <Tabs defaultValue="instagram">
            <TabsList className="flex-wrap">
              {SECTIONS.map((s) => (
                <TabsTrigger key={s.id} value={s.id}>
                  {s.icon} {s.title}
                </TabsTrigger>
              ))}
            </TabsList>
            {SECTIONS.map((s) => (
              <TabsContent key={s.id} value={s.id} className="pt-4">
                <SectionForm
                  section={s}
                  initial={settings[s.id] as unknown as Values}
                  onSaved={setSettings}
                />
              </TabsContent>
            ))}
          </Tabs>
        )}
      </div>
    </>
  );
}

function SectionForm({
  section,
  initial,
  onSaved,
}: {
  section: (typeof SECTIONS)[number];
  initial: Values;
  onSaved: (s: AppSettings) => void;
}) {
  const [values, setValues] = useState<Values>(initial);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const set = (k: string, v: string | number | boolean) => setValues((s) => ({ ...s, [k]: v }));

  async function save(vals = values) {
    setSaving(true);
    try {
      const s = await api<AppSettings>("/api/settings", { method: "PUT", json: { section: section.id, values: vals } });
      onSaved(s);
      setValues(s[section.id] as unknown as Values);
      toast.success(`${section.title} settings saved`);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setResult(null);
    try {
      if (!(await save())) return;
      const r = await api<{ ok: boolean; message: string; suggestions?: Record<string, string> }>("/api/settings/test", {
        method: "POST",
        json: { section: section.id },
      });
      setResult(r);
      if (r.suggestions) {
        const next = { ...values, ...r.suggestions };
        setValues(next);
        await save(next);
        toast.info("Filled in detected values");
      }
    } catch (e) {
      setResult({ ok: false, message: (e as Error).message });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {section.icon} {section.title}
          </CardTitle>
          <CardDescription>{section.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {section.toggle && (
            <Label className="flex items-center gap-3">
              <Switch checked={Boolean(values.enabled)} onCheckedChange={(v) => set("enabled", v)} />
              Enable {section.title} for posting
            </Label>
          )}
          {section.fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`${section.id}-${f.key}`}>{f.label}</Label>
              <Input
                id={`${section.id}-${f.key}`}
                type={f.secret ? "password" : f.type === "number" ? "number" : "text"}
                autoComplete="off"
                placeholder={f.placeholder ?? (f.secret ? "Paste secret" : "")}
                value={String(values[f.key] ?? "")}
                onFocus={(e) => f.secret && String(values[f.key] ?? "").startsWith("••••") && e.target.select()}
                onChange={(e) => set(f.key, f.type === "number" ? Number(e.target.value) : e.target.value)}
              />
              {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
            </div>
          ))}
          {result && (
            <Alert variant={result.ok ? "default" : "destructive"}>
              {result.ok ? <CheckCircle2 className="text-emerald-600" /> : <XCircle />}
              <AlertDescription className="break-words">{result.message}</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="gap-2">
          <Button onClick={() => save()} disabled={saving || testing}>
            {saving && !testing ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
          {section.id !== "general" && (
            <Button variant="outline" onClick={test} disabled={saving || testing}>
              {testing ? <Loader2 className="animate-spin" /> : <PlugZap />} Save & test connection
            </Button>
          )}
        </CardFooter>
      </Card>
      <Card size="sm" className="h-fit">
        <CardHeader>
          <CardTitle>Setup guide</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">{section.guide}</CardContent>
      </Card>
    </div>
  );
}
