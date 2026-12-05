import { NextRequest } from 'next/server';
import { getLearningStore } from '@/lib/learning/database';
import { getSessionSubscriber, sameOrigin, SESSION_COOKIE } from '@/lib/auth/session';
import { privateJson, serviceError } from '@/lib/learning/http';
import { getLearningItem, listLearningItems } from '@/lib/learning/catalog';
import { LEARNING_STATUSES, SKIP_REASONS, type LearningStatus, type SkipReason } from '@/types/learning';

export async function GET(request: NextRequest) {
  try {
    const store=await getLearningStore();
    const user=await getSessionSubscriber(store,request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return privateJson({error:'Sign in to see your learning list.'},401);
    const params=request.nextUrl.searchParams;
    const progress=await store.progress(user.id);
    const progressMap=new Map(progress.map(p=>[p.itemId,p]));
    const delivered=new Set(await store.delivered(user.id));
    const status=params.get('status') || 'all',source=params.get('source') || 'all',kind=params.get('kind') || 'all', query=(params.get('q')||'').toLowerCase();
    const itemId=params.get('item');
    const items=listLearningItems().map(item=>({...item,...(progressMap.get(item.id)||{status:'new',skipReason:null}),delivered:delivered.has(item.id)}));
    const filtered=items.filter(item=>(!itemId||item.id===itemId)&&(status==='all'||item.status===status)&&(source==='all'||item.sources.some(s=>s===source))&&(kind==='all'||item.kind===kind)&&(!query||`${item.title} ${item.topicTags.join(' ')}`.toLowerCase().includes(query)));
    filtered.sort((a,b)=>Number(b.delivered)-Number(a.delivered));
    const offset=Math.max(0,Math.min(Number(params.get('offset'))||0,items.length));
    return privateJson({items:filtered.slice(offset,offset+40),total:filtered.length,progress,user:{subscribed:!!user.subscribed,track:user.track},counts:Object.fromEntries(LEARNING_STATUSES.map(s=>[s,items.filter(i=>i.status===s).length]))});
  } catch { return serviceError(); }
}

export async function PATCH(request: NextRequest) {
  if (!sameOrigin(request)) return privateJson({error:'Invalid request origin'},403);
  try {
    const store=await getLearningStore();
    const user=await getSessionSubscriber(store,request.cookies.get(SESSION_COOKIE)?.value);
    if (!user) return privateJson({error:'Sign in to mark items.'},401);
    const body=await request.json();
    if (typeof body.itemId!=='string'||!getLearningItem(body.itemId)) return privateJson({error:'Item not found'},404);
    if (!LEARNING_STATUSES.includes(body.status)|| (body.skipReason!=null&&!SKIP_REASONS.includes(body.skipReason))) return privateJson({error:'Invalid status or skip reason'},400);
    return privateJson(await store.mark(user.id,body.itemId,body.status as LearningStatus,body.skipReason as SkipReason));
  } catch { return serviceError(); }
}
