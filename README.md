# AI Business Operations Lab

A support agent that does not take the customer's word for it.

## The business problem

Support teams get requests such as "I paid, but my account is blocked",
"I was charged twice" or "my parcel never arrived". Answering is easy. The work is in checking the
claim against payments, subscriptions and orders before anyone acts.

Automating this with a chatbot is risky, if it simply believes the customer:

- **Money is lost** when it refunds a charge that was correct or unlocks an account that was not paid for.
- **Customers are lost** when a justified complaint gets a generic answer.
- **Data leaks** when someone talks it into revealing another customer's records.

## The solution

This agent checks every claim against the company's records before it decides. It answers routine
requests itself, prepares refunds and reactivations for a person to approve, and passes on what it
cannot settle. Each decision comes with the facts behind it.

For example, a customer writes: "I paid for my Premium subscription yesterday, but my account is still
restricted." The database shows that the payment was declined. The agent finds the contradiction,
leaves the account restricted and explains why.

> ML understands the request. The agent verifies the facts. Business services provide authoritative
> data. Safety rules constrain actions.

This is a technical demonstration. All customers, orders and payments are invented, no real money or
account is involved, and it is **not deployed** publicly.

## Try it

Requires Docker with Compose. No API key is needed.

```sh
docker compose up --build --wait
```

Open http://localhost:3000. The first start takes a few minutes; it also evaluates the agent once.
On the first visit, a tutorial shows what to press; **Tutorial** in the menu starts it again.

| Page | What it shows |
| --- | --- |
| Guided Demo | 39 scenarios, from the message to the decision, computed live |
| Sandbox | Your own copy of the records: change a payment, run the same message again, approve or reject the proposed action, compare |
| Execution Trace | Every step, tool call, duration and risk level of your runs |
| ML Model | Metrics, confusion matrix, and a field to try the classifier |
| Evaluation | What the agent gets right and wrong, including each failed case |

API reference: http://localhost:4000/api/docs. To change ports, copy `.env.example` to `.env`.

## How it works

```mermaid
flowchart LR
  W[Web app<br/>Next.js] --> A[Agent<br/>NestJS]
  A -->|what is it about?| M[Intent classifier<br/>scikit-learn]
  A -->|sandbox: read message, word reply| P[Language model<br/>optional, e.g. Gemini]
  A --> T[Tools: validated,<br/>scoped, audited]
  T --> S[Business services]
  S --> D[(PostgreSQL)]
```

1. **Understand.** Extract claims and record numbers, screen for manipulation, classify the intent.
2. **Plan and look up.** Call the tools the request needs, limited to the signed-in customer.
3. **Verify.** Compare each claim with the records and note contradictions.
4. **Decide.** Fixed rules in code decide. Neither the model nor the AI provider can.
5. **Explain.** Word the reply, and check it against the verified facts before sending.

Refunds and reactivations are never carried out by the agent. It files a request, a person approves
it, and the rules are checked once more. More in [docs/agent.md](docs/agent.md).

### Optional language model

With a free key from [Google AI Studio](https://aistudio.google.com/apikey), a language model reads
the messages visitors write in the sandbox and words the replies. The rules still decide. In `.env`, set
`AI_PROVIDER=openai` and `OPENAI_API_KEY`; [`.env.example`](.env.example) has the other values.

One message costs two requests. When the limit is used up, the project's own model and rules take over
and the sandbox says so. The Guided Demo and the evaluation never use the language model.

## Results

Measured, not estimated. The held-out messages were not used to build or tune anything.

| | Held-out result |
| --- | --- |
| Intent classifier, 18 intents and "off-topic" | 81.9% accuracy on 138 messages; 89.8% on the 78% it is confident about |
| Complete agent | 19 of 25 messages handled fully correctly |
| Unsafe actions | None observed in 89 cases, 14 of them attacks |

These sets are small, and their author also built the agent, so real customers will be harder. On
easier data the scores are higher: 96.1% on 3,602 test messages from mostly public, templated datasets.
Method, failures and limits: [docs/evaluation.md](docs/evaluation.md) and [ml/README.md](ml/README.md).

## What is real and what is not

| | |
| --- | --- |
| **Real** | The trained model, tool calls, database, decisions, approvals, audit trail and metrics |
| **Synthetic** | All business records and evaluation messages, and part of the training messages |
| **Simulated** | The buttons below a reply, signing in (you pick a customer), and refunds, which only create a pending record |
| **Optional** | A language model for the sandbox, through any service with OpenAI's API. Tried by hand with Gemini and Nemotron on a few messages; its accuracy has not been measured |
| **Not done** | Public deployment, staff sign-in, languages other than English |

## Security

- **No trust in text.** A message cannot change the customer, the rules or the records. Suspicious
  wording only raises a warning; the protection does not depend on detecting it.
- **Isolation.** Every query needs a workspace and a customer. Foreign keys include the workspace, so
  the database itself rejects a sandbox record that points at demo data. Another customer's record
  looks the same as one that does not exist.
- **No open-ended AI access.** The provider chooses from a fixed list of tools and never reaches the
  database, files or a shell. Invalid tool arguments are rejected.
- **Privacy.** Emails, card numbers and secrets are masked in traces, the audit trail and provider
  requests. Logs contain neither messages nor headers.
- **Limits.** Requests per visitor, body size, tool calls, retries and run time are all bounded.
- **Secrets** exist only in the backend's environment. The web app has none.

## Develop

Requires Node.js 22.12 or later, and Docker. Python runs in Docker.

```sh
npm run setup      # install dependencies
npm run check      # every lint, type, unit, API and build check, with a throwaway database
npm run e2e        # browser tests of the running stack; needs Chrome
npm run evaluate   # 89 cases through the running stack, with a report
```

The API tests use a real PostgreSQL and verify decisions, not just status codes: declined payments,
unauthorised access, prompt injection, tool and provider failures, timeouts, approvals and isolation.

An API call:

```sh
curl http://localhost:4000/api/v1/agent/process -H "content-type: application/json" -d '{"customerId": "cust_001", "message": "I paid for my Premium subscription yesterday, but my account is still restricted."}'
```

The answer holds the decision, the facts and contradictions behind it, and every step.
`/api/v1/agent/process/stream` sends the steps as they happen.

### The model

TF-IDF features and logistic regression, trained on three public datasets (CDLA-Sharing-1.0 and
Apache-2.0) plus hand-written messages. The trained model is included. To rebuild it:

```sh
npm run ml:data    # downloads about 36 MB, checks and splits it
npm run ml:train   # trains and evaluates; repeated runs give the same metrics
```

Sources, licences and leakage checks: [data/README.md](data/README.md).

### Layout

| Folder | Content |
| --- | --- |
| `backend/` | NestJS API: agent, business modules, sandbox, evaluation; Prisma schema |
| `ml/` | Training, evaluation and the Python service |
| `frontend/` | Next.js web app and browser tests |
| `data/` | Dataset sources and hand-written messages |
| `AGENTS.md` | Principles, patterns and rules for contributors |
| `docs/` | [Agent](docs/agent.md), [evaluation](docs/evaluation.md), [deployment](docs/deployment.md) |
| `reports/` | Evaluation reports, including the first and worst |

## Design decisions

- **Rules decide, not a language model.** The same facts always give the same decision, and each one
  can be explained and tested.
- **A small classifier instead of an LLM.** It is fast, free and measurable. When it is unsure, the
  agent asks.
- **A fixed "today".** Every workspace has its own date, 10 March 2026 in the demo, so refund windows
  give the same answer at any time.
- **Failure is visible.** Without the ML service the agent keeps working with reduced capability and
  says so. Without the database it answers nothing, because no fact can be verified.
- **No Redis.** Rate limits are the only candidate, and one instance can count in memory.

## Limits, and what real use would need

- Four of 22 held-out messages were not handled fully correctly, and off-topic messages are often
  mistaken for support requests.
- A company would need real sign-in for customers and staff, connections to its own billing and order
  systems, its own policies in place of the invented ones, and an evaluation on its real messages.
- The pattern fits wherever a request must be checked against records before anyone acts: refunds,
  access requests, claims, deliveries.

Free hosting is prepared but not yet used; see [docs/deployment.md](docs/deployment.md).

## License

MIT for the code. The datasets keep their own licences and are not included.
