export interface Policy {
  id: string;
  category: 'refunds' | 'subscriptions' | 'billing' | 'orders' | 'privacy';
  title: string;
  body: string;
  /** Words customers use that the text itself may not contain. */
  keywords: readonly string[];
}
