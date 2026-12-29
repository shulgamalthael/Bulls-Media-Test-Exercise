# Data

Three kinds of data are kept apart, because each answers a different question.

| Kind | Location | Purpose |
| --- | --- | --- |
| Customer messages | `raw/`, `synthetic/`, `processed/`, `evaluation/intent_*.jsonl` | Train and test intent classification |
| Business records | `backend/src/modules/workspaces/fixtures/demo-records.ts` | The facts the agent checks |
| Expected decisions | `backend/src/modules/scenarios/fixtures/` | Test the agent |

Business records are typed fixtures in the backend, so the compiler checks them against the database
schema. All people and transactions in them are invented.

## Public sources

`npm run ml:data` downloads each file at a pinned revision, checks its SHA-256 and records it in
`raw/<name>/metadata.json`. The files themselves are not committed.

| Name | Dataset | Licence |
| --- | --- | --- |
| `bitext` | [Bitext customer support](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset) | CDLA-Sharing-1.0 |
| `telecom` | [Bitext telecom](https://huggingface.co/datasets/bitext/Bitext-telco-llm-chatbot-training-dataset) | CDLA-Sharing-1.0 |
| `support_tickets` | [Support Ticket Router 12K](https://huggingface.co/datasets/cngchis/Support-Ticket-Router-12K-Cleaned) | Apache-2.0 |

Licences are as stated on each dataset page.

## Hand-written data

- `synthetic/intent_templates.json`: templates for every intent. `duplicate_charge`,
  `subscription_activation`, `subscription_restriction`, `delivery_problem`, `subscription_info` and
  `small_talk` have **no** public data and rely on these alone.
- `evaluation/intent_development.jsonl`: used to choose settings, calibrate confidence and set the
  confidence threshold.
- `evaluation/intent_challenge.jsonl`: held out. Never used to fit or choose anything.

All three were written by the project's authors, not collected from customers.

## Processing

1. Every source label is mapped to an intent or excluded with a reason in `ml/src/taxonomy.py`. An
   undecided label stops the build.
2. Text is normalised: identifiers, amounts and placeholders become one token.
3. Empty rows, texts with conflicting intents and duplicates are removed.
4. Each source contributes at most 1,000 messages per intent, so that no source's writing style
   stands in for an intent.
5. Messages resembling a hand-written evaluation message are removed.
6. Near-duplicates (character n-gram similarity of at least 0.85) and variants of one template form a
   group. Splits are made by group, so near-copies never appear in both training and test data.

`npm run ml:validate` checks the result independently, including for leakage between splits.
Counts for the current build are in `processed/report.json`.
