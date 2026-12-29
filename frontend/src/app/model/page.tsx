import type { Metadata } from 'next';
import { ModelReport } from '@/components/model-report';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'ML Model' };

export default function ModelPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="ML Model">
        A small classifier suggests what a message is about. The agent then checks the facts itself.
      </PageHeader>
      <ModelReport />
    </div>
  );
}
