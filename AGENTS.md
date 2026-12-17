# AGENTS.md

This repository is a local, offline reproduction of the hoshealth front end
(`gmk.zssy.com.cn/hoshealth`) plus a snapshot of the owner's authenticated data.
Read `README.md` before changing anything.

## Commands

```powershell
npm start            # http://127.0.0.1:8090/hoshealth
npm run check        # verify that every local asset reference resolves
npm run crawl        # re-crawl the public site (requires network)
npm run crawl:pages  # refresh page snapshots and static files only
npm run assemble     # rebuild course files from data/auth chunks
start.bat            # Windows: start in the background (PID in .server.pid)
stop.bat             # Windows: stop the background server
```

Authenticated capture requires an unlocked Windows session and a logged-in
Edge profile:

```powershell
.\tools\edge-inject.ps1 -Mode base -Label base -AssumeUrl "https://gmk.zssy.com.cn/hoshealth/my"
```

Never run two `edge-inject` invocations at the same time: they share one
address bar and will corrupt each other's input.

## Layout

- `server.js` - dependency-free HTTP server. It serves `mirror/` at the original
  URL paths and reimplements `/api/hoshealth/...` from the snapshots in `data/`.
- `mirror/` - static files and page snapshots. Paths must stay identical to the
  live site (`/static/...`, `/profile/...`, `/hoshealth/images/...`).
- `data/` - captured JSON. `data/auth/` is private session-derived data.
- `tools/` - crawlers, chunk assembler, asset checker and Playwright audit.
- `captures/` - immutable raw research material: report, page dumps, API probes.
- `state/` - runtime state; never commit.

## Research material and captured data

- Reverse-engineering report: `captures/report/REPORT-hoshealth-teacher-style.md`.
- `captures/pages/` holds the original page HTML, `captures/api-probes/` the early
  API probe responses, and `captures/original/` the first capture directory.
  Treat all of `captures/` as immutable evidence.
- Local data: 78 contents (41 zh-CN, 37 en-US), 10 forum posts with 57 replies and
  12 content comments. Authenticated snapshot: 1 user, 1 course, 18 calendar
  entries, 1 message room and 26 course files (25 assembled, about 1.57 GB).

Authenticated capture examples (Edge must be logged in and the Windows session
unlocked):

```powershell
.\tools\edge-inject.ps1 -Mode base -Label base -AssumeUrl "https://gmk.zssy.com.cn/hoshealth/my"
.\tools\edge-inject.ps1 -Mode course -Label course-13 -Query "ids=13" -AssumeUrl "https://gmk.zssy.com.cn/hoshealth/my"
.\tools\edge-inject.ps1 -Mode messages -Label messages-19 -Query "ids=19" -AssumeUrl "https://gmk.zssy.com.cn/hoshealth/my"
.\tools\edge-inject.ps1 -Mode files -Label files-kick -Query "ids=42,43,44" -AssumeUrl "https://gmk.zssy.com.cn/hoshealth/my"
npm run assemble
```

## Hard rules

- **Never commit or print credentials.** Do not export cookies, tokens, request
  headers or browser storage. Authenticated capture runs inside the page and may
  use `window.HosAuth.getAuthHeaders()` in memory for same-origin requests only.
- **Keep the privacy sanitizer intact.** `tools/privacy.js` is applied to every
  capture before it is written; do not remove fields from its rules or bypass it.
  Run `npm run sanitize` after importing any new authenticated snapshot.
- **Never commit `data/auth/`, `state/`, `mirror/ext/`, `mirror/upload/` or
  `mirror/filestore/**/*.mp4|pdf`.** These are gitignored because they contain
  personal data or the original course media.
- `captures/` is local research evidence and is gitignored; it is not distributed.
- Course videos and PDFs are stored as split ZIP volumes in `mirror/filestore/<id>/`
  and are tracked; `start.bat` extracts missing mp4/pdf files with Bandizip or 7-Zip.

## Repository payload

The committed payload is what a fresh clone needs to run `start.bat`:

- `server.js`, `package.json`, `start.bat`, `stop.bat`, `README.md`, `AGENTS.md`,
  `.gitignore` and `tools/`
- `data/` without `data/auth/`
- `mirror/` without `mirror/ext/`, `mirror/upload/`, original mp4/pdf files and
  other local-only artifacts

The split archive volumes under `mirror/filestore/<id>/` are required; without
them the videos and PDFs cannot be restored. Pushes are large (about 1.9 GB), so
avoid committing regenerated archives or duplicate media.
- Do not edit anything under `captures/`; it is the evidence trail.
- Do not invent API behavior. When a live response was not captured, return an
  explicit empty/placeholder shape and document the gap.
- Keep the reproduction dependency-free (Node built-ins only) unless the user
  explicitly approves a dependency.

## Privacy and distribution

- Captured account data has its names, nicknames, avatars, user ids, student and
  teacher numbers, phone numbers, emails, school/college/grade/major fields and
  similar identifiers replaced with anonymous values.
- `data/auth/` is excluded in `.gitignore` and must never be committed or made public.
- `mirror/filestore/`, `mirror/profile/` and `mirror/hoshealth/ppt/` contain course
  videos and handouts that are kept for personal offline study only; the original
  media is excluded from git.
- `state/` and `.playwright-cli/` are runtime artifacts and are not committed.

## Verification

Before reporting a change:

1. `npm run check` must report `missing total: 0`.
2. Start the server and run the browser audit in
   `tools/audit-pages.playwright.js` (Playwright CLI with Edge). Every route
   should have zero console errors and zero failed resources.
3. For API changes, compare the local response with the matching snapshot in
   `data/` and preserve the original envelope
   (`{msg, code, data:{total, rows, code, msg}}` for lists).

## Style

- CommonJS, four-space indentation, no build step.
- Chinese UI strings come from the mirrored assets; do not retranslate them.
- Prefer small, focused changes. The local server should keep working if
  `data/auth/` is absent (fall back to anonymous behavior).
