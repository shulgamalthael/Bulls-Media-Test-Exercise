"""Text normalisation, applied identically in training and inference."""

import re

_PLACEHOLDER = re.compile(r"\{\{\s*(.*?)\s*\}\}")
_IDENTIFIER = re.compile(r"\b[a-z]{2,8}[-_]\w*\d\w*|#?\b\d[\w.,:/-]*", re.IGNORECASE)
_NOT_TEXT = re.compile(r"[^\w'$€£]+")
_NUMERIC_PLACEHOLDERS = {"order number", "refund amount", "invoice number", "account number"}

NUMBER_TOKEN = "numtoken"


def normalize_text(text: str) -> str:
    """Lower-case and replace identifiers, amounts and dataset placeholders with one token.

    Specific numbers carry no intent, and replacing them stops the model memorising them.
    """

    def placeholder(match: re.Match[str]) -> str:
        return f" {NUMBER_TOKEN} " if match[1].lower() in _NUMERIC_PLACEHOLDERS else " "

    text = _PLACEHOLDER.sub(placeholder, text.replace("\u2019", "'"))
    text = _IDENTIFIER.sub(f" {NUMBER_TOKEN} ", text)
    return " ".join(_NOT_TEXT.sub(" ", text.lower()).split())
