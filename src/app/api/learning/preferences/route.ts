import { NextRequest } from 'next/server';
import { getLearningStore } from '@/lib/learning/database';
import { getSessionSubscriber, sameOrigin, SESSION_COOKIE } from '@/lib/auth/session';
import { privateJson, serviceError } from '@/lib/learning/http';
export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return privateJson({error:'Invalid request origin'},403);
  try {
    const store=await getLearningStore();
    const user=await getSessionSubscriber(store,request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return privateJson({error:'Sign in first'},401);
    const body=await request.json();
    if (!['systems','mindset','both'].includes(body.track)||typeof body.subscribed!=='boolean') return privateJson({error:'Invalid preferences'},400);
    await store.db.prepare('UPDATE learning_users SET track=?,subscribed=? WHERE id=?').bind(body.track,Number(body.subscribed),user.id).run();
    return privateJson({success:true});
  } catch { return serviceError(); }
}
