"""Builds data/processed/dataset.jsonl and a report of every cleaning decision."""

import json

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

from src.paths import CHALLENGE_PATH, DATA_DIR, DATASET_PATH, DEVELOPMENT_PATH, OUT_OF_SCOPE_PATH
from src.preprocessing.grouping import group_near_duplicates, resembling
from src.preprocessing.sources import SOURCES, load
from src.preprocessing.synthetic import expand_templates
from src.preprocessing.text import normalize_text
from src.taxonomy import INTENTS, MAPPED

SEED = 20260101
FOLDS = 7  # one fold each for validation and test
SIMILARITY_THRESHOLD = 0.85
EVALUATION_SIMILARITY_THRESHOLD = 0.75
SYNTHETIC_VARIANTS = 12
# Large blocks teach the model a source's writing style instead of the intent.
MAX_PER_SOURCE_AND_INTENT = 1000
REPORT_PATH = DATA_DIR / "processed" / "report.json"


def clean(frame: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    """Drop unusable rows, texts with conflicting intents, and normalised duplicates."""
    counts = {"input": len(frame)}
    frame = frame.dropna(subset=["text", "intent"]).copy()
    frame["normalized"] = frame["text"].astype(str).map(normalize_text)
    # One word says too little in public data, but "Hello" is a deliberate template.
    long_enough = frame["normalized"].str.count(" ") >= 1
    frame = frame[long_enough | (frame["source"] == "synthetic")]
    counts["missing_or_too_short"] = counts["input"] - len(frame)

    conflicting = frame.groupby("normalized")["intent"].transform("nunique") > 1
    counts["conflicting_label"] = int(conflicting.sum())
    frame = frame[~conflicting]

    unique = frame.drop_duplicates("normalized")
    counts["duplicate"] = len(frame) - len(unique)
    capped = unique.sample(frac=1, random_state=SEED)
    capped = capped[capped.groupby(["source", "intent"]).cumcount() < MAX_PER_SOURCE_AND_INTENT]
    counts["over_cap"] = len(unique) - len(capped)
    counts["output"] = len(capped)
    return capped.sort_index().reset_index(drop=True), counts


def load_evaluation_texts() -> list[str]:
    """Normalised texts of the hand-written development and challenge sets."""
    return [
        normalize_text(json.loads(line)["text"])
        for path in (DEVELOPMENT_PATH, CHALLENGE_PATH)
        for line in path.read_text("utf-8").splitlines()
    ]


def assign_splits(frame: pd.DataFrame) -> pd.Series:
    folds = StratifiedGroupKFold(n_splits=FOLDS, shuffle=True, random_state=SEED)
    split = pd.Series("train", index=frame.index)
    parts = [test for _, test in folds.split(frame, frame["intent"], frame["group"])]
    split.iloc[parts[0]] = "test"
    split.iloc[parts[1]] = "validation"
    return split


def main() -> None:
    public = pd.concat([load(source) for source in SOURCES], ignore_index=True)
    public["intent"] = [
        MAPPED[source].get(label)
        for source, label in zip(public["source"], public["source_label"], strict=True)
    ]
    out_of_scope = public[public["intent"].isna()]
    synthetic = expand_templates(SYNTHETIC_VARIANTS, SEED)
    synthetic["intent"] = synthetic["source_label"]

    frame, counts = clean(
        pd.concat([public[public["intent"].notna()], synthetic], ignore_index=True)
    )
    contaminated = resembling(
        frame["normalized"].tolist(), load_evaluation_texts(), EVALUATION_SIMILARITY_THRESHOLD
    )
    counts["resembles_evaluation_message"] = int(contaminated.sum())
    frame = frame[~contaminated].reset_index(drop=True)
    counts["output"] = len(frame)
    if set(frame["intent"]) != set(INTENTS):
        raise ValueError("Every intent needs training data")

    templates = [value if isinstance(value, str) else None for value in frame["template"]]
    frame["group"] = group_near_duplicates(
        frame["normalized"].tolist(), templates, SIMILARITY_THRESHOLD
    )
    frame["split"] = assign_splits(frame)
    frame["id"] = [f"sample_{index:06d}" for index in range(len(frame))]

    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    columns = ["id", "source", "source_id", "source_label", "text", "intent", "group", "split"]
    frame[columns].to_json(DATASET_PATH, orient="records", lines=True, force_ascii=False)
    out_of_scope.sample(3000, random_state=SEED)[
        ["source", "source_id", "source_label", "text"]
    ].to_json(OUT_OF_SCOPE_PATH, orient="records", lines=True, force_ascii=False)

    sizes = np.bincount(frame["group"])
    report = {
        "seed": SEED,
        "similarity_threshold": SIMILARITY_THRESHOLD,
        "max_per_source_and_intent": MAX_PER_SOURCE_AND_INTENT,
        "cleaning": counts,
        "near_duplicate_groups": len(sizes),
        "largest_group": int(sizes.max()),
        "splits": frame["split"].value_counts().to_dict(),
        "by_source": frame["source"].value_counts().to_dict(),
        "by_intent": {
            intent: {
                "description": INTENTS[intent],
                "splits": part["split"].value_counts().to_dict(),
                "sources": part["source"].value_counts().to_dict(),
            }
            for intent, part in ((name, frame[frame["intent"] == name]) for name in INTENTS)
        },
        "sources": [
            {
                "name": source.name,
                "url": f"https://huggingface.co/datasets/{source.repo}",
                "revision": source.revision,
                "license": source.license,
                "description": source.description,
            }
            for source in SOURCES
        ],
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "sources"}, indent=1))


if __name__ == "__main__":
    main()
