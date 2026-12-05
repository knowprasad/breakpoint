import { NextRequest } from 'next/server';
import { getLearningStore } from '@/lib/learning/database';
import { getSessionSubscriber, sameOrigin, SESSION_COOKIE } from '@/lib/auth/session';
import { getLearningItem } from '@/lib/learning/catalog';
import { learningId } from '@/lib/learning/identity';
import { privateJson, serviceError } from '@/lib/learning/http';
export async function POST(request: NextRequest) {
  if(!sameOrigin(request))return privateJson({error:'Invalid request origin'},403);
  try{
    const store=await getLearningStore();const user=await getSessionSubscriber(store,request.cookies.get(SESSION_COOKIE)?.value);
    if(!user)return privateJson({error:'Sign in first'},401);
    const body=await request.json();
    if(typeof body.videoId!=='string'|| !/^[\w-]{11}$/.test(body.videoId))return privateJson({error:'Invalid video'},400);
    const id=learningId(`https://youtube.com/watch?v=${body.videoId}`);
    if(!getLearningItem(id))return privateJson({success:true,imported:false});
    // Preserve any explicit existing decision, including completed and skipped.
    await store.db.prepare("INSERT INTO learning_progress (user_id,item_id,status,updated_at) VALUES (?,?,'later',?) ON CONFLICT(user_id,item_id) DO NOTHING").bind(user.id,id,new Date().toISOString()).run();
    return privateJson({success:true,imported:true});
  }catch{return serviceError();}
}
