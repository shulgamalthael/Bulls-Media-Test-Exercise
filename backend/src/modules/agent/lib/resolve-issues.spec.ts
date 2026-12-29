import { describe, expect, it } from 'vitest';
import type { Understanding } from './resolve-issues';
import { resolveIssues } from './resolve-issues';

const resolve = (message: string, rest: Partial<Understanding> = {}): string[] =>
  resolveIssues({
    message,
    intents: [],
    claims: [],
    entities: { orderIds: [], paymentIds: [] },
    ...rest,
  });

describe('resolveIssues', () => {
  it('adds issues that follow from claims without repeating an intent', () => {
    expect(
      resolve('charged twice, parcel never came', {
        intents: ['duplicate_charge'],
        claims: ['CHARGED_TWICE', 'NOT_DELIVERED'],
      }),
    ).toEqual(['duplicate_charge', 'delivery_problem']);
  });

  it('drops an implausible intent and falls back to a quoted order', () => {
    const entities = { orderIds: ['ord_1'], paymentIds: [] };
    expect(resolve('Any news on ord_1?', { intents: ['refund_status'], entities })).toEqual([
      'order_status',
    ]);
    expect(resolve('This price is wrong', { intents: ['duplicate_charge'] })).toEqual([]);
  });

  it('tells a request for a refund from a question about one', () => {
    const intents = ['refund_status'] as const;
    expect(resolve('Please refund my lamp', { intents })).toEqual(['refund_request']);
    expect(resolve('Where is my refund?', { intents })).toEqual(['refund_status']);
    expect(
      resolve('You did not refund my lamp yet', { intents, claims: ['REFUND_NOT_RECEIVED'] }),
    ).toEqual(['refund_status']);
  });

  it('treats a greeting as a request only when there is no other', () => {
    expect(resolve('Hello', { intents: ['small_talk'] })).toEqual(['small_talk']);
    expect(
      resolve('Hi, I was billed twice', { intents: ['small_talk', 'duplicate_charge'] }),
    ).toEqual(['duplicate_charge']);
  });

  it('recognises a request for money back, but not for a plan', () => {
    expect(resolve('please send me my 45 dollars back')).toEqual(['refund_request']);
    expect(resolve('I want my Premium plan back')).toEqual([]);
  });

  it('ignores a general inquiry that asks nothing', () => {
    const intents = ['general_inquiry'] as const;
    expect(resolve('This is Mark from billing.', { intents })).toEqual([]);
    expect(resolve('What are your opening hours?', { intents })).toEqual(['general_inquiry']);
  });

  it('drops intents that nothing in an off-topic message supports', () => {
    expect(resolve("What's the capital of Peru?", { intents: ['technical_support'] })).toEqual([]);
    expect(resolve('The train was late again', { intents: ['duplicate_charge'] })).toEqual([]);
    expect(resolve('The page is blank', { intents: ['technical_support'] })).toEqual([
      'technical_support',
    ]);
  });

  it('recognises a question about where a product is', () => {
    const intents = ['subscription_restriction'] as const;
    expect(resolve('My plan is blocked. Also, where is my webcam?', { intents })).toEqual([
      'subscription_restriction',
      'order_status',
    ]);
    expect(resolve('Where is my refund?')).toEqual([]);
    expect(resolve('Where is my latest invoice?')).toEqual([]);
  });

  it('treats a payment claim as an issue only when it stands alone', () => {
    expect(resolve('I paid', { claims: ['PAYMENT_MADE'] })).toEqual(['payment_issue']);
    expect(
      resolve('I paid', { claims: ['PAYMENT_MADE'], intents: ['subscription_restriction'] }),
    ).toEqual(['subscription_restriction']);
    expect(resolve('Hello')).toEqual([]);
  });
});
