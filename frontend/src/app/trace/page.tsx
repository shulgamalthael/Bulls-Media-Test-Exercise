import type { Metadata } from 'next';
import { TraceExplorer } from '@/components/trace-explorer';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Execution Trace' };

export default function TracePage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Execution Trace">
        Look inside a run: every step, tool call, duration and risk level. Private values are
        masked.
      </PageHeader>
      <TraceExplorer />
    </div>
  );
}
