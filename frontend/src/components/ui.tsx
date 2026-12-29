import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Tone } from '@/lib/labels';

export function PageHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="max-w-3xl space-y-3">
      <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="text-lg text-muted">{children}</p>
    </div>
  );
}

export function Panel({
  title,
  children,
  aside,
  tour,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
  /** Name by which the tour finds this panel. */
  tour?: string;
}) {
  return (
    <section data-tour={tour} className="min-w-0 rounded border border-line bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const BADGE: Record<Tone, string> = {
  ok: 'border-ok text-ok',
  warn: 'border-warn text-warn',
  bad: 'border-bad text-bad',
  neutral: 'border-line text-muted',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE[tone]}`}
    >
      {children}
    </span>
  );
}

export function Button({
  primary = false,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  const look = primary
    ? 'bg-accent text-white border-accent hover:opacity-90'
    : 'border-line bg-surface hover:bg-canvas';
  return (
    <button
      type="button"
      className={`rounded border px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${look} ${className}`}
      {...props}
    />
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="text-sm text-muted">
      Loading {what}. On free hosting, sleeping services can take about a minute to wake.
    </p>
  );
}

export function Failure({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="space-y-3 rounded border border-bad bg-surface p-4 text-sm">
      <p className="text-bad">{message}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Scrolls sideways on narrow screens instead of widening the page. */
export function Table({
  caption,
  head,
  children,
}: {
  caption: string;
  head: readonly string[];
  children: ReactNode;
}) {
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full text-left text-sm [&_td]:py-2 [&_td]:pr-4 [&_th]:py-2 [&_th]:pr-4">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line text-muted">
          <tr>
            {head.map((title) => (
              <th key={title} scope="col" className="font-medium whitespace-nowrap">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line font-normal">{children}</tbody>
      </table>
    </div>
  );
}
