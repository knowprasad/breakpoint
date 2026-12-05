import { getLearningStore } from '@/lib/learning/database';
import { appUrl, createLogin, hashToken, safeNext, sameOrigin } from '@/lib/auth/session';
import { privateJson, serviceError } from '@/lib/learning/http';
import { sendEmail } from '@/lib/email';
import { isValidEmail } from '@/lib/subscribers';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({error:'Invalid request origin'},403);
  try {
    const body = await request.json();
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !isValidEmail(email)) return privateJson({error:'Enter a valid email address.'},400);
    const store = await getLearningStore();
    const emailAllowed = await store.rateLimit(`login:${hashToken(email)}`,3,900);
    const ipAllowed = await store.rateLimit(`login-ip:${hashToken(request.headers.get('cf-connecting-ip') || 'local')}`,20,900);
    if (!emailAllowed || !ipAllowed) return privateJson({error:'Too many sign-in requests. Try again in 15 minutes.'},429);
    if (!process.env.RESEND_API_KEY) return privateJson({error:'Email sign-in is not configured. Set RESEND_API_KEY to enable delivery.'},503);
    const token = await createLogin(store,email);
    // Fragment is not sent to the server or included in referrer headers.
    const url = `${appUrl(request)}/auth/confirm#${new URLSearchParams({token,next:safeNext(body.next)})}`;
    const sent = await sendEmail({to:email,subject:'Sign in to your Breakpoint learning list',text:`Open this link, then confirm sign-in. It expires in 15 minutes.\n${url}`,html:`<p>Sign in to your Breakpoint learning list. This link expires in 15 minutes.</p><p><a href="${url.replace(/&/g,'&amp;')}">Continue to Breakpoint</a></p>`});
    return sent.success && !sent.simulated ? privateJson({success:true}) : serviceError();
  } catch { return serviceError(); }
}
