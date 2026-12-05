'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
export default function ConfirmSignIn() {
  const [token,setToken]=useState(''),[next,setNext]=useState('/my-learning'),[checked,setChecked]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    const params=new URLSearchParams(window.location.hash.slice(1));
    const t=params.get('token')||'';
    const n=params.get('next')||'/my-learning';
    queueMicrotask(()=>{setToken(t);setNext(n);setChecked(true);});
    if (window.location.hash) window.history.replaceState(null,'','/auth/confirm');
  },[]);
  async function confirm() {
    setBusy(true);
    try {
      const res=await fetch('/api/auth/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,next})});
      const data=await res.json();
      if (!res.ok) throw new Error(data.error);
      window.location.assign(data.next);
    } catch(error) {setMessage(error instanceof Error?error.message:'Unable to sign in.');setBusy(false);}
  }
  return <main className="min-h-screen bg-[#1c2128] text-[#adbac7] grid place-items-center px-6"><section className="max-w-md space-y-5 rounded-xl border border-[#373e47] bg-[#22272e] p-8"><h1 className="text-2xl font-mono">Your learning list</h1><p>Confirm to sign in on this device. Your link expires after 15 minutes and works once.</p>{checked&&!token&&<p role="alert" className="text-sm text-[#f47067]">No sign-in token was found in this link. Please request a new sign-in link.</p>}<button disabled={!token||busy} onClick={confirm} className="rounded bg-[#539bf5] px-5 py-3 text-[#1c2128] disabled:opacity-50">{busy?'Signing in…':'Confirm sign-in'}</button><p role="status">{message}</p><Link href="/my-learning" className="underline">Request a new sign-in link</Link></section></main>;
}
