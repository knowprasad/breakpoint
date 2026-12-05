import { NextRequest, NextResponse } from 'next/server';
import { getLearningStore } from '@/lib/learning/database';
import { hashToken, sameOrigin, SESSION_COOKIE } from '@/lib/auth/session';
import { privateJson, serviceError } from '@/lib/learning/http';
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return privateJson({error:'Invalid request origin'},403);
  try {
    const token=request.cookies.get(SESSION_COOKIE)?.value;
    if (token) await (await getLearningStore()).db.prepare('DELETE FROM learning_sessions WHERE token_hash=?').bind(hashToken(token)).run();
    const response=NextResponse.json({success:true});
    response.cookies.set(SESSION_COOKIE,'',{path:'/',maxAge:0,httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict'});
    return response;
  } catch { return serviceError(); }
}
