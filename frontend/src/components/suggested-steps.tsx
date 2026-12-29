'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import type { SuggestedStep } from '@/lib/types';

/** The buttons a customer would see below the reply. They only say what they would do. */
export function SuggestedSteps({ steps }: { steps: readonly SuggestedStep[] }) {
  const [chosen, setChosen] = useState<SuggestedStep | null>(null);
  if (steps.length === 0) return null;
  return (
    <div data-tour="next-steps" className="mt-4">
      <p className="text-sm text-muted">What the customer can do next (simulated)</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {steps.map((step) => (
          <Button
            key={step.code}
            aria-pressed={chosen?.code === step.code}
            className={chosen?.code === step.code ? 'border-accent text-accent' : ''}
            onClick={() => setChosen(step)}
          >
            {step.label}
          </Button>
        ))}
      </div>
      <p role="status" className="mt-2 text-sm">
        {chosen && `Simulation: ${chosen.effect} Nothing was changed.`}
      </p>
    </div>
  );
}
