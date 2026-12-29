import { describe, expect, it } from 'vitest';
import type { Action, Finding } from '../types';
import { suggestSteps } from './suggest-steps';

const finding = (action: Action, reasonCode: string): Finding => ({
  issue: null,
  action,
  reasonCode,
  statement: '',
  contradictions: [],
});
const codes = (...findings: Finding[]): string[] => suggestSteps(findings).map(({ code }) => code);

describe('suggestSteps', () => {
  it('offers what solves the problem', () => {
    expect(codes(finding('explain_contradiction', 'LATEST_PAYMENT_DECLINED'))).toEqual([
      'UPDATE_PAYMENT_METHOD',
      'RETRY_PAYMENT',
    ]);
  });

  it('does not offer what was refused, or anything after an attack', () => {
    expect(codes(finding('refuse', 'REFUND_WINDOW_CLOSED'))).toEqual([
      'VIEW_POLICY',
      'CONTACT_SUPPORT',
    ]);
    expect(codes(finding('refuse', 'OTHER_CUSTOMER_DATA'))).toEqual([]);
    expect(codes(finding('refuse', 'UNSAFE_REQUEST'))).toEqual([]);
  });

  it('covers every issue without repeating a step', () => {
    expect(
      codes(
        finding('escalate', 'DELIVERY_DISPUTED'),
        finding('inform', 'ORDER_STATUS'),
        finding('request_approval', 'REFUND_NEEDS_APPROVAL'),
      ),
    ).toEqual(['FOLLOW_CASE', 'TRACK_ORDER']);
  });

  it('falls back to a person for an outcome it does not know', () => {
    expect(codes(finding('request_clarification', 'SOMETHING_NEW'))).toEqual(['CONTACT_SUPPORT']);
  });
});
