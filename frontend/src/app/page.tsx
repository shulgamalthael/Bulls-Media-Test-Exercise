import Link from 'next/link';
import { SystemStatus } from '@/components/system-status';

const PIPELINE = [
  ['Understand', 'A trained classifier identifies what the customer wants.'],
  ['Plan', 'The agent works out which business records it needs.'],
  ['Verify', 'Controlled tools read those records and compare them with the claim.'],
  ['Decide', 'Safety rules limit what the agent may do or must escalate.'],
  ['Explain', 'The customer gets an answer based on the verified facts.'],
] as const;

export default function OverviewPage() {
  return (
    <div className="space-y-10">
      <div className="max-w-3xl space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">
          A support agent that checks the records before it acts
        </h1>
        <p className="text-lg text-muted">
          A customer writes: “I paid for Premium yesterday, but my account is still restricted.” The
          database shows that the payment was declined. A chatbot that trusts the message would
          unlock the account. This agent finds the contradiction, leaves the account restricted and
          explains why.
        </p>
        <p className="flex flex-wrap gap-3">
          <Link
            href="/demo"
            data-tour="start-demo"
            className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            See it happen
          </Link>
          <Link
            href="/sandbox"
            className="rounded border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-canvas"
          >
            Change the records yourself
          </Link>
        </p>
      </div>

      <section aria-labelledby="pipeline-heading">
        <h2 id="pipeline-heading" className="font-semibold">
          How a request is handled
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map(([title, text], index) => (
            <li key={title} className="rounded border border-line bg-surface p-4">
              <p className="font-medium text-accent">
                {index + 1}. {title}
              </p>
              <p className="mt-2 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="max-w-3xl text-sm text-muted">
        This is a technical demonstration with invented customers and records. How often the agent
        is right, including where it fails, is shown under{' '}
        <Link href="/evaluation" className="text-accent underline">
          Evaluation
        </Link>
        .
      </p>

      <SystemStatus />
    </div>
  );
}
