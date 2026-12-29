export type AccessBlock = 'RESTRICTED' | 'CANCELLED' | 'QUOTA_EXCEEDED';

export interface SubscriptionView {
  id: string;
  plan: string;
  status: 'ACTIVE' | 'RESTRICTED' | 'CANCELLED';
  restrictionReason: string | null;
  autoRenew: boolean;
  renewsAt: Date | null;
  usage: { count: number; quota: number | null };
  /** Everything that currently stops the customer from using the service. */
  accessBlocks: AccessBlock[];
}
