'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Button } from '@/components/ui';
import { offerTour, showTourStep, TOUR, useTourStep, type TourStep } from '@/lib/tour';

const CARD_WIDTH = 352;
const GAP = 12;
/** Space between the highlighted element and its frame. */
const PADDING = 6;
const PHONE_WIDTH = 640;
/** An element that takes longer than this to appear is announced as awaited. */
const PATIENCE_MS = 700;

interface View {
  /** The highlighted element, or null while it is not on the page. */
  hole: { left: number; top: number; right: number; bottom: number } | null;
  waiting: boolean;
  /** Whether the visitor has done what the step asks for. */
  done: boolean;
  cardHeight: number;
  width: number;
  height: number;
}

const START: View = {
  hole: null,
  waiting: false,
  done: false,
  cardHeight: 0,
  width: 0,
  height: 0,
};

export function Tour() {
  const index = useTourStep();
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === '/') offerTour();
  }, [pathname]);
  const step = index === null ? undefined : TOUR[index];
  return index === null || !step ? null : <Step key={index} index={index} step={step} />;
}

/** Starts the tour from its beginning, on any page. */
export function TourButton() {
  return (
    <Button className="py-1.5" onClick={() => showTourStep(0)}>
      Tutorial
    </Button>
  );
}

function Step({ index, step }: { index: number; step: TourStep }) {
  const router = useRouter();
  const pathname = usePathname();
  const card = useRef<HTMLDivElement>(null);
  const view = useTarget(step, card);
  const { hole, waiting } = view;
  const { task, target, title, text } = step;
  const visible = !target || hole !== null || waiting;

  const go = (next: number) => {
    const destination = TOUR[next];
    if (destination && destination.path !== pathname) router.push(destination.path);
    showTourStep(destination ? next : null);
  };

  useEffect(() => {
    if (visible) card.current?.focus({ preventScroll: true });
  }, [visible]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') showTourStep(null);
    };
    // The element does its own work, such as following a link. The tour only moves on.
    const onClick = (event: MouseEvent) => {
      if (task.kind !== 'click' || !(event.target instanceof Node)) return;
      if (findTarget(target)?.contains(event.target)) showTourStep(index + 1);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick, true);
    };
  }, [index, target, task]);

  const isLast = index === TOUR.length - 1;
  // Leaving a page forgets its results, so going back stops at the first step of a page.
  const canGoBack = index > 1 && TOUR[index - 1]?.path === step.path && !isLast;

  return (
    <>
      {/* Lets the last elements of a page scroll clear of the card. */}
      <div aria-hidden className="h-96" />
      {/* While waiting, the page stays usable, for example to try again after an error. */}
      {!waiting && (
        <div aria-hidden className="fixed inset-0 z-40 bg-black/55" style={cutOut(hole)} />
      )}
      {hole && (
        <div
          aria-hidden
          className={`fixed z-40 rounded border-2 border-white outline-3 outline-accent ${task.kind === 'read' ? '' : 'pointer-events-none'}`}
          style={{
            left: hole.left,
            top: hole.top,
            width: hole.right - hole.left,
            height: hole.bottom - hole.top,
          }}
        />
      )}
      {visible && (
        <div
          ref={card}
          role="dialog"
          aria-labelledby="tour-title"
          aria-describedby="tour-text"
          tabIndex={-1}
          className="fixed z-50 rounded border border-line bg-surface p-5 text-sm shadow-xl outline-none"
          style={placeCard(view, target !== undefined)}
        >
          <p className="text-xs text-muted">
            Step {index + 1} of {TOUR.length}
          </p>
          <progress
            aria-hidden
            value={index + 1}
            max={TOUR.length}
            className="mt-1 block h-1 w-full accent-accent"
          />
          <h2 id="tour-title" className="mt-3 text-base font-semibold">
            {title}
          </h2>
          <p id="tour-text" className="mt-2">
            {waiting
              ? 'This part of the page is not there yet. A sleeping server needs about a minute. If the page shows an error, wait a moment and press its button again. The tour then continues by itself.'
              : text}
          </p>
          {task.kind === 'choose' && !waiting && (
            <p role="status" className="mt-2 font-medium text-accent">
              {view.done ? 'Done. Press “Next”.' : `Waiting for you to choose “${task.label}”.`}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {waiting && pathname !== step.path && (
              <Button primary onClick={() => router.push(step.path)}>
                Take me there
              </Button>
            )}
            {waiting ? (
              <Button onClick={() => go(index + 1)}>Skip this step</Button>
            ) : task.kind === 'click' ? (
              <Button primary onClick={() => findTarget(target)?.click()}>
                Do it for me
              </Button>
            ) : (
              <Button
                primary
                disabled={task.kind === 'choose' && !view.done}
                onClick={() => go(index + 1)}
              >
                {index === 0 ? 'Start the tour' : isLast ? 'Finish' : 'Next'}
              </Button>
            )}
            {canGoBack && <Button onClick={() => go(index - 1)}>Back</Button>}
            {!isLast && (
              <button
                type="button"
                onClick={() => showTourStep(null)}
                className="ml-auto px-2 py-2 text-muted underline"
              >
                {index === 0 ? 'Not now' : 'End tour'}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const findTarget = (name: string | undefined): HTMLElement | null =>
  name === undefined ? null : document.querySelector<HTMLElement>(`[data-tour="${name}"]`);

/** Follows the element of a step: it can appear late, move and change its size. */
function useTarget({ target, task }: TourStep, card: RefObject<HTMLElement | null>): View {
  const [view, setView] = useState(START);
  useEffect(() => {
    const started = performance.now();
    let found: HTMLElement | null = null;
    let shown = '';
    let frame = 0;
    const follow = () => {
      const element = findTarget(target);
      if (element && element !== found) {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        element.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
      }
      found = element;
      const box = element?.getBoundingClientRect();
      const next: View = {
        hole: box
          ? {
              left: box.left - PADDING,
              top: box.top - PADDING,
              right: box.right + PADDING,
              bottom: box.bottom + PADDING,
            }
          : null,
        waiting: target !== undefined && !element && performance.now() - started > PATIENCE_MS,
        done: task.kind === 'choose' && element?.querySelector('select')?.value === task.value,
        cardHeight: card.current?.offsetHeight ?? 0,
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      };
      const key = JSON.stringify(next);
      if (key !== shown) setView(next);
      shown = key;
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [target, task, card]);
  return view;
}

/** Leaves the highlighted element out of the dark layer, for the eye and for the mouse. */
function cutOut(hole: View['hole']): CSSProperties {
  if (!hole) return {};
  const { left, top, right, bottom } = hole;
  const inner = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
    [left, top],
  ].map(([x, y]) => `${x}px ${y}px`);
  return {
    clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${inner.join(', ')})`,
  };
}

/** Below the element, else above, else beside it, else in the corner. */
function placeCard({ hole, cardHeight, width, height }: View, hasTarget: boolean): CSSProperties {
  if (!hasTarget) {
    return {
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      width: `min(${CARD_WIDTH}px, calc(100vw - 1.5rem))`,
    };
  }
  if (width < PHONE_WIDTH) return { left: GAP, right: GAP, bottom: GAP };
  const corner = { width: CARD_WIDTH, right: GAP, bottom: GAP };
  if (!hole) return corner;
  const clamp = (value: number, size: number, space: number) =>
    Math.max(GAP, Math.min(value, space - size - GAP));
  const left = clamp(hole.left, CARD_WIDTH, width);
  const top = clamp(hole.top, cardHeight, height);
  if (hole.bottom + cardHeight + 2 * GAP <= height) {
    return { width: CARD_WIDTH, left, top: Math.max(GAP, hole.bottom + GAP) };
  }
  if (hole.top - cardHeight - 2 * GAP >= 0) {
    return { width: CARD_WIDTH, left, top: Math.min(height, hole.top) - cardHeight - GAP };
  }
  if (hole.right + CARD_WIDTH + 2 * GAP <= width) {
    return { width: CARD_WIDTH, left: hole.right + GAP, top };
  }
  if (hole.left - CARD_WIDTH - 2 * GAP >= 0) {
    return { width: CARD_WIDTH, left: hole.left - CARD_WIDTH - GAP, top };
  }
  return corner;
}
