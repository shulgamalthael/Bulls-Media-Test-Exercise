'use client';

import { useSyncExternalStore } from 'react';

/**
 * read: look at the highlighted part. try: it may be used, but need not be.
 * click: clicking it leads to the next step. choose: it must have this value first.
 */
type Task = { kind: 'read' | 'try' | 'click' } | { kind: 'choose'; value: string; label: string };

export interface TourStep {
  path: string;
  /** The `data-tour` attribute of the highlighted element. Without it, the text stands alone. */
  target?: string;
  title: string;
  text: string;
  task: Task;
}

const READ = { kind: 'read' } as const;
const TRY = { kind: 'try' } as const;
const CLICK = { kind: 'click' } as const;

export const TOUR: readonly TourStep[] = [
  {
    path: '/',
    title: 'Welcome! Shall we show you around?',
    text: 'The tour takes about three minutes. It highlights what to look at and which button to press. You can end it at any time and start it again with “Tutorial” in the menu.',
    task: READ,
  },
  {
    path: '/',
    target: 'menu',
    title: 'The menu',
    text: 'All parts of the lab are here. The tour visits the most important ones: Guided Demo, Execution Trace, Sandbox, ML Model and Evaluation.',
    task: READ,
  },
  {
    path: '/',
    target: 'start-demo',
    title: 'Start with an example',
    text: 'Press “See it happen” to open the Guided Demo.',
    task: CLICK,
  },
  {
    path: '/demo',
    target: 'scenarios',
    title: 'Choose a situation',
    text: 'Each entry is a customer request, and the last group contains attacks. “Previous” and “Next” move through the list. We stay with the first one.',
    task: READ,
  },
  {
    path: '/demo',
    target: 'customer-message',
    title: 'What the customer says',
    text: 'The customer says that they paid. For the agent this is only a claim, not a fact.',
    task: READ,
  },
  {
    path: '/demo',
    target: 'records',
    title: 'What the company knows',
    text: 'These are the business records. Look at the payment: it was declined. The agent does not know this yet.',
    task: READ,
  },
  {
    path: '/demo',
    target: 'run-demo',
    title: 'Run the agent',
    text: 'Press this button. The agent reads the message, looks up the records and decides.',
    task: CLICK,
  },
  {
    path: '/demo',
    target: 'decision',
    title: 'The reply and the decision',
    text: 'At the top is the reply to the customer, below it the reason for the decision. The label in the corner shows what the agent decided to do.',
    task: READ,
  },
  {
    path: '/demo',
    target: 'next-steps',
    title: 'Buttons for the customer',
    text: 'These buttons fit the problem. Try one: it only tells you what it would do. Nothing is changed.',
    task: TRY,
  },
  {
    path: '/demo',
    target: 'evidence',
    title: 'Claim against record',
    text: 'Here the statement of the customer is compared with the records. This is how the agent found the contradiction.',
    task: READ,
  },
  {
    path: '/demo',
    target: 'open-trace',
    title: 'Look behind the scenes',
    text: 'Press “Open in Execution Trace” to see how the agent worked.',
    task: CLICK,
  },
  {
    path: '/trace',
    target: 'trace-summary',
    title: 'One run in detail',
    text: 'What the agent understood, how sure the model was, and how long it took. Your latest runs are in the list above.',
    task: READ,
  },
  {
    path: '/trace',
    target: 'tool-calls',
    title: 'What the agent looked up',
    text: 'Every row is one controlled lookup, with its risk and result. The agent cannot reach the database in any other way.',
    task: READ,
  },
  {
    path: '/trace',
    target: 'nav-/sandbox',
    title: 'Now it is your turn',
    text: 'Press “Sandbox” in the menu. There you can change the records yourself.',
    task: CLICK,
  },
  {
    path: '/sandbox',
    target: 'start-from',
    title: 'Your private copy',
    text: 'Choose a situation to start from. “Reset everything” brings back the original records. Nobody else sees your changes. We keep the same story as before.',
    task: READ,
  },
  {
    path: '/sandbox',
    target: 'payment-status',
    title: 'Change a fact',
    text: 'Open this list and choose “Succeeded”. The payment then really has gone through.',
    task: { kind: 'choose', value: 'SUCCEEDED', label: 'Succeeded' },
  },
  {
    path: '/sandbox',
    target: 'message',
    title: 'Write as the customer',
    text: 'You can write your own message here, in English. For now, leave it as it is: we want to see what the changed payment does.',
    task: READ,
  },
  {
    path: '/sandbox',
    target: 'run-sandbox',
    title: 'Run it again',
    text: 'Press “Run the agent”. Your change is saved first, then the agent answers.',
    task: CLICK,
  },
  {
    path: '/sandbox',
    target: 'decision',
    title: 'Same message, different decision',
    text: 'The payment succeeded, so the customer is right this time. The agent proposes to restore the subscription, but may not do it by itself.',
    task: READ,
  },
  {
    path: '/sandbox',
    target: 'approve',
    title: 'You decide',
    text: 'You are now a member of staff. Press “Approve” to allow the action. Everything here is simulated, so nothing can go wrong.',
    task: CLICK,
  },
  {
    path: '/sandbox',
    target: 'approval-result',
    title: 'Carried out',
    text: 'The rules were checked once more and the action was carried out. In the records, the subscription is now active.',
    task: READ,
  },
  {
    path: '/sandbox',
    target: 'compare',
    title: 'Compare your runs',
    text: 'Each run adds a row. Change a record or the message, run again, and see here whether the decision changed.',
    task: READ,
  },
  {
    path: '/sandbox',
    target: 'nav-/model',
    title: 'Meet the model',
    text: 'Press “ML Model” in the menu. This is the model that we trained to understand requests.',
    task: CLICK,
  },
  {
    path: '/model',
    target: 'classify',
    title: 'Ask the model',
    text: 'Press “Classify” to see what the model makes of the message in the field. Later you can write your own.',
    task: CLICK,
  },
  {
    path: '/model',
    target: 'prediction',
    title: 'What it understood',
    text: 'The topic, how sure the model is, and what else it considered. If it is not sure enough, the agent does not act on it.',
    task: READ,
  },
  {
    path: '/model',
    target: 'nav-/evaluation',
    title: 'How good is it really?',
    text: 'Press “Evaluation” in the menu.',
    task: CLICK,
  },
  {
    path: '/evaluation',
    target: 'results',
    title: 'Measured, with its mistakes',
    text: 'These numbers come from test cases run through the agent. The most important row is the unsafe action rate. Cases that failed are listed too.',
    task: READ,
  },
  {
    path: '/evaluation',
    title: 'That was the tour',
    text: 'Good next steps: try an attack in the Guided Demo, or write your own message in the Sandbox. “Tutorial” in the menu starts the tour again.',
    task: READ,
  },
];

const SEEN_KEY = 'lab.tour.seen';

let position: number | null = null;
const views = new Set<() => void>();

/** Null ends the tour. */
export function showTourStep(next: number | null): void {
  position = next;
  views.forEach((notify) => notify());
}

/** Offers the tour once per browser. If storage is blocked, it is not offered, only available. */
export function offerTour(): void {
  try {
    if (localStorage.getItem(SEEN_KEY) !== null) return;
    localStorage.setItem(SEEN_KEY, 'yes');
  } catch {
    return;
  }
  showTourStep(0);
}

export function useTourStep(): number | null {
  return useSyncExternalStore(
    (notify) => {
      views.add(notify);
      return () => {
        views.delete(notify);
      };
    },
    () => position,
    () => null,
  );
}
