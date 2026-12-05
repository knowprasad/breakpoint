import { NextRequest, NextResponse } from 'next/server';
import { sendEmail, renderDigestIssueEmail, renderLearningDigestEmail } from '@/lib/email';
import { SAMPLE_DIGEST_ISSUES } from '@/data/digest';
import { getLearningStore } from '@/lib/learning/database';
import { listLearningItems } from '@/lib/learning/catalog';
import { selectDigestItems } from '@/lib/learning/selectDigest';
import { appUrl } from '@/lib/auth/session';
import type { DigestTrack } from '@/types/digest';
import type { LearningItem } from '@/types/learning';

function currentIsoWeekEdition(now = new Date()): string {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export async function GET() {
  return NextResponse.json({ status: 'ok' });
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (process.env.NODE_ENV === 'production' && !cronSecret) {
      return NextResponse.json(
        { success: false, error: 'CRON_SECRET is not configured in production.' },
        { status: 503 }
      );
    }

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: invalid or missing cron secret.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const track: DigestTrack | undefined =
      body.track === 'systems' || body.track === 'mindset' || body.track === 'both'
        ? body.track
        : undefined;
    const issueId = typeof body.issueId === 'string' ? body.issueId : undefined;
    const testEmail = typeof body.testEmail === 'string' ? body.testEmail.trim() : undefined;
    const edition =
      typeof body.edition === 'string' && body.edition.trim()
        ? body.edition.trim()
        : currentIsoWeekEdition();
    const limit = typeof body.limit === 'number' && body.limit >= 1 && body.limit <= 10 ? Math.floor(body.limit) : 4;

    const baseUrl = appUrl(req);
    const catalog = listLearningItems();

    // 1. Test / preview send mode: never touches real delivery history.
    if (testEmail) {
      if (issueId) {
        const issue =
          SAMPLE_DIGEST_ISSUES.find((i) => i.id === issueId) ||
          SAMPLE_DIGEST_ISSUES.find((i) => i.track === track) ||
          SAMPLE_DIGEST_ISSUES[0];
        const emailContent = renderDigestIssueEmail({
          issue,
          recipientEmail: testEmail,
          baseUrl
        });
        const res = await sendEmail({
          to: testEmail,
          subject: `[TEST DISPATCH] ${emailContent.subject}`,
          html: emailContent.html,
          text: emailContent.text
        });
        return NextResponse.json({
          success: res.success,
          mode: 'test_send',
          issueId: issue.id,
          issueTitle: issue.title,
          simulated: res.simulated,
          emailId: res.id,
          error: res.error
        });
      }

      const previewTrack: DigestTrack = track || 'both';
      const previewItems = selectDigestItems(catalog, [], [], previewTrack, limit);
      const emailContent = renderLearningDigestEmail({
        items: previewItems,
        edition: `${edition}-TEST`,
        track: previewTrack,
        baseUrl
      });
      const res = await sendEmail({
        to: testEmail,
        subject: `[TEST DISPATCH] ${emailContent.subject}`,
        html: emailContent.html,
        text: emailContent.text
      });
      return NextResponse.json({
        success: res.success,
        mode: 'test_send',
        edition: `${edition}-TEST`,
        itemCount: previewItems.length,
        simulated: res.simulated,
        emailId: res.id,
        error: res.error
      });
    }

    // 2. Personalized dispatch to subscribed users in D1
    const store = await getLearningStore();
    const recipients = await store.listSubscribedUsers(track);
    if (recipients.length === 0) {
      return NextResponse.json({
        success: true,
        mode: 'personalized',
        edition,
        message: 'No active subscribers found.',
        sentCount: 0
      });
    }

    const catalogById = new Map(catalog.map((item) => [item.id, item]));
    let successCount = 0;
    let failCount = 0;
    let skippedNoEligible = 0;
    let skippedAlreadySent = 0;

    for (const sub of recipients) {
      const existing = await store.getDelivery(sub.id, edition);
      if (existing?.state === 'sent' || existing?.state === 'sending') {
        skippedAlreadySent++;
        continue;
      }

      let deliveryId: string | null = null;
      let items: LearningItem[] = [];

      if (existing && (existing.state === 'failed' || existing.state === 'uncertain')) {
        deliveryId = existing.id;
        items = existing.itemIds
          .map((id) => catalogById.get(id))
          .filter((item): item is LearningItem => Boolean(item));
      } else {
        const [progress, delivered] = await Promise.all([
          store.progress(sub.id),
          store.delivered(sub.id)
        ]);
        items = selectDigestItems(catalog, progress, delivered, sub.track, limit);
        if (items.length === 0) {
          skippedNoEligible++;
          continue;
        }
        deliveryId = await store.claim(
          sub.id,
          edition,
          items.map((item) => item.id)
        );
        if (!deliveryId) {
          skippedAlreadySent++;
          continue;
        }
      }

      if (items.length === 0) {
        await store.finishDelivery(deliveryId, 'failed', null);
        failCount++;
        continue;
      }

      const emailContent = renderLearningDigestEmail({
        items,
        edition,
        track: sub.track,
        baseUrl
      });

      try {
        const res = await sendEmail({
          to: sub.email,
          subject: emailContent.subject,
          html: emailContent.html,
          text: emailContent.text,
          idempotencyKey: `learning-digest/${edition}/${sub.id}`
        });
        if (res.success) {
          await store.finishDelivery(deliveryId, 'sent', res.id ?? null);
          successCount++;
        } else {
          await store.finishDelivery(deliveryId, 'failed', null);
          failCount++;
        }
      } catch {
        await store.finishDelivery(deliveryId, 'uncertain', null);
        failCount++;
      }
    }

    return NextResponse.json({
      success: true,
      mode: 'personalized',
      edition,
      totalRecipients: recipients.length,
      successCount,
      failCount,
      skippedNoEligible,
      skippedAlreadySent
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    console.error('[Send API Error]', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
