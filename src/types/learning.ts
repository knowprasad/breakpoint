export const LEARNING_STATUSES = ['new', 'completed', 'later', 'skipped'] as const;
export type LearningStatus = typeof LEARNING_STATUSES[number];
export const SKIP_REASONS = ['not relevant', 'already know this', 'too advanced', 'too long', 'other'] as const;
export type SkipReason = typeof SKIP_REASONS[number];
export interface LearningItem {
  id: string;
  canonicalUrl: string;
  title: string;
  kind: 'article' | 'video';
  sources: ('breakpoint' | 'founders-kit')[];
  topicTags: string[];
  summary?: string;
  appPath?: string;
}
export interface LearningProgress {
  itemId: string;
  status: LearningStatus;
  skipReason: SkipReason | null;
  updatedAt: string;
}
