"""Fails if the processed dataset breaks its schema or leaks between splits."""

import pandas as pd

from src.paths import DATASET_PATH
from src.preprocessing.build import (
    EVALUATION_SIMILARITY_THRESHOLD,
    SIMILARITY_THRESHOLD,
    load_evaluation_texts,
)
from src.preprocessing.grouping import near_duplicate_pairs, resembling
from src.preprocessing.text import normalize_text
from src.taxonomy import INTENTS

COLUMNS = ["id", "source", "source_id", "source_label", "text", "intent", "group", "split"]
SPLITS = {"train", "validation", "test"}


def find_problems(data: pd.DataFrame, threshold: float = SIMILARITY_THRESHOLD) -> list[str]:
    if list(data.columns) != COLUMNS:
        return [f"unexpected columns: {list(data.columns)}"]
    problems = []
    if data.isna().any().any():
        problems.append("missing values")
    if data["id"].duplicated().any() or data["source_id"].duplicated().any():
        problems.append("duplicate identifiers")
    if unknown := set(data["intent"]) - set(INTENTS):
        problems.append(f"unknown intents: {sorted(unknown)}")
    if set(data["split"]) != SPLITS:
        problems.append("unexpected split names")
    if (data.groupby("intent")["split"].nunique() != len(SPLITS)).any():
        problems.append("an intent is missing from a split")
    if (data.groupby("group")["split"].nunique() > 1).any():
        problems.append("a near-duplicate group spans several splits")

    normalized = data["text"].map(normalize_text)
    if normalized.duplicated().any():
        problems.append("duplicate texts")
    left, right = near_duplicate_pairs(normalized.tolist(), threshold)
    split = data["split"].to_numpy()
    if leaks := int((split[left] != split[right]).sum()):
        problems.append(f"{leaks} near-duplicate pairs cross splits")
    return problems


def main() -> None:
    data = pd.read_json(DATASET_PATH, lines=True)
    problems = find_problems(data)
    overlap = resembling(
        data["text"].map(normalize_text).tolist(),
        load_evaluation_texts(),
        EVALUATION_SIMILARITY_THRESHOLD,
    )
    if overlap.any():
        problems.append(f"{int(overlap.sum())} samples resemble hand-written evaluation messages")
    if problems:
        raise SystemExit("Dataset is invalid: " + "; ".join(problems))
    print(f"Dataset is valid: {len(data)} samples, no near-duplicates across splits")


if __name__ == "__main__":
    main()
