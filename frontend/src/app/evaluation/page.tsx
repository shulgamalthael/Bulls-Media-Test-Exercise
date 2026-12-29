import type { Metadata } from 'next';
import { EvaluationReport } from '@/components/evaluation-report';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Evaluation' };

export default function EvaluationPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Evaluation">
        What the complete agent gets right and wrong, measured by running every scenario through the
        live system.
      </PageHeader>
      <EvaluationReport />
    </div>
  );
}
