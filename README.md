# Social Media Manager

A Next.js (App Router, TypeScript, shadcn/ui) app to **create, schedule, publish and track** posts on
**Instagram, X/Twitter and LinkedIn**, with **Gemini** (via the Vercel AI SDK) for generating captions,
images and videos.

## Features

- **Create post**: caption, optional per-platform captions, one image or video, platform picker, live character limits and preview.
- **Publish now, schedule, or save as draft.** A scheduler publishes due posts automatically.
- **AI studio (Gemini)**: generate or rewrite captions (tone, hashtags, emojis); generate images (Nano Banana / Imagen) and videos (Veo). The generated media is attached to the post and saved to the library.
- **Bookkeeping**: every post × platform with its status, permalink, error, likes, comments, shares, impressions, reach, saves and views. Filters, search and **CSV export**.
- **Post insights**: “Sync insights” pulls metrics **and comments/replies** from each platform. Each sync stores a snapshot (metrics history), and stale posts are re-synced in the background.
- **Activity log** for every post (queued, published, failed and why).
- **Media library** of uploaded and AI-generated media.
- **Settings**: per-platform credentials, a “Save & test connection” button, Gemini models, media hosting.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
```

Open **Settings** and fill in:

| Section | What you need |
|---|---|
| Instagram | Business/Creator account, long-lived Graph API token, IG user ID |
| X / Twitter | API key and secret, access token and secret (app set to *Read and write*) |
| LinkedIn | Access token (`w_member_social`; org pages need `w_organization_social`). Leave Author URN empty and click *Test* to detect it. |
| Gemini | API key from aistudio.google.com. Model IDs can be changed. |
| General | **Public base URL** or **Vercel Blob token** (Instagram downloads media from a public URL) |

> Instagram can't read `localhost`. When running locally, expose the app with a tunnel (e.g. `ngrok http 3000`)
> and put that URL in *Settings → General → Public base URL*, or set a Vercel Blob token.

Data lives in `./data/app.db` (SQLite) and uploads in `./data/uploads/`. Both are git-ignored.

## Scheduling

- **Local / self-hosted**: `src/instrumentation.ts` runs a check every 60 s while the server is up.
- **Vercel**: `vercel.json` calls `/api/cron` every 5 minutes. Hobby plans allow only daily crons, so use Pro or an external pinger. Set `CRON_SECRET` to protect it.

## Deploying to Vercel

The local SQLite file and `./data/uploads` don't persist on serverless. Set:

- `DATABASE_URL` / `DATABASE_AUTH_TOKEN` → a [Turso](https://turso.tech) (libSQL) database
- a **Vercel Blob token** in Settings → General, for media storage
- `APP_PASSWORD` (and optional `APP_USER`) → HTTP Basic auth for the whole app (recommended: the app stores your API tokens)

Vercel limits request bodies to ~4.5 MB, so upload large videos when running locally or self-hosted.

## Platform notes

- **X**: reading replies uses the search endpoint, which needs a paid API tier. Metrics come from `public_metrics`.
- **LinkedIn**: likes and comments come from `socialActions`. Impressions, reach and shares are available only for organization pages.
- **Instagram**: videos are published as Reels. Insights need `instagram_manage_insights`.

## Structure

```
src/lib/            db (libSQL), settings, media store, publisher/scheduler, ai (Gemini), platforms/*
src/app/api/        route handlers (posts, media, settings, ai, insights, cron, stats, export)
src/app/            pages: dashboard, compose, scheduled, posts (bookkeeping), media, settings
src/components/     app UI + shadcn/ui components (components/ui)
```
