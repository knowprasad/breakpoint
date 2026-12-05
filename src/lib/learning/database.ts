import { getCloudflareContext } from '@opennextjs/cloudflare';
import { LearningStore, type LearningDatabase } from './store';

export async function getLearningStore() {
  const { env } = await getCloudflareContext({ async: true });
  const db = (env as unknown as { LEARNING_DB?: LearningDatabase }).LEARNING_DB;
  if (!db) throw new Error('LEARNING_DB is not configured; see docs/learning-queue.md');
  return new LearningStore(db);
}
