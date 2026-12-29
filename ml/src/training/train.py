"""Trains the intent classifier.

Settings are chosen on the hand-written development set, because the templated validation
split is too easy to tell them apart. The test split and challenge set are not read here.
"""

import hashlib
import json
from datetime import UTC, datetime
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from scipy.optimize import minimize_scalar
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, log_loss
from sklearn.pipeline import FeatureUnion, Pipeline

from src.inference.model import MODEL_VERSION, apply_temperature, model_dir
from src.paths import DATASET_PATH, DEVELOPMENT_PATH
from src.preprocessing.text import normalize_text

SEED = 20260101
ALPHA_GRID = (0.3, 1.0, 3.0, 10.0)  # L2 strength
SYNTHETIC_WEIGHT_GRID = (1.0, 4.0, 10.0)  # the only naturally worded data for most intents
# Below the resulting confidence threshold the agent must ask or fall back.
TARGET_ACCURACY_WHEN_CONFIDENT = 0.9
WORD_FEATURES: dict[str, Any] = {"ngram_range": (1, 2), "min_df": 2, "max_features": 30000}
CHAR_FEATURES: dict[str, Any] = {"ngram_range": (3, 5), "min_df": 3, "max_features": 50000}


def build_pipeline(alpha: float) -> Pipeline:
    common: dict[str, Any] = {
        "preprocessor": normalize_text,
        "sublinear_tf": True,
        "dtype": np.float32,
    }
    return Pipeline(
        [
            (
                "features",
                FeatureUnion(
                    [
                        (
                            "words",
                            TfidfVectorizer(token_pattern=r"[^\s]+", **WORD_FEATURES, **common),
                        ),
                        ("chars", TfidfVectorizer(analyzer="char_wb", **CHAR_FEATURES, **common)),
                    ]
                ),
            ),
            (
                "classifier",
                LogisticRegression(
                    alpha=alpha, class_weight="balanced", max_iter=1000, random_state=SEED
                ),
            ),
        ]
    )


def fit_temperature(pipeline: Pipeline, development: pd.DataFrame) -> float:
    """Match confidence to accuracy on natural wording; strong regularisation understates it."""
    raw = np.asarray(pipeline.predict_proba(development["text"]), dtype=np.float64)

    def loss(log_temperature: float) -> float:
        scaled = apply_temperature(raw, float(np.exp(log_temperature)))
        return float(log_loss(development["intent"], scaled, labels=pipeline.classes_))

    result = minimize_scalar(loss, bounds=(np.log(0.05), np.log(5.0)), method="bounded")
    return round(float(np.exp(result.x)), 4)


def choose_threshold(confidence: np.ndarray, correct: np.ndarray, target: float) -> float:
    """Lowest threshold (in steps of 0.01) whose accepted predictions reach the target accuracy."""
    for step in range(100):
        accepted = confidence >= step / 100
        if accepted.any() and correct[accepted].mean() >= target:
            return step / 100
    raise ValueError("No threshold reaches the target accuracy")


def main() -> None:
    data = pd.read_json(DATASET_PATH, lines=True)
    train, validation = data[data["split"] == "train"], data[data["split"] == "validation"]

    development_all = pd.read_json(DEVELOPMENT_PATH, lines=True)
    development = development_all.dropna(subset=["intent"])

    def macro_f1(pipeline: Pipeline, part: pd.DataFrame) -> float:
        predicted = pipeline.predict(part["text"])
        return round(float(f1_score(part["intent"], predicted, average="macro")), 4)

    def fit(alpha: float, synthetic_weight: float) -> tuple[dict[str, float], Pipeline]:
        weights = np.where(train["source"] == "synthetic", synthetic_weight, 1.0)
        pipeline = build_pipeline(alpha)
        pipeline.fit(train["text"], train["intent"], classifier__sample_weight=weights)
        result = {
            "alpha": alpha,
            "synthetic_weight": synthetic_weight,
            "development_macro_f1": macro_f1(pipeline, development),
            "validation_macro_f1": macro_f1(pipeline, validation),
        }
        return result, pipeline

    candidates = joblib.Parallel(n_jobs=4)(
        joblib.delayed(fit)(alpha, weight)
        for alpha in ALPHA_GRID
        for weight in SYNTHETIC_WEIGHT_GRID
    )
    best, pipeline = max(
        candidates,
        key=lambda item: (item[0]["development_macro_f1"], item[0]["validation_macro_f1"]),
    )

    temperature = fit_temperature(pipeline, development)
    # Includes out-of-scope messages, which count as wrong whenever they are accepted.
    scaled = apply_temperature(
        np.asarray(pipeline.predict_proba(development_all["text"]), dtype=np.float64), temperature
    )
    correct = pipeline.classes_[scaled.argmax(axis=1)] == development_all["intent"].to_numpy()
    threshold = choose_threshold(scaled.max(axis=1), correct, TARGET_ACCURACY_WHEN_CONFIDENT)

    directory = model_dir()
    directory.mkdir(parents=True, exist_ok=True)
    artifact = directory / "model.joblib"
    joblib.dump(pipeline, artifact, compress=3)
    metadata = {
        "model_version": MODEL_VERSION,
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "algorithm": "TF-IDF (words and characters) with multinomial logistic regression",
        "scikit_learn_version": sklearn.__version__,
        "artifact_sha256": hashlib.sha256(artifact.read_bytes()).hexdigest(),
        "dataset_sha256": hashlib.sha256(DATASET_PATH.read_bytes()).hexdigest(),
        "intents": sorted(train["intent"].unique()),
        "training_samples": len(train),
        "confidence_threshold": threshold,
        "temperature": temperature,
        "configuration": {
            "seed": SEED,
            "class_weight": "balanced",
            "target_accuracy_when_confident": TARGET_ACCURACY_WHEN_CONFIDENT,
            "word_features": WORD_FEATURES,
            "char_features": CHAR_FEATURES,
            "selected": best,
            "candidates": [result for result, _ in candidates],
        },
    }
    (directory / "model.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print("temperature", temperature, "threshold", threshold)
    print(json.dumps(metadata["configuration"], indent=1), artifact.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
