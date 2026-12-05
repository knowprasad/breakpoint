'use client';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { LearningItem, LearningProgress } from '@/types/learning';
import { ItemStatusActions } from './ItemStatusActions';
import { loadUserStore } from '@/lib/userStore';
type Row=LearningItem & LearningProgress & {delivered:boolean};
interface Queue {items:Row[];total:number;counts:Record<string,number>;user:{track:string;subscribed:boolean};}
const button='rounded-md border border-[#444c56] px-3 py-2 text-sm hover:border-[#539bf5] disabled:opacity-50';
export function LearningQueue() {
  const params=useSearchParams(),router=useRouter();
  const [data,setData]=useState<Queue|null>(null),[signedOut,setSignedOut]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [status,setStatus]=useState('all'),[source,setSource]=useState('all'),[kind,setKind]=useState('all'),[query,setQuery]=useState(''),[offset,setOffset]=useState(0),[email,setEmail]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const item=params.get('item');
  const fetchQueue=useCallback(async(signal?:AbortSignal):Promise<{signedOut:true}|{signedOut:false;data:Queue}>=>{
    const qs=new URLSearchParams({status,source,kind,q:query,offset:String(offset),...(item?{item}:{})});
    const res=await fetch(`/api/learning?${qs}`,{signal,cache:'no-store'});
    const json=await res.json();
    if(res.status===401)return{signedOut:true};
    if(!res.ok)throw new Error(json.error);
    return{signedOut:false,data:json};
  },[status,source,kind,query,offset,item]);
  const applyResult=useCallback((result:{signedOut:true}|{signedOut:false;data:Queue})=>{
    if(result.signedOut){setSignedOut(true);setData(null);setError('');}
    else{setData(result.data);setSignedOut(false);setError('');}
  },[]);
  const reload=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true);setError('');
    try{applyResult(await fetchQueue(signal));}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError(e instanceof Error?e.message:'Could not load your list.');}finally{if(!signal?.aborted)setLoading(false);}
  },[fetchQueue,applyResult]);
  useEffect(()=>{
    const controller=new AbortController();
    fetchQueue(controller.signal)
      .then(applyResult)
      .catch(e=>{if(!(e instanceof Error&&e.name==='AbortError'))setError(e instanceof Error?e.message:'Could not load your list.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[fetchQueue,applyResult]);
  async function login(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setError('');setNotice('');
    try {const res=await fetch('/api/auth/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,next:`/my-learning${item?`?item=${encodeURIComponent(item)}`:''}`})});const json=await res.json();if(!res.ok)throw new Error(json.error);setNotice('Check your email for a sign-in link.');}catch(e){setError(e instanceof Error?e.message:'Unable to request sign-in.');}finally{setBusy(false);}
  }
  async function preferences(track:string,subscribed:boolean){setBusy(true);setError('');try{const res=await fetch('/api/learning/preferences',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({track,subscribed})});if(!res.ok)throw new Error('Could not save preferences.');await reload();}catch(e){setError(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}}
  async function importLater(){
    setBusy(true);setError('');
    try{
      // Resolve legacy IDs server-side through catalog search; only import explicit Watch Later entries.
      const saved=loadUserStore().watchLater;let imported=0;
      for(const video of saved){
        const response=await fetch('/api/learning/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({videoId:video.vid})});
        if(!response.ok)throw new Error('Import stopped. Your previous saved items are safe; retry to continue.');imported++;
      }
      setNotice(`Imported ${imported} Watch Later items from this browser.`);await reload();
    }catch(e){setError(e instanceof Error?e.message:'Import failed.');}finally{setBusy(false);}
  }
  return <div className="space-y-6"><header className="space-y-3"><p className="font-mono text-xs uppercase tracking-widest text-[#539bf5]">Your personal library</p><h1 className="text-3xl font-semibold">My Learning</h1><p className="text-[#768390]">Articles and videos from Breakpoint and Founders Kit. Mark what you finish, keep something for later, or skip it.</p></header>
    <p role="alert" className="text-[#f47067]">{error}</p><p role="status">{notice}</p>
    {loading&&!data&&<p role="status">Loading…</p>}
    {signedOut&&<form onSubmit={login} className="max-w-md space-y-4 rounded-xl border border-[#373e47] bg-[#22272e] p-6"><h2 className="text-lg">Sign in with your email</h2><p className="text-sm text-[#768390]">Your progress follows you between devices. Signing in does not subscribe you to emails.</p><label className="block text-sm">Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-md border border-[#444c56] bg-[#1c2128] p-3"/></label><button className={button} disabled={busy}>{busy?'Sending…':'Email me a sign-in link'}</button></form>}
    {data&&<>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#373e47] p-4"><label className="text-sm">Email content <select disabled={busy} value={data.user.track} onChange={e=>preferences(e.target.value,data.user.subscribed)} className="ml-2 rounded border border-[#444c56] bg-[#22272e] p-2"><option value="both">Engineering + founder learning</option><option value="systems">Engineering</option><option value="mindset">Founder + mindset</option></select></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={data.user.subscribed} disabled={busy} onChange={e=>preferences(data.user.track,e.target.checked)}/>Receive digests</label><button disabled={busy} className={button} onClick={importLater}>Import browser Watch Later</button><button className={button} onClick={async()=>{const res=await fetch('/api/auth/logout',{method:'POST'});if(res.ok){setData(null);setSignedOut(true);}else setError('Unable to sign out. Try again.');}}>Sign out</button></div>
      <div className="flex flex-wrap gap-2" aria-label="Status filters">{['all','new','later','completed','skipped'].map(s=><button key={s} aria-pressed={status===s} onClick={()=>{setStatus(s);setOffset(0);}} className={`${button} ${status===s?'border-[#539bf5] text-[#539bf5]':''}`}>{s==='all'?'All':s==='completed'?'Read / Watched':s[0].toUpperCase()+s.slice(1)} {s!=='all'&&`(${data.counts[s]||0})`}</button>)}</div>
      <div className="flex flex-wrap gap-3"><input aria-label="Search learning items" placeholder="Search titles or topics…" value={query} onChange={e=>{setQuery(e.target.value);setOffset(0);}} className="min-w-0 flex-1 rounded border border-[#444c56] bg-[#22272e] p-3"/><select aria-label="Source" value={source} onChange={e=>{setSource(e.target.value);setOffset(0);}} className="rounded bg-[#22272e] p-3"><option value="all">Both sources</option><option value="breakpoint">Breakpoint</option><option value="founders-kit">Founders Kit</option></select><select aria-label="Content type" value={kind} onChange={e=>{setKind(e.target.value);setOffset(0);}} className="rounded bg-[#22272e] p-3"><option value="all">Articles + videos</option><option value="article">Articles</option><option value="video">Videos</option></select></div>
      {item&&<button className={button} onClick={()=>router.replace('/my-learning')}>Show my full list</button>}
      <p className="text-sm text-[#768390]" aria-live="polite">{loading?'Updating…':`${data.total} items`}. Completed, later and skipped items stay out of new recommendation emails.</p>
      <div className="space-y-3">{data.items.map(row=><article key={row.id} className="rounded-xl border border-[#373e47] bg-[#22272e] p-5 space-y-3"><div className="flex flex-wrap gap-3 text-xs text-[#768390]"><span>{row.kind==='video'?'Video':'Article / reading'}</span><span>{row.sources.map(s=>s==='breakpoint'?'Breakpoint':'Founders Kit').join(' · ')}</span>{row.delivered&&<span>Previously emailed</span>}<span>{row.status==='completed'?(row.kind==='video'?'Watched':'Read'):row.status}</span></div><h2 className="text-lg font-medium"><a className="hover:text-[#539bf5] underline decoration-[#444c56] underline-offset-4" href={row.canonicalUrl} target="_blank" rel="noopener noreferrer">{row.title} ↗</a></h2>{row.summary&&<p className="text-sm text-[#768390] leading-relaxed">{row.summary}</p>}<ItemStatusActions itemId={row.id} kind={row.kind} status={row.status} skipReason={row.skipReason} onChange={()=>void reload()}/></article>)}</div>
      {!data.items.length&&<p className="rounded border border-[#373e47] p-6">No items match these filters. Try another status or source.</p>}
      <div className="flex gap-3"><button className={button} disabled={!offset||loading} onClick={()=>setOffset(Math.max(0,offset-40))}>Previous</button><button className={button} disabled={offset+40>=data.total||loading} onClick={()=>setOffset(offset+40)}>Next</button></div>
    </>}
    {!signedOut&&!data&&!loading&&<button className={button} onClick={()=>void reload()}>Retry</button>}
  </div>;
}
