import { NextResponse } from 'next/server';
export function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
export const serviceError = () => privateJson({error:'Learning service unavailable. Please try again later.'},503);
