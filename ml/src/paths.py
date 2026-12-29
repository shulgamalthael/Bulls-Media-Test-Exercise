"""Locations shared by the offline pipelines. The inference service does not use DATA_DIR."""

import os
from pathlib import Path

ML_DIR = Path(__file__).resolve().parents[1]
MODELS_DIR = ML_DIR / "models"
DATA_DIR = Path(os.environ.get("DATA_DIR", ML_DIR.parent / "data"))
DATASET_PATH = DATA_DIR / "processed" / "dataset.jsonl"
OUT_OF_SCOPE_PATH = DATA_DIR / "processed" / "out_of_scope.jsonl"
DEVELOPMENT_PATH = DATA_DIR / "evaluation" / "intent_development.jsonl"
CHALLENGE_PATH = DATA_DIR / "evaluation" / "intent_challenge.jsonl"
TEMPLATES_PATH = DATA_DIR / "synthetic" / "intent_templates.json"
