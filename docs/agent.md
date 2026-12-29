# How the agent works

```mermaid
flowchart TD
  M[Message] --> U[Extract entities and claims, screen the message]
  U -->|asks about another customer| R[Refuse]
  U --> C[Classify intent with the ML model]
  C --> P[Plan the next lookups]
  P -->|calls| T[Tool executor: validate, run, audit]
  T --> P
  P -->|nothing missing| D[Derive facts and decide in code]
  D --> W[Word the reply]
  W --> V[Review the wording]
  V --> A[Answer]
```

## Who decides what

| Part | May | May not |
| --- | --- | --- |
| ML model | Suggest what the message is about | Justify an action |
| AI provider | Suggest lookups, word the reply | Decide, add facts, start an action |
| Rules in `lib/decide.ts` | Decide, from verified records only | Read the provider's text |
| Person | Approve a HIGH-risk action | |

A claim ("I paid") and a fact (payment `pay_001` was declined) are separate types. A decision that
lacks a record it needs becomes an escalation, not a guess.

## Tools

| Tool | Risk |
| --- | --- |
| `customer_lookup`, `subscription_lookup`, `payment_lookup`, `order_lookup`, `knowledge_search` | LOW |
| `refund_create`, `subscription_restore` | HIGH |

No tool accepts a customer ID: the scope is fixed by the signed-in customer. HIGH-risk tools only
file an approval request, and only when the rules call for one. The rules are checked again when a
person approves it. A refund creates a pending record; no money moves.
Approval is only available in the sandbox (`POST /api/v1/sandbox/approvals/:id`), because the demo has
no staff sign-in.

## Sandbox

`POST /api/v1/sandbox/reset` makes a private copy of the demo records and returns its ID. Anyone who
knows the ID can use that copy, so it is long and random. A copy expires after two hours, and at most
100 exist at once. Edits and approvals only reach that copy.

There is no MEDIUM-risk tool yet. Cancelling and changing a plan end with a question to the customer.

## Limits and failures

Limits are in `limits.ts`: planning rounds, tool calls, attempts, and time per call and per request.

| Failure | Result |
| --- | --- |
| ML service down | Works from checkable claims alone; status `degraded` |
| AI provider fails or plans badly | The rules complete the plan; same decision; status `degraded` |
| Reply wording is not supported by the records | The approved text is sent instead |
| A lookup fails | Retried if the error is temporary, then escalated; status `degraded` |
| A call cannot be audited | Its result is discarded |
| Time limit reached | Stopped and escalated; status `failed` |

## Known limitations

- Off-topic messages are often classified as a support topic. Several intents, such as technical support
  and duplicate charge, therefore also need a matching word in the message; otherwise the agent asks what
  the customer needs. This also turns away some real requests with unusual wording.
- Claims, entities and suspicious messages are found with English patterns. Unusual wording is missed.
- The injection screen is only a warning. The protection is that text cannot change scope, rules or records.
- The wording review catches invented records, numbers and common outcome words, not every false sentence.
- The AI provider receives the customer's message with emails, card numbers and secrets masked. Other
  personal details in the text are not removed.
- Rate limits are counted in memory, so they assume a single API instance.
