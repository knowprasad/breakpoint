import founders from '../../../data/founders-kit.json';
import videos from '../../../public/data/videos.json';
import { getAllResources } from '@/lib/db';
import type { LearningItem } from '@/types/learning';
import { canonicalizeUrl, learningId } from './identity';

export function mergeLearningItems(items: LearningItem[]): LearningItem[] {
  const merged = new Map<string, LearningItem>();
  for (const item of items) {
    const canonicalUrl = canonicalizeUrl(item.canonicalUrl);
    const id = learningId(canonicalUrl);
    const old = merged.get(id);
    merged.set(id, old ? { ...old, sources: [...new Set([...old.sources, ...item.sources])], topicTags: [...new Set([...old.topicTags,...item.topicTags])] } : { ...item,id,canonicalUrl });
  }
  return [...merged.values()];
}
let cache: LearningItem[] | undefined;
export function listLearningItems(): LearningItem[] {
  if (cache) return cache;
  const items: LearningItem[] = [];
  for (const video of videos) {
    const url = `https://youtube.com/watch?v=${video.vid}`;
    items.push({ id: learningId(url), canonicalUrl: url, title: video.title, kind: 'video', sources: ['breakpoint'], topicTags: [video.primary_topic || '',...(video.tags || [])].filter(Boolean), summary: video.summary, appPath: `/watch/${video.vid}` });
  }
  for (const resource of getAllResources()) {
    if (!/^https?:\/\//.test(resource.url)) continue;
    items.push({ id: learningId(resource.url), canonicalUrl: resource.url, title: resource.title, kind: resource.type === 'talk' ? 'video' : 'article', sources: ['breakpoint'], topicTags: [resource.primary_topic,...resource.tags], summary: resource.summary, appPath: `/resources/${resource.id}` });
  }
  for (const item of founders.items) items.push({ id: learningId(item.url), canonicalUrl: item.url, title: item.title, kind: item.kind === 'video' ? 'video' : 'article', sources: ['founders-kit'], topicTags: item.topicTags });
  cache = mergeLearningItems(items);
  return cache;
}
export function getLearningItem(id: string) { return listLearningItems().find(item=>item.id===id); }
