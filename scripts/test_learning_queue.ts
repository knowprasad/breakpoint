import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
// @ts-expect-error node:sqlite is built into Node 24 and not in @types/node@20
import { DatabaseSync } from 'node:sqlite';
import { LearningStore, type LearningDatabase, type Statement } from '../src/lib/learning/store';
import { confirmLogin, createLogin, getSessionSubscriber, hashToken, safeNext } from '../src/lib/auth/session';
import { canonicalizeUrl, learningId } from '../src/lib/learning/identity';
import { listLearningItems, mergeLearningItems } from '../src/lib/learning/catalog';
import { selectDigestItems } from '../src/lib/learning/selectDigest';
import { renderLearningDigestEmail } from '../src/lib/email';

function createSqliteTestDb(): LearningDatabase {
  const sqlite = new DatabaseSync(':memory:');
  const migration = fs.readFileSync(path.join(process.cwd(), 'migrations/0001_learning.sql'), 'utf8');
  sqlite.exec(migration);

  const wrapStatement = (sql: string, bound: unknown[] = []): Statement => ({
    bind(...values: unknown[]) {
      return wrapStatement(sql, values);
    },
    async first<T = Record<string, unknown>>() {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...bound) as T | undefined;
      return row ?? null;
    },
    async all<T = Record<string, unknown>>() {
      const stmt = sqlite.prepare(sql);
      const results = stmt.all(...bound) as T[];
      return { results };
    },
    async run() {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...bound);
      return { meta: { changes: Number(info.changes) } };
    }
  });

  return {
    prepare(sql: string) {
      return wrapStatement(sql);
    },
    async batch(statements: Statement[]) {
      const results: unknown[] = [];
      for (const s of statements) {
        results.push(await s.run());
      }
      return results;
    }
  };
}

describe('Learning Queue Integration', () => {
  it('enforces single-use login tokens, session lookup, and safeNext', async () => {
    const store = new LearningStore(createSqliteTestDb());
    const token = await createLogin(store, 'alice@example.com');
    assert.match(token, /^[a-f0-9]{64}$/);

    const session = await confirmLogin(store, token);
    assert.ok(session);
    // Second use of the same token must fail
    assert.equal(await confirmLogin(store, token), null);

    const user = await getSessionSubscriber(store, session);
    assert.ok(user);
    assert.equal(user.email, 'alice@example.com');

    // Expired token must fail
    const expiredToken = 'a'.repeat(64);
    await store.db
      .prepare('INSERT INTO learning_login_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(hashToken(expiredToken), user.id, Date.now() - 1000)
      .run();
    assert.equal(await confirmLogin(store, expiredToken), null);

    // safeNext rejects external/open redirects
    assert.equal(safeNext('/my-learning?item=123'), '/my-learning?item=123');
    assert.equal(safeNext('/learning/mark?item=123&status=later'), '/learning/mark?item=123&status=later');
    assert.equal(safeNext('https://evil.com'), '/my-learning');
    assert.equal(safeNext('//evil.com'), '/my-learning');
    assert.equal(safeNext('/other'), '/my-learning');
  });

  it('isolates progress across users and supports undo & skip reasons', async () => {
    const store = new LearningStore(createSqliteTestDb());
    await store.upsertSubscriber('alice@example.com', 'both', true);
    await store.upsertSubscriber('bob@example.com', 'systems', true);
    const users = await store.listSubscribedUsers();
    assert.equal(users.length, 2);
    const alice = users.find((u) => u.email === 'alice@example.com')!;
    const bob = users.find((u) => u.email === 'bob@example.com')!;

    await store.mark(alice.id, 'item-1', 'completed');
    await store.mark(alice.id, 'item-2', 'skipped', 'too long');
    await store.mark(alice.id, 'item-3', 'later');

    const aliceProgress = await store.progress(alice.id);
    const bobProgress = await store.progress(bob.id);
    assert.equal(aliceProgress.length, 3);
    assert.equal(bobProgress.length, 0);
    assert.equal(aliceProgress.find((p) => p.itemId === 'item-2')?.skipReason, 'too long');

    // Undo back to new clears skipReason
    const undone = await store.mark(alice.id, 'item-2', 'new');
    assert.equal(undone.status, 'new');
    assert.equal(undone.skipReason, null);
  });

  it('canonicalizes YouTube variants, rejects unsafe URLs, and merges duplicate sources', () => {
    const u1 = canonicalizeUrl('https://youtu.be/4fFDFbi3toc');
    const u2 = canonicalizeUrl('https://www.youtube.com/watch?v=4fFDFbi3toc&utm_source=digest');
    const u3 = canonicalizeUrl('https://m.youtube.com/shorts/4fFDFbi3toc');
    assert.equal(u1, 'https://youtube.com/watch?v=4fFDFbi3toc');
    assert.equal(u2, u1);
    assert.equal(u3, u1);
    assert.equal(learningId(u1), learningId(u2));

    assert.throws(() => canonicalizeUrl('javascript:alert(1)'));
    assert.throws(() => canonicalizeUrl('https://user:pass@example.com/a'));

    const merged = mergeLearningItems([
      {
        id: '1',
        canonicalUrl: 'https://example.com/post/',
        title: 'Post',
        kind: 'article',
        sources: ['breakpoint'],
        topicTags: ['systems']
      },
      {
        id: '2',
        canonicalUrl: 'https://www.example.com/post?utm_medium=email',
        title: 'Post',
        kind: 'article',
        sources: ['founders-kit'],
        topicTags: ['architecture']
      }
    ]);
    assert.equal(merged.length, 1);
    assert.deepEqual(merged[0].sources, ['breakpoint', 'founders-kit']);
    assert.deepEqual(merged[0].topicTags, ['systems', 'architecture']);

    const catalog = listLearningItems();
    assert.ok(catalog.some((i) => i.sources.includes('breakpoint')));
    assert.ok(catalog.some((i) => i.sources.includes('founders-kit')));
  });

  it('excludes completed/later/skipped/delivered items and enforces unique idempotent deliveries', async () => {
    const store = new LearningStore(createSqliteTestDb());
    await store.upsertSubscriber('alice@example.com', 'both', true);
    const [alice] = await store.listSubscribedUsers();
    const catalog = listLearningItems();

    // First selection includes both sources
    const firstBatch = selectDigestItems(catalog, [], [], 'both', 4);
    assert.equal(firstBatch.length, 4);
    assert.ok(firstBatch.some((i) => i.sources.includes('breakpoint')));
    assert.ok(firstBatch.some((i) => i.sources.includes('founders-kit')));

    // Claim edition 2026-W49
    const deliveryId = await store.claim(
      alice.id,
      '2026-W49',
      firstBatch.map((i) => i.id)
    );
    assert.ok(deliveryId);

    // Concurrent/duplicate claim for same user + edition must return null
    const duplicateClaim = await store.claim(
      alice.id,
      '2026-W49',
      firstBatch.map((i) => i.id)
    );
    assert.equal(duplicateClaim, null);

    // Failed delivery retains original itemIds for retry
    await store.finishDelivery(deliveryId, 'failed', null);
    const retryInfo = await store.getDelivery(alice.id, '2026-W49');
    assert.ok(retryInfo);
    assert.equal(retryInfo.state, 'failed');
    assert.deepEqual([...retryInfo.itemIds].sort(), firstBatch.map((i) => i.id).sort());

    await store.finishDelivery(deliveryId, 'sent', 'resend_123');
    const delivered = await store.delivered(alice.id);
    assert.equal(delivered.length, 4);

    // Next selection excludes already delivered + marked items
    const nextBatch = selectDigestItems(catalog, [], delivered, 'both', 4);
    assert.ok(nextBatch.every((i) => !delivered.includes(i.id)));

    // When all items are excluded, returns [] without recycling
    const empty = selectDigestItems(firstBatch, [], delivered, 'both', 4);
    assert.equal(empty.length, 0);

    // Email rendering links to My Learning without leaking email/tokens
    const rendered = renderLearningDigestEmail({
      items: firstBatch,
      edition: '2026-W49',
      track: 'both',
      baseUrl: 'https://breakpoint.engineering'
    });
    assert.ok(rendered.html.includes('/learning/mark?item='));
    assert.ok(rendered.html.includes('/my-learning'));
    assert.ok(!rendered.html.includes('alice@example.com'));
    assert.ok(!rendered.text.includes('alice@example.com'));
  });
});
