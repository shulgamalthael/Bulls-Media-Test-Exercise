# ML service

Classifies a customer message into one of 18 intents, or as off-topic. It does not extract entities,
verify facts or make decisions.

**Model 1.2.0:** TF-IDF over words and characters with multinomial logistic regression.

## Results

| Split | Messages | Accuracy | Macro F1 | Accuracy when confident | Share confident |
| --- | --- | --- | --- | --- | --- |
| Held-out challenge | 138 | 81.9% | 0.827 | 89.8% | 78.3% |
| Test | 3602 | 96.1% | 0.904 | 98.6% | 95.6% |
| Development | 218 | 87.6% | 0.884 | 93.8% | 88.1% |

**The challenge row is the best estimate of real use.** The test split comes from templated data that
resembles the training data, so its score is flattering. The challenge set is small and was written by
this project's authors, so real messages will be harder.

**Unrelated messages are the main weakness.** Of 3,000 public messages on topics that are absent from
the training data, 58.2% were recognised as off-topic or treated as low confidence, and 14 of 15 in the
challenge set. The rest were given a confident but wrong intent. For this reason an intent must only
guide which records to look up. It must never justify an action.

## Compared with model 1.1.0

Both models on the same held-out messages:

| | 1.1.0 | 1.2.0 |
| --- | --- | --- |
| 15 earlier intents, 120 messages | 102 correct | 101 correct |
| Of those, accuracy when confident | 86 of 91 | 88 of 96 |
| 3 new intents, 18 messages | not supported | 12 correct |
| Unrelated public messages recognised | 44.2% | 58.2% |
| Unrelated challenge messages recognised | 9 of 15 | 14 of 15 |

Version 1.2.0 covers more topics; it does not understand the earlier ones better, and is wrong slightly
more often when confident. It adds:

- the intents `subscription_info`, `human_request` and `small_talk`;
- an `off_topic` class, trained on hand-written phrases and six public request types the business does
  not handle. The other unsupported types stay out of training to measure unseen topics;
- 505 more synthetic phrasings. The algorithm is unchanged.

The 48 new challenge messages were written before the phrasings.

## How it was built

The very first version scored 99% on the test split but 53% on realistic messages, because it had
learned each source's writing style. The changes were a cap on large source blocks, natural phrasings
for every intent, and settings chosen on hand-written messages. Training texts that resemble an
evaluation message are removed.

Confidence is temperature-scaled. The threshold (0.67) is the lowest at which 93% of accepted
development messages are correct. A target of 95% was tried first; it turned away requests in the agent's
validation set that the model had classified correctly.

## Commands

Run from the repository root. Only Docker is needed.

```sh
npm run ml:data      # download, clean, split and validate
npm run ml:train     # train, then compute every metric
```

The trained model is committed in `models/`. The service loads it once at startup, never trains, and
refuses a file whose checksum or scikit-learn version does not match.
