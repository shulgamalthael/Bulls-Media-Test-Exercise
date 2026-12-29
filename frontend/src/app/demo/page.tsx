import type { Metadata } from 'next';
import { GuidedDemo } from '@/components/guided-demo';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Guided Demo' };

export default function DemoPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Guided Demo">
        Follow real requests from the message to the decision. Everything is computed live on
        synthetic records.
      </PageHeader>
      <GuidedDemo />
    </div>
  );
}
