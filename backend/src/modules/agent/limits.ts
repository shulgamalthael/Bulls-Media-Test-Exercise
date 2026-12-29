/** Upper bounds of one execution. Mutable only so that tests can shorten the timeouts. */
export const AGENT_LIMITS = {
  planningRounds: 5,
  toolCalls: 10,
  toolAttempts: 3,
  toolTimeoutMs: 5000,
  mlAttempts: 2,
  mlTimeoutMs: 4000,
  providerAttempts: 2,
  providerTimeoutMs: 10000,
  executionTimeoutMs: 45000,
};
