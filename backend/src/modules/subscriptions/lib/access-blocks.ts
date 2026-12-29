import type { AccessBlock, SubscriptionView } from '../types';

export function accessBlocks({
  status,
  usage,
}: Pick<SubscriptionView, 'status' | 'usage'>): AccessBlock[] {
  const blocks: AccessBlock[] = [];
  if (status !== 'ACTIVE') blocks.push(status);
  if (usage.quota !== null && usage.count >= usage.quota) blocks.push('QUOTA_EXCEEDED');
  return blocks;
}
