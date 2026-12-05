import type { LearningProgress, LearningStatus, SkipReason } from '@/types/learning';

// Small D1-compatible interface also used by the SQLite integration tests.
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface LearningDatabase {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown[]>;
}
export class LearningStore {
  constructor(public db: LearningDatabase) {}
  async progress(userId: string): Promise<LearningProgress[]> {
    return (await this.db.prepare('SELECT item_id AS itemId, status, skip_reason AS skipReason, updated_at AS updatedAt FROM learning_progress WHERE user_id = ?').bind(userId).all<LearningProgress>()).results;
  }
  async mark(userId: string, itemId: string, status: LearningStatus, skipReason?: SkipReason | null) {
    await this.db.prepare(`INSERT INTO learning_progress (user_id,item_id,status,skip_reason,updated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id,item_id) DO UPDATE SET status=excluded.status,skip_reason=excluded.skip_reason,updated_at=excluded.updated_at`)
      .bind(userId, itemId, status, status === 'skipped' ? skipReason || null : null, new Date().toISOString()).run();
    return (await this.progress(userId)).find(p => p.itemId === itemId)!;
  }
  async delivered(userId: string): Promise<string[]> {
    return (await this.db.prepare(`SELECT DISTINCT item_id FROM delivery_items i JOIN learning_deliveries d ON d.id=i.delivery_id WHERE d.user_id=? AND d.state IN ('sending','sent','uncertain')`).bind(userId).all<{item_id:string}>()).results.map(r=>r.item_id);
  }
  async claim(userId: string, edition: string, ids: string[]) {
    const id = crypto.randomUUID();
    // A failed provider call is retried with the original payload and idempotency key.
    const result = await this.db.prepare(`INSERT INTO learning_deliveries (id,user_id,edition,state,created_at) VALUES (?,?,?,'sending',?) ON CONFLICT(user_id,edition) DO NOTHING`)
      .bind(id,userId,edition,new Date().toISOString()).run();
    if (!result.meta.changes) return null;
    if (ids.length) await this.db.batch(ids.map(itemId=>this.db.prepare('INSERT INTO delivery_items (delivery_id,item_id) VALUES (?,?)').bind(id,itemId)));
    return id;
  }
  async finishDelivery(id: string, state: 'sent' | 'failed' | 'uncertain', providerId: string | null = null) {
    await this.db.prepare('UPDATE learning_deliveries SET state=?,provider_id=? WHERE id=?').bind(state,providerId,id).run();
  }
  async getDelivery(userId: string, edition: string): Promise<{ id: string; state: 'sending' | 'sent' | 'failed' | 'uncertain'; providerId: string | null; itemIds: string[] } | null> {
    const row = await this.db.prepare('SELECT id, state, provider_id AS providerId FROM learning_deliveries WHERE user_id=? AND edition=?').bind(userId, edition).first<{ id: string; state: 'sending' | 'sent' | 'failed' | 'uncertain'; providerId: string | null }>();
    if (!row) return null;
    const items = await this.db.prepare('SELECT item_id FROM delivery_items WHERE delivery_id=?').bind(row.id).all<{ item_id: string }>();
    return { ...row, itemIds: items.results.map(r => r.item_id) };
  }
  async listSubscribedUsers(track?: 'systems' | 'mindset' | 'both') {
    if (track && track !== 'both') {
      return (await this.db.prepare("SELECT id, email, track FROM learning_users WHERE subscribed=1 AND track IN (?, 'both')").bind(track).all<{ id: string; email: string; track: 'systems' | 'mindset' | 'both' }>()).results;
    }
    return (await this.db.prepare('SELECT id, email, track FROM learning_users WHERE subscribed=1').all<{ id: string; email: string; track: 'systems' | 'mindset' | 'both' }>()).results;
  }
  async upsertSubscriber(email: string, track: 'systems' | 'mindset' | 'both', subscribed: boolean) {
    const normalized = email.trim().toLowerCase();
    const id = crypto.randomUUID();
    await this.db.prepare(`INSERT INTO learning_users (id,email,track,subscribed,created_at) VALUES (?,?,?,?,?)
      ON CONFLICT(email) DO UPDATE SET track=excluded.track,subscribed=excluded.subscribed`)
      .bind(id, normalized, track, Number(subscribed), new Date().toISOString()).run();
  }
  async rateLimit(key: string, limit: number, seconds: number): Promise<boolean> {
    const bucket = Math.floor(Date.now()/1000/seconds);
    const row = await this.db.prepare(`INSERT INTO learning_rate_limits (key,bucket,count) VALUES (?,?,1)
      ON CONFLICT(key) DO UPDATE SET count=CASE WHEN bucket=excluded.bucket THEN count+1 ELSE 1 END,bucket=excluded.bucket RETURNING count`).bind(key,bucket).first<{count:number}>();
    return !!row && row.count <= limit;
  }
}
