import type { Metadata } from 'next';
import { SandboxLab } from '@/components/sandbox-lab';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Sandbox' };

export default function SandboxPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Sandbox">
        Change what the company has on file, run the same message again, and see whether the
        decision changes for the right reason.
      </PageHeader>
      <SandboxLab />
    </div>
  );
}
