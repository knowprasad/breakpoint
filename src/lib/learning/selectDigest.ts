import type { LearningItem, LearningProgress } from '@/types/learning';

export function selectDigestItems(
  items: LearningItem[],
  progress: LearningProgress[],
  delivered: string[],
  track: 'systems' | 'mindset' | 'both',
  limit = 3
): LearningItem[] {
  const excluded = new Set([
    ...delivered,
    ...progress.filter((p) => p.status !== 'new').map((p) => p.itemId)
  ]);

  const eligible = items.filter(
    (item) =>
      !excluded.has(item.id) &&
      (track === 'both' ||
        (track === 'mindset'
          ? item.sources.includes('founders-kit') ||
            /architecture|career|leadership|mindset|simplicity/.test(item.topicTags.join(' '))
          : item.sources.includes('breakpoint')))
  );

  const picked: LearningItem[] = [];
  const usedTags = new Set<string>();

  // Order: lead with a quick article (Founders Kit), then a Breakpoint video, then alternate,
  // preferring items whose primary topic hasn't appeared in this edition yet.
  for (let i = 0; i < limit; i++) {
    const source = i % 2 === 0 ? 'founders-kit' : 'breakpoint';
    const kind = i % 2 === 0 ? 'article' : 'video';
    const remaining = eligible.filter((x) => !picked.some((p) => p.id === x.id));
    if (!remaining.length) break;

    const freshTag = remaining.filter((x) => !x.topicTags[0] || !usedTags.has(x.topicTags[0]));
    const pool = freshTag.length ? freshTag : remaining;

    const next =
      pool.find((x) => x.sources.includes(source) && x.kind === kind) ||
      pool.find((x) => x.sources.includes(source)) ||
      pool.find((x) => x.kind === kind) ||
      pool[0];

    picked.push(next);
    if (next.topicTags[0]) usedTags.add(next.topicTags[0]);
  }

  return picked;
}
