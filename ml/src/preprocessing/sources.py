"""Pinned public sources: download, integrity check and schema validation."""

import hashlib
import json
import sys
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd

from src.paths import DATA_DIR
from src.taxonomy import EXCLUDED, MAPPED


@dataclass(frozen=True)
class Source:
    name: str
    repo: str
    revision: str
    path: str
    sha256: str
    license: str
    text_column: str
    label_column: str
    description: str

    @property
    def url(self) -> str:
        return f"https://huggingface.co/datasets/{self.repo}/resolve/{self.revision}/{self.path}"

    @property
    def file(self) -> Path:
        return DATA_DIR / "raw" / self.name / Path(self.path).name

    @property
    def metadata_file(self) -> Path:
        return self.file.parent / "metadata.json"


SOURCES = (
    Source(
        name="bitext",
        repo="bitext/Bitext-customer-support-llm-chatbot-training-dataset",
        revision="430d1a89bd93bd1fa23c16f29dd53e73f0087443",
        path="Bitext_Sample_Customer_Support_Training_Dataset_27K_responses-v11.csv",
        sha256="6f81102b0100b97b8468eb04368033a23206bf1fde9d53500d5806ec1001a434",
        license="CDLA-Sharing-1.0",
        text_column="instruction",
        label_column="intent",
        description="Templated customer support requests with injected typos and slang.",
    ),
    Source(
        name="telecom",
        repo="bitext/Bitext-telco-llm-chatbot-training-dataset",
        revision="eacc593a96d75ec6da0887f081ff0dfc442fccab",
        path="bitext-telco-llm-chatbot-training-dataset.csv",
        sha256="0905820a880783d1a00f92d4f519488479f9eefe770cbfb5737f9462135d6c12",
        license="CDLA-Sharing-1.0",
        text_column="instruction",
        label_column="intent",
        description="Templated telecom support requests with injected typos and slang.",
    ),
    Source(
        name="support_tickets",
        repo="cngchis/Support-Ticket-Router-12K-Cleaned",
        revision="9ead84d6777385b987b5a78c83f62333857eb7b0",
        path="processed/clean_dataset.jsonl",
        sha256="baa42588b23ad06ee2759756d624c1bb46d32b5c724256ab0feb99b191286984",
        license="Apache-2.0",
        text_column="text",
        label_column="label",
        description="SaaS support messages with six coarse routing labels.",
    ),
)


def _digest(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def download(source: Source) -> None:
    if (
        source.metadata_file.exists()
        and source.file.exists()
        and _digest(source.file.read_bytes()) == source.sha256
    ):
        print(f"{source.name}: already present")
        return
    with urllib.request.urlopen(source.url, timeout=120) as response:
        content: bytes = response.read()
    if _digest(content) != source.sha256:
        raise ValueError(f"{source.name}: checksum mismatch, refusing to use the download")
    source.file.parent.mkdir(parents=True, exist_ok=True)
    source.file.write_bytes(content)
    metadata = {
        "source": f"https://huggingface.co/datasets/{source.repo}",
        "file": source.path,
        "version": source.revision,
        "sha256": source.sha256,
        "license": source.license,
        "downloaded_on": datetime.now(UTC).date().isoformat(),
        "description": source.description,
        "preprocessing": "See data/README.md; this directory holds the unmodified original",
    }
    source.metadata_file.write_text(json.dumps(metadata, indent=2) + "\n")
    print(f"{source.name}: downloaded {len(content)} bytes")


def validate_labels(name: str, labels: set[str]) -> None:
    """Every label must have been mapped or excluded on purpose, and none may be stale."""
    known = MAPPED[name].keys() | EXCLUDED[name].keys()
    if labels != known:
        raise ValueError(
            f"{name}: undecided labels {sorted(labels - known)}, "
            f"missing labels {sorted(known - labels)}"
        )


def load(source: Source) -> pd.DataFrame:
    """Return columns source, source_id, source_label, text. Raw files are never modified."""
    content = source.file.read_bytes()
    if _digest(content) != source.sha256:
        raise ValueError(f"{source.name}: raw file does not match its pinned checksum")
    if source.file.suffix == ".csv":
        raw = pd.read_csv(source.file)
    else:
        raw = pd.DataFrame(json.loads(line) for line in content.decode().splitlines())
    missing = {source.text_column, source.label_column} - set(raw.columns)
    if missing:
        raise ValueError(f"{source.name}: missing columns {sorted(missing)}")
    validate_labels(source.name, set(raw[source.label_column].dropna()))
    return pd.DataFrame(
        {
            "source": source.name,
            "source_id": [f"{source.name}:{index}" for index in raw.index],
            "source_label": raw[source.label_column],
            "text": raw[source.text_column],
        }
    )


if __name__ == "__main__":
    for item in SOURCES:
        download(item)
    sys.exit(0)
