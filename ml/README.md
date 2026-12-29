# ML service

Classifies a customer message into one of 15 intents. It does not extract entities, verify facts or
make decisions.

**Model 1.1.0:** TF-IDF over words and characters with multinomial logistic regression.

## Results

| Split | Messages | Accuracy | Macro F1 | Accuracy when confident | Share confident |
| --- | --- | --- | --- | --- | --- |
| Held-out challenge | 90 | 84.4% | 0.841 | 92.4% | 73.3% |
| Test | 2883 | 95.7% | 0.903 | 98.6% | 94.7% |
| Development | 165 | 84.9% | 0.844 | 96.0% | 75.1% |

**The challenge row is the best estimate of real use.** The test split comes from templated data that
resembles the training data, so its score is flattering. The challenge set is small and was written by
this project's authors, so real messages will be harder.

**Unrelated messages are the main weakness.** Of 3,000 public messages on topics outside the 15
intents, only 47.9% were correctly treated as low confidence, and 9 of 15 in the challenge set. The
rest were given a confident but wrong intent. For this reason an intent must only guide which records
to look up. It must never justify an action.

## Compared with model 1.0.0

| On the current challenge set | 1.0.0 | 1.1.0 |
| --- | --- | --- |
| Accuracy | 68.9% | 84.4% |
| Macro F1 | 0.680 | 0.841 |
| Unrelated messages recognised | 11 of 15 | 9 of 15 |

Version 1.1.0 adds 329 phrasings to the synthetic training data; the algorithm is unchanged. The
challenge set of 1.0.0 joined the development set, and a new one was written before the phrasings.
The metrics of 1.0.0 in `models/` were recomputed on the current sets.

## How it was built

The very first version scored 99% on the test split but 53% on realistic messages, because it had
learned each source's writing style. The changes were a cap on large source blocks, natural phrasings
for every intent, and settings chosen on hand-written messages. Training texts that resemble an
evaluation message are removed.

Confidence is temperature-scaled. The threshold (0.75) is the lowest at which 90% of accepted
development messages are correct.

## Commands

Run from the repository root. Only Docker is needed.

```sh
npm run ml:data      # download, clean, split and validate
npm run ml:train     # train, then compute every metric
```

The trained model is committed in `models/`. The service loads it once at startup, never trains, and
refuses a file whose checksum or scikit-learn version does not match.
