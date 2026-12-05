import type { LearningItem, LearningProgress } from '@/types/learning';
export function selectDigestItems(items: LearningItem[], progress: LearningProgress[], delivered: string[], track: 'systems' | 'mindset' | 'both', limit = 4): LearningItem[] {
  const excluded = new Set([...delivered,...progress.filter(p=>p.status !== 'new').map(p=>p.itemId)]);
  const eligible = items.filter(item=> !excluded.has(item.id) && (track === 'both' || (track === 'mindset' ? item.sources.includes('founders-kit') || /architecture|career|leadership|mindset|simplicity/.test(item.topicTags.join(' ')) : item.sources.includes('breakpoint'))));
  const picked: LearningItem[] = [];
  // Alternate eligible sources and prefer a mix of articles and videos without forcing unavailable content.
  for (let i=0;i<limit;i++) {
    const source = i%2 ? 'founders-kit' : 'breakpoint';
    const kind = i%2 ? 'article' : 'video';
    const remaining = eligible.filter(x=>!picked.some(p=>p.id===x.id));
    const next = remaining.find(x=>x.sources.includes(source) && x.kind===kind) || remaining.find(x=>x.sources.includes(source)) || remaining[0];
    if (!next) break;
    picked.push(next);
  }
  return picked;
}
