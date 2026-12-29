# How the agent works

```mermaid
flowchart TD
  M[Message] --> U[Extract entities and claims, screen the message]
  U -->|asks about another customer| R[Refuse]
  U --> C[Classify intent with the ML model,<br/>or in the sandbox with a language model]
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
| Language model (optional, sandbox only) | Suggest what the message is about, word the reply; if enabled, suggest lookups | Decide, add facts, start an action |
| Rules in `lib/decide.ts` | Decide, from verified records only | Read the provider's text |
| Person | Approve a HIGH-risk action | |

A claim ("I paid") and a fact (payment `pay_001` was declined) are separate types. A decision that
lacks a record it needs becomes an escalation, not a guess.

The buttons below a reply come from the reason of the decision (`lib/suggest-steps.ts`), never from a
model. They are simulated: pressing one only says what it would do.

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
| Language model fails or is busy | The ML model classifies, the rules word the reply; status `degraded` |
| Language model's quota is used up | The same, and it is not asked again until the reset time (`lib/quota-pause.ts`). The sandbox shows a dialog and a lasting notice |
| Reply wording is not supported by the records | The approved text is sent instead |
| A lookup fails | Retried if the error is temporary, then escalated; status `degraded` |
| A call cannot be audited | Its result is discarded |
| Time limit reached | Stopped and escalated; status `failed` |

## Known limitations

- Off-topic messages are sometimes classified as a support topic, although the model has an "off-topic"
  class. Several intents, such as technical support and duplicate charge, therefore also need a matching
  word in the message; otherwise the agent asks what the customer needs. This also turns away some real
  requests with unusual wording.
- The agent does not hold a free conversation. Greetings, thanks and questions about itself get fixed
  replies. A request for a person is escalated; if the same message also names a problem, the agent may
  answer only the problem.
- Claims, entities and suspicious messages are found with English patterns. Unusual wording is missed.
- The injection screen is only a warning. The protection is that text cannot change scope, rules or records.
- The wording review rejects invented or missing records and numbers, promises and common outcome words. It
  does not catch every false sentence.
- The language model receives the customer's message with emails and card numbers masked. Other personal
  details in the text are not removed.
- The language model's topics are followed without a confidence check. A refund must also be mentioned in
  the message. How well a real model does this has not been measured.
- All visitors share one quota, so one visitor can use it up.
- Rate limits are counted in memory, so they assume a single API instance.
