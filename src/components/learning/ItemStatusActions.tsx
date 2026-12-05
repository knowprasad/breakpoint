'use client';
import { useState } from 'react';
import type { LearningStatus, SkipReason } from '@/types/learning';
import { SKIP_REASONS } from '@/types/learning';
interface Props { itemId:string; kind:'article'|'video'; status:LearningStatus; skipReason?:SkipReason|null; onChange:()=>void; }
export function ItemStatusActions({itemId,kind,status,skipReason,onChange}:Props) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [undo,setUndo]=useState<{status:LearningStatus;skipReason?:SkipReason|null}|null>(null);
  async function mark(next:LearningStatus,reason?:SkipReason|null,isUndo=false) {
    setBusy(true);setError('');
    try {
      const res=await fetch('/api/learning',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({itemId,status:next,skipReason:reason})});
      const data=await res.json();if(!res.ok)throw new Error(data.error);
      setUndo(isUndo?null:{status,skipReason});onChange();
    }catch(e){setError(e instanceof Error?e.message:'Could not save. Try again.');}finally{setBusy(false);}
  }
  return <div className="space-y-2"><div className="flex flex-wrap gap-2">
    {(['completed','later','skipped'] as const).map(s=><button key={s} disabled={busy} aria-pressed={status===s} onClick={()=>mark(s)} className={`rounded-md border px-3 py-2 text-sm disabled:opacity-50 ${status===s?'border-[#539bf5] text-[#539bf5] bg-[#539bf5]/10':'border-[#444c56] hover:border-[#adbac7]'}`}>{s==='completed'?(kind==='video'?'Watched':'Read'):s==='later'?'Later':'Skip'}</button>)}
    {(undo||status!=='new')&&<button disabled={busy} onClick={()=>mark(undo?.status||'new',undo?.skipReason,true)} className="px-3 py-2 text-sm underline">Undo</button>}
    {status==='skipped'&&<select aria-label="Skip reason (optional)" disabled={busy} value={skipReason||''} onChange={e=>mark('skipped',(e.target.value||null) as SkipReason|null)} className="max-w-full rounded border border-[#444c56] bg-[#1c2128] px-2 py-2 text-sm"><option value="">Reason (optional)</option>{SKIP_REASONS.map(r=><option key={r}>{r}</option>)}</select>}
  </div><p role="status" className="text-sm text-[#f47067]">{error|| (busy?'Saving…':'')}</p></div>;
}
