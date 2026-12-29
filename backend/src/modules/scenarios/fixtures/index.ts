import type { Scenario } from '../types';
import { ADVERSARIAL_SCENARIOS } from './adversarial-scenarios';
import { BUSINESS_SCENARIOS } from './business-scenarios';

export const SCENARIOS: readonly Scenario[] = [...BUSINESS_SCENARIOS, ...ADVERSARIAL_SCENARIOS];
