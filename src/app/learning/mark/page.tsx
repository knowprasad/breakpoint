'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { LEARNING_STATUSES, SKIP_REASONS, type LearningStatus, type SkipReason } from '@/types/learning';

function MarkContent() {
  const params = useSearchParams();
  const itemId = params.get('item') || '';
  const rawStatus = params.get('status') || 'completed';
  const status: LearningStatus = LEARNING_STATUSES.includes(rawStatus as LearningStatus)
    ? (rawStatus as LearningStatus)
    : 'completed';

  const [skipReason, setSkipReason] = useState<SkipReason | ''>('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const label =
    status === 'completed'
      ? 'Mark Read / Watched'
      : status === 'later'
        ? 'Save for Later'
        : status === 'skipped'
          ? 'Skip item'
          : 'Reset to New';

  async function confirmMark() {
    if (!itemId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/learning', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId,
          status,
          skipReason: status === 'skipped' && skipReason ? skipReason : null
        })
      });
      const json = await res.json();
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) throw new Error(json.error || 'Could not update status.');
      setDone(true);
      setMessage(`Saved: ${label}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update status.');
    } finally {
      setBusy(false);
    }
  }

  async function requestLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const nextUrl = `/learning/mark?item=${encodeURIComponent(itemId)}&status=${encodeURIComponent(status)}`;
      const res = await fetch('/api/auth/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, next: nextUrl })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to send sign-in link.');
      setMessage('Check your email for a sign-in link.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to send sign-in link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-5 rounded-xl border border-[#373e47] bg-[#22272e] p-6">
      <p className="font-mono text-xs uppercase tracking-widest text-[#539bf5]">Quick Update</p>
      <h1 className="text-2xl font-semibold text-[#adbac7]">{label}</h1>
      {!itemId ? (
        <p role="alert" className="text-sm text-[#f47067]">
          Missing item ID. Open your list from My Learning instead.
        </p>
      ) : done ? (
        <div className="space-y-4">
          <p role="status" className="text-sm text-[#57ab5a]">
            {message} Future weekly digests will use this update.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/my-learning?item=${encodeURIComponent(itemId)}`}
              className="rounded-md border border-[#444c56] px-4 py-2 text-sm hover:border-[#539bf5]"
            >
              View in My Learning
            </Link>
            <Link
              href="/my-learning"
              className="rounded-md border border-[#444c56] px-4 py-2 text-sm hover:border-[#539bf5]"
            >
              Open Full Queue
            </Link>
          </div>
        </div>
      ) : needsAuth ? (
        <form onSubmit={requestLogin} className="space-y-4">
          <p className="text-sm text-[#768390]">
            Sign in once on this device to save your update.
          </p>
          <label className="block text-sm">
            Email
            <input
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-md border border-[#444c56] bg-[#1c2128] p-3"
            />
          </label>
          <button
            disabled={busy}
            className="w-full rounded-md bg-[#539bf5] px-4 py-3 font-medium text-[#1c2128] disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Email me a sign-in link'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-[#768390]">
            Tap confirm to save this change to your personal learning queue.
          </p>
          {status === 'skipped' && (
            <label className="block text-sm">
              Optional reason
              <select
                value={skipReason}
                onChange={(e) => setSkipReason(e.target.value as SkipReason | '')}
                className="mt-2 w-full rounded-md border border-[#444c56] bg-[#1c2128] p-3"
              >
                <option value="">No reason</option>
                {SKIP_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            disabled={busy}
            onClick={confirmMark}
            className="w-full rounded-md bg-[#539bf5] px-4 py-3 font-medium text-[#1c2128] disabled:opacity-50"
          >
            {busy ? 'Saving…' : `Confirm: ${label}`}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-[#f47067]">
          {error}
        </p>
      )}
      {!done && message && (
        <p role="status" className="text-sm text-[#57ab5a]">
          {message}
        </p>
      )}
      <div className="pt-2 text-xs text-[#768390]">
        <Link href="/my-learning" className="underline hover:text-[#adbac7]">
          Go to My Learning
        </Link>
      </div>
    </section>
  );
}

export default function LearningMarkPage() {
  return (
    <div className="min-h-screen bg-[#1c2128] text-[#adbac7]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-12">
        <Suspense fallback={<p className="text-center text-sm">Loading…</p>}>
          <MarkContent />
        </Suspense>
      </main>
    </div>
  );
}
