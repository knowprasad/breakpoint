import { createHash, randomBytes } from 'node:crypto';
import type { LearningStore } from '@/lib/learning/store';

export const SESSION_COOKIE = 'breakpoint_session';
export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export function safeNext(value: unknown) {
  return typeof value === 'string' && /^\/(?:my-learning|learning\/mark)(?:\?|$)/.test(value) && !/[\r\n\\]/.test(value) ? value : '/my-learning';
}
export function sameOrigin(request: Request): boolean {
  const expected = process.env.NEXT_PUBLIC_APP_URL || (process.env.NODE_ENV !== 'production' ? new URL(request.url).origin : '');
  return !!expected && request.headers.get('origin') === new URL(expected).origin;
}
export function appUrl(request?: Request) {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return new URL(configured).origin;
  if (process.env.NODE_ENV === 'production') throw new Error('NEXT_PUBLIC_APP_URL required');
  return request ? new URL(request.url).origin : 'http://localhost:3000';
}
export async function getSessionSubscriber(store: LearningStore, token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return store.db.prepare(`SELECT u.id,u.email,u.track,u.subscribed FROM learning_sessions s JOIN learning_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`)
    .bind(hashToken(token),Date.now()).first<{id:string;email:string;track:'systems'|'mindset'|'both';subscribed:number}>();
}
export async function createLogin(store: LearningStore, email: string) {
  const id = crypto.randomUUID();
  await store.db.prepare('INSERT INTO learning_users (id,email,created_at) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING').bind(id,email,new Date().toISOString()).run();
  const user = await store.db.prepare('SELECT id FROM learning_users WHERE email=?').bind(email).first<{id:string}>();
  const token = newToken();
  await store.db.prepare('INSERT INTO learning_login_tokens (token_hash,user_id,expires_at) VALUES (?,?,?)').bind(hashToken(token),user!.id,Date.now()+15*60_000).run();
  return token;
}
export async function confirmLogin(store: LearningStore, token: unknown) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  // DELETE RETURNING consumes the token atomically, even when requests race.
  const login = await store.db.prepare('DELETE FROM learning_login_tokens WHERE token_hash=? AND expires_at>? RETURNING user_id').bind(hashToken(token),Date.now()).first<{user_id:string}>();
  if (!login) return null;
  const session = newToken();
  await store.db.prepare('INSERT INTO learning_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').bind(hashToken(session),login.user_id,Date.now()+30*24*60*60_000).run();
  return session;
}
