"""Expands the hand-written templates for intents and phrasings the public data lacks."""

import json
import random
import re

import pandas as pd

from src.paths import TEMPLATES_PATH

_SLOT = re.compile(r"\{(\w+)\}")


def expand_templates(variants: int, seed: int) -> pd.DataFrame:
    spec = json.loads(TEMPLATES_PATH.read_text(encoding="utf-8"))
    slots: dict[str, list[str]] = spec["slots"]
    rng = random.Random(seed)
    rows = []
    for intent, templates in spec["templates"].items():
        for number, template in enumerate(templates):
            texts = {
                _SLOT.sub(lambda match: rng.choice(slots[match[1]]), template)
                for _ in range(variants)
            }
            for index, text in enumerate(sorted(texts)):
                rows.append(
                    {
                        "source": "synthetic",
                        "source_id": f"synthetic:{intent}:{number}:{index}",
                        "source_label": intent,
                        "text": text,
                        "template": f"{intent}:{number}",
                    }
                )
    return pd.DataFrame(rows)
