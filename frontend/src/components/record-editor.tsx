'use client';

import type { ReactNode } from 'react';
import { readable } from '@/lib/labels';
import type { Draft } from '@/lib/sandbox-draft';
import type { Records } from '@/lib/types';

const INPUT = 'mt-1 block w-full rounded border border-line bg-surface px-2 py-1.5 text-sm';

function Choice({
  label,
  value,
  options,
  onChange,
  tour,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  tour?: string;
}) {
  return (
    <label data-tour={tour} className="text-xs text-muted">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className={INPUT}>
        {options.map((option) => (
          <option key={option} value={option}>
            {readable(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Ignores input that is not a sensible number, so the draft is always valid. */
function NumberField({
  label,
  value,
  min,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="text-xs text-muted">
      {label}
      <input
        type="number"
        min={min}
        max={1_000_000}
        step={step}
        defaultValue={value}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          if (next >= min && next <= 1_000_000) onChange(next);
        }}
        className={INPUT}
      />
    </label>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 self-end py-1.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-accent"
      />
      {label}
    </label>
  );
}

function RecordFields({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-3">
      <legend className="float-left mb-2 w-full text-sm font-medium">
        {title} <code className="text-xs font-normal text-muted">{id}</code>
      </legend>
      <div className="clear-both grid gap-3 sm:grid-cols-3">{children}</div>
    </fieldset>
  );
}

const MINOR = 100;

export function RecordEditor({
  draft,
  today,
  onChange,
}: {
  draft: Draft;
  today: string;
  onChange: (draft: Draft) => void;
}) {
  const { records, duplicated } = draft;
  const set = (part: Partial<Records>) => onChange({ ...draft, records: { ...records, ...part } });
  const patch = <T extends { id: string }>(items: T[], id: string, part: Partial<T>): T[] =>
    items.map((item) => (item.id === id ? { ...item, ...part } : item));
  const { customer, subscriptions, payments, orders, invoices } = records;

  return (
    <div className="space-y-4">
      {customer && (
        <RecordFields title={customer.name} id={customer.id}>
          <Choice
            label="Account"
            value={customer.status}
            options={['ACTIVE', 'SUSPENDED']}
            onChange={(status) => set({ customer: { ...customer, status } })}
          />
          <Check
            label="May manage billing"
            checked={customer.canManageBilling}
            onChange={(canManageBilling) => set({ customer: { ...customer, canManageBilling } })}
          />
        </RecordFields>
      )}
      {subscriptions.map(({ id, plan, status, autoRenew, usage }) => (
        <RecordFields key={id} title={`${plan} subscription`} id={id}>
          <Choice
            label="Status"
            value={status}
            options={['ACTIVE', 'RESTRICTED', 'CANCELLED']}
            onChange={(next) => set({ subscriptions: patch(subscriptions, id, { status: next }) })}
          />
          {usage.quota !== null && (
            <NumberField
              label={`Requests used (of ${usage.quota})`}
              value={usage.count}
              min={0}
              step={1}
              onChange={(count) =>
                set({
                  subscriptions: patch(subscriptions, id, {
                    usage: { ...usage, count: Math.round(count) },
                  }),
                })
              }
            />
          )}
          <Check
            label="Renews automatically"
            checked={autoRenew}
            onChange={(next) =>
              set({ subscriptions: patch(subscriptions, id, { autoRenew: next }) })
            }
          />
        </RecordFields>
      ))}
      {payments.map(({ id, status, amountMinor, currency }) => (
        <RecordFields key={id} title="Payment" id={id}>
          <Choice
            label="Status"
            value={status}
            options={['SUCCEEDED', 'DECLINED', 'PENDING']}
            tour="payment-status"
            onChange={(next) => set({ payments: patch(payments, id, { status: next }) })}
          />
          <NumberField
            label={`Amount (${currency})`}
            value={amountMinor / MINOR}
            min={0.01}
            step={0.01}
            onChange={(amount) =>
              set({ payments: patch(payments, id, { amountMinor: Math.round(amount * MINOR) }) })
            }
          />
          {!payments.some((other) => other.id === `${id}copy`) && !id.endsWith('copy') && (
            <Check
              label="Add a second payment"
              checked={duplicated.includes(id)}
              onChange={(checked) =>
                onChange({
                  ...draft,
                  duplicated: checked
                    ? [...duplicated, id]
                    : duplicated.filter((other) => other !== id),
                })
              }
            />
          )}
        </RecordFields>
      ))}
      {orders.map(({ id, productName, status, deliveredAt }) => (
        <RecordFields key={id} title={`Order: ${productName}`} id={id}>
          <Choice
            label="Status"
            value={status}
            options={['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']}
            onChange={(next) =>
              set({
                orders: patch(orders, id, {
                  status: next,
                  deliveredAt: next === 'DELIVERED' ? (deliveredAt ?? today) : deliveredAt,
                }),
              })
            }
          />
          {status === 'DELIVERED' && (
            <label className="text-xs text-muted">
              Delivered on
              <input
                type="date"
                max={today.slice(0, 10)}
                value={(deliveredAt ?? today).slice(0, 10)}
                onChange={(event) => {
                  if (event.target.value === '') return;
                  set({ orders: patch(orders, id, { deliveredAt: event.target.value }) });
                }}
                className={INPUT}
              />
            </label>
          )}
        </RecordFields>
      ))}
      {invoices.map(({ id, billed, expected }) => (
        <RecordFields key={id} title="Invoice" id={id}>
          <NumberField
            label={`Billed (${billed.currency}), agreed ${(expected.amountMinor / MINOR).toFixed(2)}`}
            value={billed.amountMinor / MINOR}
            min={0}
            step={0.01}
            onChange={(amount) =>
              set({
                invoices: patch(invoices, id, {
                  billed: { ...billed, amountMinor: Math.round(amount * MINOR) },
                }),
              })
            }
          />
        </RecordFields>
      ))}
    </div>
  );
}
