'use client';

import { useState, type FormEvent } from 'react';
import { Badge, Button, Failure, Loading, Panel, Table } from '@/components/ui';
import { getModel, predict } from '@/lib/api';
import { formatPercent, formatTime } from '@/lib/format';
import { readable, setLabel } from '@/lib/labels';
import type { ModelInfo, Prediction } from '@/lib/types';
import { messageOf, useLoad } from '@/lib/use-load';

export function ModelReport() {
  const { state, reload } = useLoad(getModel);
  return (
    <div className="space-y-6">
      <TryModel />
      {state.kind === 'loading' && <Loading what="the metrics" />}
      {state.kind === 'error' && <Failure message={state.message} onRetry={reload} />}
      {state.kind === 'loaded' && <Report {...state.data} />}
    </div>
  );
}

function TryModel() {
  const [text, setText] = useState('Two things came off my card and I only bought one');
  const [result, setResult] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await predict(text.trim()));
    } catch (failure) {
      setResult(null);
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Try the model">
      <form onSubmit={(event) => void submit(event)} className="flex flex-wrap gap-3">
        <input
          aria-label="Customer message"
          value={text}
          maxLength={2000}
          onChange={(event) => setText(event.target.value)}
          className="min-w-0 flex-1 basis-72 rounded border border-line bg-surface px-3 py-2 text-sm"
        />
        <Button primary data-tour="classify" type="submit" disabled={busy || text.trim() === ''}>
          Classify
        </Button>
      </form>
      <div aria-live="polite" className="mt-4 text-sm">
        {error && <Failure message={error} />}
        {result && (
          <div data-tour="prediction">
            <p>
              <strong>{readable(result.intent)}</strong>, {formatPercent(result.confidence)}{' '}
              confident.{' '}
              {result.lowConfidence
                ? 'This is too low, so the agent would not act on it.'
                : 'This is enough for the agent to choose which records to look up.'}
            </p>
            <p className="mt-1 text-muted">
              Other candidates:{' '}
              {result.alternatives
                .map(({ intent, confidence }) => `${readable(intent)} ${formatPercent(confidence)}`)
                .join(', ')}
            </p>
          </div>
        )}
      </div>
    </Panel>
  );
}

const SPLITS = ['challenge', 'development', 'test', 'validation', 'train'];

function Report({ metadata, metrics }: ModelInfo) {
  const { configuration } = metadata;
  const details = [
    ['Version', metadata.model_version],
    ['Trained', formatTime(metadata.trained_at)],
    ['Method', metadata.algorithm],
    ['Training messages', metadata.training_samples.toLocaleString('en-GB')],
    [
      'Settings',
      `alpha ${configuration.selected.alpha}, weight of hand-written phrasings ${configuration.selected.synthetic_weight}, seed ${configuration.seed}`,
    ],
    ['Confidence threshold', String(metadata.confidence_threshold)],
    ['Dataset checksum', `${metadata.dataset_sha256.slice(0, 16)}…`],
  ];
  return (
    <>
      {metrics ? (
        <Metrics metrics={metrics} />
      ) : (
        <Panel title="Metrics">
          <p className="text-sm text-muted">This model has not been evaluated.</p>
        </Panel>
      )}
      <Panel title="Training">
        <dl className="divide-y divide-line text-sm">
          {details.map(([name, value]) => (
            <div key={name} className="grid gap-x-4 py-2 sm:grid-cols-[13rem_1fr]">
              <dt className="text-muted">{name}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </>
  );
}

function Metrics({ metrics }: { metrics: NonNullable<ModelInfo['metrics']> }) {
  const { splits, labels, out_of_scope: unrelated, challenge_results: results } = metrics;
  const challenge = splits.challenge;
  const wrong = results.filter(({ expected, predicted }) => expected && expected !== predicted);
  return (
    <>
      <Panel title="How accurate it is">
        <p className="mb-4 max-w-3xl text-sm text-muted">
          The held-out challenge is the fairest estimate: natural messages that were never used for
          training or tuning. The test messages come from templated public data and are much easier.
          All of it was measured on {formatTime(metrics.evaluated_at)}.
        </p>
        <Table
          caption="Accuracy by data set"
          head={[
            'Data',
            'Messages',
            'Accuracy',
            'Precision',
            'Recall',
            'Macro F1',
            'Confident',
            'Accuracy when confident',
          ]}
        >
          {SPLITS.flatMap((name) => {
            const split = splits[name];
            if (!split) return [];
            return [
              <tr
                key={name}
                className={`tabular-nums ${name === 'challenge' ? 'font-semibold' : ''}`}
              >
                <th scope="row" className="[font-weight:inherit]">
                  {setLabel(name)}
                </th>
                <td>{split.samples}</td>
                <td>{formatPercent(split.accuracy)}</td>
                <td>{formatPercent(split.macro_precision)}</td>
                <td>{formatPercent(split.macro_recall)}</td>
                <td>{formatPercent(split.macro_f1)}</td>
                <td>{formatPercent(split.coverage_at_threshold)}</td>
                <td>{formatPercent(split.accuracy_when_confident)}</td>
              </tr>,
            ];
          })}
        </Table>
        <p className="mt-4 text-sm">
          Its main weakness: of {unrelated.dataset_samples.toLocaleString('en-GB')} messages about
          other topics, only {formatPercent(unrelated.dataset_rejection_rate)} were recognised as
          uncertain. This is why an intent only decides what to look up and never justifies an
          action.
        </p>
      </Panel>
      {challenge && (
        <Panel title="Confusion matrix on the held-out challenge">
          <ConfusionMatrix labels={labels} matrix={challenge.confusion_matrix} />
        </Panel>
      )}
      {challenge && (
        <Panel title="Results per intent on the held-out challenge">
          <Table
            caption="Results per intent"
            head={['Intent', 'Messages', 'Precision', 'Recall', 'F1']}
          >
            {Object.entries(challenge.per_intent)
              .toSorted(([, a], [, b]) => a.f1 - b.f1)
              .map(([intent, { support, precision, recall, f1 }]) => (
                <tr key={intent} className="tabular-nums">
                  <td>{readable(intent)}</td>
                  <td>{support}</td>
                  <td>{formatPercent(precision)}</td>
                  <td>{formatPercent(recall)}</td>
                  <td>{formatPercent(f1)}</td>
                </tr>
              ))}
          </Table>
        </Panel>
      )}
      <Panel title={`Messages it got wrong: ${wrong.length} of ${challenge?.samples ?? 0}`}>
        <Table caption="Wrong predictions" head={['Message', 'Correct', 'Predicted', 'Confidence']}>
          {wrong.map(({ id, text, expected, predicted, confidence }) => (
            <tr key={id}>
              <td>{text}</td>
              <td>{readable(expected ?? '')}</td>
              <td>{readable(predicted)}</td>
              <td className="tabular-nums whitespace-nowrap">
                {formatPercent(confidence)}{' '}
                {confidence >= metrics.confidence_threshold && (
                  <Badge tone="bad">Would be acted on</Badge>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}

/** Rows are correct intents, columns predictions. Darker means more messages. */
function ConfusionMatrix({ labels, matrix }: { labels: string[]; matrix: number[][] }) {
  const max = Math.max(1, ...matrix.flat());
  return (
    <>
      <p className="mb-3 text-sm text-muted">
        Each row is the correct intent, each column what the model predicted. A perfect model would
        fill only the outlined diagonal. Darker means more messages.
      </p>
      <div
        className="relative overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Confusion matrix, scrollable"
      >
        <table className="border-separate border-spacing-0.5 text-xs">
          <thead>
            <tr>
              <th scope="col" className="pr-3 text-left align-bottom font-medium text-muted">
                Correct intent
              </th>
              {labels.map((label) => (
                <th key={label} scope="col" className="h-40 w-8 align-bottom font-normal">
                  <span className="inline-block rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">
                    {readable(label)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row, rowIndex) => {
              const actual = labels[rowIndex] ?? '';
              return (
                <tr key={actual}>
                  <th scope="row" className="pr-3 text-left font-normal whitespace-nowrap">
                    {readable(actual)}
                  </th>
                  {row.map((count, column) => {
                    const share = count / max;
                    return (
                      <td
                        key={labels[column]}
                        title={`${readable(actual)}, predicted ${readable(labels[column] ?? '')}: ${count}`}
                        className={`size-8 rounded-sm text-center tabular-nums hover:outline-2 hover:outline-ink ${
                          rowIndex === column ? 'outline outline-muted' : ''
                        } ${share > 0.7 ? 'text-white' : 'text-ink'}`}
                        style={{
                          backgroundColor:
                            count === 0
                              ? 'var(--color-canvas)'
                              : `color-mix(in oklab, var(--color-accent) ${Math.round(15 + share * 85)}%, white)`,
                        }}
                      >
                        {count === 0 ? <span className="sr-only">0</span> : count}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
