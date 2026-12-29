import shutil
from pathlib import Path

import numpy as np
import pytest

from src.inference.model import apply_temperature, load_model, model_dir
from src.taxonomy import INTENTS
from src.training.train import choose_threshold


def test_shipped_model_covers_the_taxonomy_and_has_matching_metrics() -> None:
    model = load_model(model_dir())
    assert model is not None
    assert set(model.classes) == set(INTENTS)
    assert model.metrics is not None
    assert {"train", "validation", "test", "development", "challenge"} == set(
        model.metrics["splits"]
    )


def test_missing_model_is_not_an_error(tmp_path: Path) -> None:
    assert load_model(tmp_path) is None


def test_tampered_model_is_refused_before_loading(tmp_path: Path) -> None:
    shutil.copytree(model_dir(), tmp_path / "copy")
    with (tmp_path / "copy" / "model.joblib").open("ab") as artifact:
        artifact.write(b"x")
    with pytest.raises(ValueError, match="checksum"):
        load_model(tmp_path / "copy")


def test_temperature_keeps_the_ranking() -> None:
    raw = np.array([[0.3, 0.5, 0.2]])
    sharp = apply_temperature(raw, 0.5)
    assert np.isclose(sharp.sum(), 1.0)
    assert sharp.max() > raw.max()
    assert (np.argsort(sharp) == np.argsort(raw)).all()
    assert np.allclose(apply_temperature(raw, 1.0), raw)


def test_threshold_is_the_lowest_that_reaches_the_target() -> None:
    confidence = np.array([0.2, 0.4, 0.6, 0.8])
    correct = np.array([False, True, True, True])
    assert choose_threshold(confidence, correct, 0.9) == 0.21
    with pytest.raises(ValueError, match="No threshold"):
        choose_threshold(confidence, np.zeros(4, dtype=bool), 0.9)
