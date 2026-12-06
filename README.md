# ai-chat-noa

This is a [Next.js](https://nextjs.org) project bootstrapped with [v0](https://v0.app).

## Built with v0

This repository is linked to a [v0](https://v0.app) project. You can continue developing by visiting the link below -- start new chats to make changes, and v0 will push commits directly to this repo. Every merge to `main` will automatically deploy.

[Continue working on v0 →](https://v0.app/chat/projects/prj_wIYPGXdVgSayINcFHqi8BbsCxDx1)

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.

## Noa AI Q&A Cache & 2-Way Sync Architecture

Noa AI caches reusable questions & answers across 4 layers (`lib/noa-qa-cache.ts`):

1. **In-Memory LRU + TTL Cache** (`0ms`)
2. **Cloud Firestore `response_cache/{cacheKey}`** (`firebase-blueprint.json`, protected by `firestore.rules` `isAuthenticated()`)
3. **Deterministic Saban Knowledge Engine** (Comax/Sheets dictionary, NotebookLM specs, 63 historical clients — `0` Gemini calls)
4. **Google Sheets Q&A Log (`לוג_שאלות_ותשובות`)**
   - **Spreadsheet ID:** `1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw`
   - **Tab Name:** `לוג_שאלות_ותשובות`
   - **Tab GID (`sheetId`):** `164406151` *(note: `1132613266` is the legacy `מילון_לוגיסט` catalog tab)*
   - **Google Apps Script Web App (`/exec`):** configured via `SABAN_QA_APPS_SCRIPT_URL` (defaults to the active deployment in `lib/noa-qa-cache.ts`)
   - **Apps Script Source Template:** `scripts/google-apps-script-qa-cache.gs` (uses `FIRESTORE_COLLECTION = "response_cache"`, supports dual-schema row parsing, forwards `firebaseIdToken`, and never blocks Sheet logging if Firestore REST returns `401/403`).

### API Endpoints for Q&A Cache Inspection
- `GET /api/qa-cache?action=ping` — Checks live Apps Script `/exec?action=ping` and returns cache/sheet configuration stats (requires auth).
- `GET /api/qa-cache?q=<question>&refresh=true` — Refreshes from Google Sheet `gid=164406151` and tests fast Q&A lookup (requires auth).
- `POST /api/qa-cache` with `{ "action": "seed" }` — Seeds initial deterministic entries into Firestore `response_cache` (requires authenticated Firebase ID token or admin secret).

