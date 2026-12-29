'use client';

import { useEffect, useRef } from 'react';
import { formatTime } from '@/lib/format';

/** Tells a visitor that the language model's limit is reached and what happens instead. */
export function QuotaDialog({ resetsAt, onClose }: { resetsAt: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="quota-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded border border-line bg-surface p-6 text-ink backdrop:bg-black/50"
    >
      <h2 id="quota-title" className="text-lg font-semibold">
        The language model has run out of tokens
      </h2>
      <div className="mt-3 space-y-3 text-sm">
        <p>
          Its free limit is used up for now. Your message was still answered, by the project’s own
          model and fixed rules. You can keep using the sandbox.
        </p>
        <p>
          The language model is expected back after{' '}
          <time dateTime={resetsAt}>{formatTime(resetsAt)}</time>.
        </p>
      </div>
      <form method="dialog" className="mt-5">
        <button className="rounded border border-accent bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90">
          Continue with our own model
        </button>
      </form>
    </dialog>
  );
}
