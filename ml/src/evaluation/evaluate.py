"""Computes every published model metric from the saved artifact."""

import json
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

from src.inference.model import load_model, model_dir
from src.paths import CHALLENGE_PATH, DATASET_PATH, DEVELOPMENT_PATH, OUT_OF_SCOPE_PATH
from src.taxonomy import OFF_TOPIC


def score(
    actual: pd.Series, probabilities: np.ndarray, classes: np.ndarray, threshold: float
) -> dict[str, Any]:
    predicted = classes[probabilities.argmax(axis=1)]
    accepted = probabilities.max(axis=1) >= threshold
    report = classification_report(
        actual, predicted, labels=sorted(actual.unique()), output_dict=True, zero_division=0
    )
    macro = report["macro avg"]
    return {
        "samples": len(actual),
        "accuracy": round(float(accuracy_score(actual, predicted)), 4),
        "macro_precision": round(macro["precision"], 4),
        "macro_recall": round(macro["recall"], 4),
        "macro_f1": round(macro["f1-score"], 4),
        "coverage_at_threshold": round(float(accepted.mean()), 4),
        "accuracy_when_confident": (
            round(float((predicted == actual.to_numpy())[accepted].mean()), 4)
            if accepted.any()
            else None
        ),
        "per_intent": {
            name: {
                "precision": round(report[name]["precision"], 4),
                "recall": round(report[name]["recall"], 4),
                "f1": round(report[name]["f1-score"], 4),
                "support": int(report[name]["support"]),
            }
            for name in classes
            if name in report
        },
        "confusion_matrix": confusion_matrix(actual, predicted, labels=classes).tolist(),
    }


def main() -> None:
    model = load_model(model_dir(), with_metrics=False)
    if model is None:
        raise SystemExit("No trained model found; run src.training.train first")
    classes, threshold = model.classes, model.threshold
    data = pd.read_json(DATASET_PATH, lines=True)

    splits: dict[str, Any] = {}
    for name in ("train", "validation", "test"):
        part = data[data["split"] == name]
        probabilities = model.probabilities(part["text"].tolist())
        splits[name] = score(part["intent"], probabilities, classes, threshold)
        predicted = classes[probabilities.argmax(axis=1)]
        splits[name]["accuracy_by_source"] = {
            str(source): round(float(hits.mean()), 4)
            for source, hits in (part["intent"] == predicted).groupby(part["source"])
        }

    development = pd.read_json(DEVELOPMENT_PATH, lines=True).dropna(subset=["intent"])
    splits["development"] = score(
        development["intent"],
        model.probabilities(development["text"].tolist()),
        classes,
        threshold,
    )

    challenge = pd.read_json(CHALLENGE_PATH, lines=True)
    probabilities = model.probabilities(challenge["text"].tolist())
    in_scope = challenge["intent"].notna().to_numpy()
    splits["challenge"] = score(
        challenge.loc[in_scope, "intent"], probabilities[in_scope], classes, threshold
    )
    challenge_results = [
        {
            "id": row.id,
            "text": row.text,
            "expected": row.intent if isinstance(row.intent, str) else None,
            "predicted": str(classes[p.argmax()]),
            "confidence": round(float(p.max()), 4),
        }
        for row, p in zip(challenge.itertuples(), probabilities, strict=True)
    ]

    def rejection_rate(values: np.ndarray) -> float:
        rejected = (values.max(axis=1) < threshold) | (classes[values.argmax(axis=1)] == OFF_TOPIC)
        return round(float(rejected.mean()), 4)

    unseen = pd.read_json(OUT_OF_SCOPE_PATH, lines=True)
    metrics = {
        "evaluated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "model_version": model.version,
        "artifact_sha256": model.metadata["artifact_sha256"],
        "labels": classes.tolist(),
        "confidence_threshold": threshold,
        "splits": splits,
        "out_of_scope": {
            "description": (
                "Share of messages on topics absent from training that are recognised as "
                "off-topic or fall below the threshold."
            ),
            "dataset_samples": len(unseen),
            "dataset_rejection_rate": rejection_rate(model.probabilities(unseen["text"].tolist())),
            "challenge_samples": int((~in_scope).sum()),
            "challenge_rejection_rate": rejection_rate(probabilities[~in_scope]),
        },
        "challenge_results": challenge_results,
    }
    (model_dir() / "metrics.json").write_text(
        json.dumps(metrics, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    hidden = {"per_intent", "confusion_matrix"}
    for name, result in splits.items():
        print(name, {key: value for key, value in result.items() if key not in hidden})
    print(metrics["out_of_scope"])


if __name__ == "__main__":
    main()
