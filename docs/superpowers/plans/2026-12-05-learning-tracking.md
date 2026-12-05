# Personal Learning Queue Implementation Plan

> **For agentic workers:** Use the executing-plans skill to implement this plan task by task. Execute in this session without delegation unless separately requested. Steps use checkboxes for tracking.

**Goal:** Recommend articles and videos from Breakpoint's existing content and StartupsMap Founders Kit, with personal completion, later and skip tracking connected to weekly email selection.

**Architecture:** Extend the existing app and email transport with a normalized content catalog, a durable personal queue, email-based sessions and recipient-specific digest selection. Use one status record per subscriber and canonical content item. Provision durable storage only after checking the actual deployment; a small relational database on the existing hosting platform is the proposed choice.

**Tech Stack:** Existing Next.js/React app and Resend transport; deployment-compatible relational storage and migrations. No new content summarization service is necessary.

**Spec:** User requirements in this conversation, captured below.

## Requirements and proposed defaults

- Retain recommendations from the existing Breakpoint content source and add learning articles/videos linked from https://startupsmap.co.in/founders-kit.
- Preserve original article/video links, titles and attribution. A directory link is not automatically an individual learning item; channel/course homepages must be resolved to specific items or left out of recommendations.
- Provide New, Read/Watched, Later and Skipped states, with undo. Display Read for articles and Watched for videos; store one completed state.
- Optional skip reason: not relevant, already know this, too advanced, too long, or other. Skipping one item must not silently block its entire topic.
- Proposed defaults: Later stays saved until explicitly changed; it does not become a recurring email reminder. Previously delivered items remain available without automatically being emailed again. Opening a link never marks it completed.
- Keep existing email delivery transport. Proposed cadence is one weekly digest; verify the live trigger first because the repo describes Wednesday/Sunday issues but contains no scheduler configuration found during inspection.
- No automatic catch-up backlog or requirement to finish everything. Do not reduce the user's selection to one item per week without their request.

## Verified repository baseline

- src/lib/userStore.ts persists video likes, history and watchLater in localStorage only.
- src/components/hackertube/WatchClientActions.tsx records history on mount; history does not prove completion.
- src/lib/hackertube.ts loads data/videos.jsonl; src/lib/db.ts loads seeded resources and incidents.
- src/app/api/digest/send/route.ts selects SAMPLE_DIGEST_ISSUES, not personal recommendations; src/lib/email.ts renders and sends email.
- src/lib/subscribers.ts uses a JSON file with process-memory fallback, unsuitable as the authoritative cross-device progress store.
- wrangler.toml describes a static Pages output, while package scripts also contain an OpenNext deployment path. Resolve this mismatch before selecting storage or shipping authenticated routes.
- No application implementation changes are part of this planning task.

## Global constraints

- Inspect Git state before edits and preserve other work.
- Before writing Next.js code, read relevant installed node_modules/next/dist/docs guides. Fetch current version-appropriate API documentation through ctx7 for platform/library changes.
- Never expose subscriber emails or authentication tokens in content URLs, logs or analytics.
- Server persistence is authoritative; browser storage may be migrated with explicit user action but cannot drive server-side email selection.
- Production provisioning, deployment and cadence changes are separate from local implementation and verification.

## Review focus

- A source URL appearing in both catalogs is one personal learning item.
- Email link scanners and GET requests cannot change learning status or consume a login token before user confirmation.
- Concurrent sends and retries do not create duplicate deliveries.
- An expired session or another user's item cannot expose or modify personal state.
- A malformed source response cannot erase the existing catalog or prevent use of saved items.

## Task 1: Resolve runtime and add durable identity/storage

**Files:** Modify package.json and the active deployment config after verification; modify src/lib/subscribers.ts; create migrations/0001_learning.sql, src/lib/learning/store.ts, src/lib/auth/session.ts and src/app/api/auth/{request,confirm,logout}/route.ts.

**Interfaces:** LearningStatus = 'new' | 'completed' | 'later' | 'skipped'. Store subscriber IDs, content items, subscriber-item status/reason/timestamps, delivery attempts/items, sessions and hashed single-use login tokens. Expose getSessionSubscriber(request), requestLogin(email), confirmLogin(token) and logout(sessionId). Use IDs rather than email as item ownership keys.

- [ ] Verify the live hosting/runtime and email trigger from non-secret configuration; document the supported deployment path and storage choice. Confirm whether the user's actual received mail originates from this endpoint or a separate job before replacing selection behavior.
- [ ] Add migrations and durable subscriber/session persistence, including a one-time import of existing subscriber data without committing personal records. Preserve subscriptions and track preferences.
- [ ] Implement rate-limited email login using the existing sendEmail function; exchange a short-lived token on explicit POST confirmation and set a secure HttpOnly session cookie. GET only displays confirmation. Preserve the requested item destination after login.
- [ ] Add meaningful integration tests for cross-user isolation, token expiry/single use, login scanners, logout, subscriber migration and persistence across fresh requests.
- [ ] Run migration against a disposable database and the relevant tests; record exact commands/results before continuing.

## Task 2: Unify the two sources

**Files:** Create src/types/learning.ts, src/lib/learning/catalog.ts, scripts/import_founders_kit.ts and data/founders-kit.json; consume src/lib/hackertube.ts and src/lib/db.ts without duplicating their catalogs.

**Interfaces:** LearningItem { id, canonicalUrl, title, kind: 'article' | 'video', sources, topicTags, summary?, durationMinutes? }. listLearningItems(): Promise<LearningItem[]>; importFoundersKit(input): import report with accepted, rejected and duplicate counts.

- [ ] Normalize existing resources/videos and Founders Kit learning links into stable identities, merging duplicate canonical URLs and YouTube IDs while retaining all source attribution.
- [ ] Implement a repeatable import command with dry-run output and retained last-good data. Exclude tools, investors and other non-learning entries. Validate allowed public URL schemes and never fetch arbitrary private-network destinations.
- [ ] Reuse supplied descriptions; do not invent summaries or reading/watch durations. Leave unknown values absent.
- [ ] Test duplicate URLs across sources, YouTube URL variants, unsupported directory entries and malformed/empty imports preserving last-good data. Inspect a representative sample of imported links manually.

## Task 3: Add personal queue and marking controls

**Files:** Create src/app/my-learning/page.tsx, src/components/learning/LearningQueue.tsx, src/components/learning/ItemStatusActions.tsx and src/app/api/learning/items/[id]/route.ts; modify src/components/layout/Navbar.tsx and existing resource/video detail components to share these controls.

**Interfaces:** GET personal queue with status/source/type filters; PATCH /api/learning/items/[id] accepts { status, skipReason? } and returns persisted state. listUserLearningItems(subscriberId, filters); setLearningStatus(subscriberId, itemId, status, skipReason?).

- [ ] Build a phone-friendly My Learning list with New, Later, Completed and Skipped filters; show source, content type and original link on every item.
- [ ] Add Read/Watched, Later, Skip and Undo controls. Skip reasons remain optional. Validate status and reason on the server and protect session mutations against cross-site requests.
- [ ] Make opening content independent from completion; preserve existing likes and playlists. Offer a one-time import of local Watch Later items after sign-in, without inferring completion from history.
- [ ] Test state transitions, undo, independent subscriber state, invalid IDs/statuses, cross-site rejection and storage failure recovery. Manually verify refresh and second-device persistence, keyboard access and mobile layout.

## Task 4: Connect status to weekly email selection

**Files:** Create src/lib/learning/selectDigest.ts; modify src/app/api/digest/send/route.ts, src/lib/email.ts and src/types/digest.ts; modify the verified scheduler configuration only when its location is established.

**Interfaces:** selectDigestItems(subscriberId, options): Promise<LearningItem[]> excludes completed, skipped, saved-later and already-delivered items by default; respects existing preferences and available eligible source coverage. renderLearningDigest accepts selected items and authenticated-destination links. Delivery records have a unique subscriber+edition identity with durable attempts and provider IDs.

- [ ] Replace sample-only production selection with recipient-specific items from the unified catalog; retain explicit sample/test preview behavior. Keep existing content depth unless the user changes it.
- [ ] Add email links to each item's page and to My Learning. Do not mutate state from an email GET link; status changes require a user interaction on the authenticated page.
- [ ] Store sent-item history and enforce a subscriber+edition uniqueness constraint. Use provider idempotency if supported after consulting current docs; retain retry state so partial failure can resume without duplicating confirmed sends.
- [ ] Require scheduler authentication in production and use the canonical configured app URL for email links. Handle no eligible items without recycling completed/skipped content or sending an empty digest.
- [ ] Test per-user exclusions, both-source selection when eligible, source shortage, zero results, failed-send retry, concurrent dispatch, missing authentication and email link destinations. Test mode must not consume real delivery history.
- [ ] Verify the actual weekly schedule and timezone. Keep production timing unchanged until explicitly applying the approved release configuration.

## Task 5: Verify the full flow and document release

**Files:** Create docs/learning-queue.md and update runtime/deployment documentation where needed.

- [ ] Run lint, TypeScript checks, targeted integration tests and a production build using the verified deployment path; record real results and remaining limitations.
- [ ] Exercise with two test users: import both sources, generate a simulated email, sign in, mark an article Read and a video Watched, save Later, skip with a reason, undo, reopen in another session, then generate the next edition. Verify marks persist and excluded items are absent.
- [ ] Document source-refresh command, schema migration, login/session secrets by variable name only, scheduler invocation, delivery retry behavior and a rollout/rollback procedure that preserves user progress.
- [ ] Present the verified changes and deployment/configuration requirements. Do not send real digests, provision production resources or deploy during local verification.

## Acceptance criteria

The user can receive original articles/videos from the existing source plus Founders Kit, open their personal list from an email, mark items Read/Watched, Later or Skipped, change those marks and see the same state across devices. Subsequent emails use those marks and delivery history to avoid unwanted repeats. Existing subscriptions and source attribution survive migration; viewing content alone never claims completion.
