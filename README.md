# Prediction Bingo

A static web app for building a **prediction bingo** board while watching a livestream, video, or event. Boards can be saved to Cloudflare D1 and reloaded with an 8-character code.

## Features

- Edit the board title, grid size `3×3` / `4×4` / `5×5`, Golden Trophy center cell, per-cell predictions, and bulk paste
- Play mode: mark cells, detect BINGO lines, reset marks
- Shuffle prediction positions; the Golden Trophy stays locked
- Save a board once, then keep updating the same code
- Load a board from a code or `/?board=CODE`
- Drag and drop to rearrange predictions
- Export a standalone PNG with top branding only
- Desktop two-column layout, fullscreen mode, light/dark theme, and `localStorage` progress

Older cards that used a `FREE` center cell still display as the Golden Trophy.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The production build is written to `dist/`.

## Deploy to Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`

`public/_redirects` keeps the SPA fallback on Pages.

Pages Functions in `functions/api/boards.ts` and `functions/api/boards/[code].ts` store board snapshots in D1 (`DB` → `bingo-boards`). Schema files live in `migrations/`.

### Production D1 migration

Run these statements on the production `bingo-boards` database before or during deploy:

```sql
ALTER TABLE boards ADD COLUMN edit_token_hash TEXT;
ALTER TABLE boards ADD COLUMN updated_at TEXT;
UPDATE boards SET updated_at = created_at WHERE updated_at IS NULL OR updated_at = '';
```

Existing rows stay readable. Boards created before this change have a `NULL` `edit_token_hash`, so they can be loaded by code but cannot be overwritten.

To try the API locally:

```bash
npm run build
npx wrangler d1 execute bingo-boards --local --file migrations/0001_create_boards.sql
npx wrangler d1 execute bingo-boards --local --file migrations/0002_board_edit_auth.sql
npx wrangler pages dev dist
```
