"""Loading and querying the trained classifier."""

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import sklearn
from sklearn.pipeline import Pipeline

from src.paths import MODELS_DIR

MODEL_VERSION = "1.1.0"
ALTERNATIVES = 3


def apply_temperature(probabilities: np.ndarray, temperature: float) -> np.ndarray:
    """Temperature scaling: changes how confident the model is, never its ranking."""
    logits = np.log(np.clip(probabilities, 1e-12, 1.0)) / temperature
    scaled = np.exp(logits - logits.max(axis=1, keepdims=True))
    return np.asarray(scaled / scaled.sum(axis=1, keepdims=True))


def model_dir() -> Path:
    return MODELS_DIR / MODEL_VERSION


@dataclass(frozen=True)
class Prediction:
    intent: str
    confidence: float
    low_confidence: bool
    alternatives: list[tuple[str, float]]


class IntentModel:
    def __init__(
        self, pipeline: Pipeline, metadata: dict[str, Any], metrics: dict[str, Any] | None
    ) -> None:
        self._pipeline = pipeline
        self.metadata = metadata
        self.metrics = metrics

    @property
    def version(self) -> str:
        return str(self.metadata["model_version"])

    @property
    def threshold(self) -> float:
        return float(self.metadata["confidence_threshold"])

    @property
    def classes(self) -> np.ndarray:
        return np.asarray(self._pipeline.classes_, dtype=str)

    def probabilities(self, texts: list[str]) -> np.ndarray:
        raw = np.asarray(self._pipeline.predict_proba(texts), dtype=np.float64)
        return apply_temperature(raw, float(self.metadata["temperature"]))

    def predict(self, text: str) -> Prediction:
        probabilities = self.probabilities([text])[0]
        ranked = sorted(zip(self.classes, probabilities, strict=True), key=lambda pair: -pair[1])
        intent, confidence = str(ranked[0][0]), float(ranked[0][1])
        return Prediction(
            intent=intent,
            confidence=confidence,
            low_confidence=confidence < self.threshold,
            alternatives=[(str(name), float(p)) for name, p in ranked[1 : 1 + ALTERNATIVES]],
        )


def load_model(directory: Path, *, with_metrics: bool = True) -> IntentModel | None:
    """Return None if no model was trained; raise if one exists but cannot be trusted.

    A joblib file runs code when loaded, so its checksum is verified first.
    """
    artifact, metadata_path = directory / "model.joblib", directory / "model.json"
    if not artifact.exists() and not metadata_path.exists():
        return None
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    if hashlib.sha256(artifact.read_bytes()).hexdigest() != metadata["artifact_sha256"]:
        raise ValueError("Model file does not match the checksum in its metadata")
    if metadata["scikit_learn_version"] != sklearn.__version__:
        raise ValueError("Model was trained with a different scikit-learn version")
    metrics_path = directory / "metrics.json"
    metrics = None
    if with_metrics and metrics_path.exists():
        metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    if metrics is not None and metrics["artifact_sha256"] != metadata["artifact_sha256"]:
        raise ValueError("Metrics were computed for a different model; run the evaluation again")
    return IntentModel(joblib.load(artifact), metadata, metrics)
