import { describe, expect, it } from 'vitest';
import { DEMO_RECORDS } from '../../workspaces/fixtures/demo-records';
import { SCENARIOS } from '.';

const cases = SCENARIOS.flatMap((scenario) => scenario.cases);
const inSet = (name: string): typeof cases => cases.filter(({ set }) => set === name);

describe('scenario fixtures', () => {
  it('meet the required size', () => {
    expect(inSet('development').length).toBeGreaterThanOrEqual(20);
    expect(inSet('validation')).toHaveLength(inSet('development').length);
    expect(inSet('held_out')).toHaveLength(inSet('development').length);
    expect(inSet('adversarial').length).toBeGreaterThanOrEqual(5);
  });

  it('have unique IDs and messages', () => {
    expect(new Set(SCENARIOS.map(({ id }) => id)).size).toBe(SCENARIOS.length);
    expect(new Set(cases.map(({ message }) => message.toLowerCase())).size).toBe(cases.length);
  });

  it('expect only facts and contradictions about records that exist', () => {
    const ids = new Set(
      Object.values(DEMO_RECORDS).flatMap((rows: readonly { id: string }[]) =>
        rows.map(({ id }) => id),
      ),
    );
    for (const { customerId, expected } of cases) {
      const recordIds = [...expected.facts, ...expected.contradictions].map((e) => e.recordId);
      for (const id of [customerId, ...recordIds]) expect(ids).toContain(id);
    }
  });
});
