import { NextResponse } from 'next/server';
import { getLearningStore } from '@/lib/learning/database';
import { confirmLogin, safeNext, sameOrigin, SESSION_COOKIE } from '@/lib/auth/session';
import { privateJson, serviceError } from '@/lib/learning/http';
export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({error:'Invalid request origin'},403);
  try {
    const body = await request.json();
    const token = await confirmLogin(await getLearningStore(),body.token);
    if (!token) return privateJson({error:'This link has expired or was already used. Request a new one.'},400);
    const response = NextResponse.json({success:true,next:safeNext(body.next)},{headers:{'Cache-Control':'no-store'}});
    response.cookies.set(SESSION_COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:30*24*60*60});
    return response;
  } catch { return serviceError(); }
}
