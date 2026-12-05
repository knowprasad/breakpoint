# Personal Learning Queue & Weekly Digest

## Overview
The personal learning queue unifies Breakpoint's existing talks/resources (`public/data/videos.json`, `src/lib/db.ts`) with curated learning items from StartupsMap Founders Kit (`data/founders-kit.json`) into a single normalized catalog (`src/lib/learning/catalog.ts`).

Each subscriber has durable per-item progress (`new`, `completed` displayed as Read/Watched, `later`, or `skipped` with optional reason) stored in Cloudflare D1 (`LEARNING_DB`), and weekly digest selection excludes completed, saved-for-later, skipped, and previously delivered items.

## Environment Variables
Configure these variables in your Worker/deployment environment (see `.env.example` for names):
- `NEXT_PUBLIC_APP_URL`: Canonical origin used for same-origin checks and links inside auth/digest emails (required in production).
- `RESEND_API_KEY`: Resend API key for magic-link sign-in and digest email delivery.
- `SENDER_EMAIL`: Verified sender address (defaults to `breakpoint <onboarding@resend.dev>`).
- `CRON_SECRET`: Bearer token required by `POST /api/digest/send` in production.

## Database & Migrations
The schema is defined in `migrations/0001_learning.sql` and bound via `LEARNING_DB` in `wrangler.worker.toml`:
1. Provision a D1 database and replace the placeholder `database_id` in `wrangler.worker.toml`.
2. Apply migrations locally or remotely:
   ```bash
   npx wrangler d1 migrations apply breakpoint-learning --config wrangler.worker.toml --local
   npx wrangler d1 migrations apply breakpoint-learning --config wrangler.worker.toml --remote
   ```

## Scheduler Invocation & Retry Behavior
Trigger the weekly personalized digest via `POST /api/digest/send` with `Authorization: Bearer <CRON_SECRET>`:
- Optional JSON body: `{ "edition": "2026-W49", "limit": 4, "track": "both" }` (defaults to the current UTC ISO week `YYYY-Www`).
- Test/preview mode: pass `"testEmail": "you@example.com"` (and optionally `"issueId"` for legacy sample preview). Test sends never write to `learning_deliveries` or `delivery_items`.
- **Idempotency & Retries**: Each `(user_id, edition)` pair is claimed atomically in `learning_deliveries` before sending, and Resend is called with `idempotencyKey: "learning-digest/<edition>/<user_id>"`. If a send fails (`failed` or `uncertain`), re-invoking the same `edition` retries using the already-claimed `delivery_items` and same idempotency key without duplicating confirmed sends or re-selecting different items.
- Users with zero eligible unread/unskipped items are skipped rather than sent an empty email or recycled content.

## Rollout & Rollback
- **Rollout**: Deploy using `wrangler.worker.toml` (`opennextjs-cloudflare build` + `wrangler deploy --config wrangler.worker.toml`) after applying `migrations/0001_learning.sql`.
- **Rollback**: Re-deploy the previous Worker version; `learning_users`, `learning_progress`, and `learning_deliveries` remain intact in D1 so user progress is preserved.
