import pandas as pd
import pytest

from src.preprocessing.build import MAX_PER_SOURCE_AND_INTENT, clean
from src.preprocessing.grouping import group_near_duplicates, resembling
from src.preprocessing.sources import validate_labels
from src.preprocessing.synthetic import expand_templates
from src.preprocessing.text import normalize_text
from src.preprocessing.validate import COLUMNS, find_problems
from src.taxonomy import EXCLUDED, INTENTS, MAPPED


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Where is ORD-2044?", "where is numtoken"),
        ("cancel order {{Order Number}} NOW", "cancel order numtoken now"),
        ("shipping to {{Delivery City}}", "shipping to"),
        ("I paid $29.99 for pay_1001", "i paid $ numtoken for numtoken"),
        ("I can\u2019t log in!!", "i can't log in"),
    ],
)
def test_normalize_text(text: str, expected: str) -> None:
    assert normalize_text(text) == expected


def test_every_source_label_has_exactly_one_decision() -> None:
    for name, mapping in MAPPED.items():
        assert not mapping.keys() & EXCLUDED[name].keys()
        assert set(mapping.values()) <= set(INTENTS)


def test_new_or_missing_source_labels_are_errors() -> None:
    known = MAPPED["support_tickets"].keys() | EXCLUDED["support_tickets"].keys()
    validate_labels("support_tickets", set(known))
    with pytest.raises(ValueError, match="undecided"):
        validate_labels("support_tickets", {*known, "surprise"})


def test_clean_removes_conflicts_duplicates_and_empty_rows() -> None:
    frame = pd.DataFrame(
        [
            ("a", "refund order 1", "refund_request"),
            ("a", "Refund order 2!", "refund_request"),
            ("a", "same words here", "refund_request"),
            ("a", "same words here", "order_status"),
            ("a", None, "order_status"),
            ("a", "hi", "order_status"),
        ],
        columns=["source", "text", "intent"],
    )
    result, counts = clean(frame)
    assert result["text"].tolist() == ["refund order 1"]
    assert counts["conflicting_label"] == 2
    assert counts["duplicate"] == 1
    assert counts["missing_or_too_short"] == 2


def test_clean_caps_large_blocks() -> None:
    words = [
        f"word{chr(97 + i % 26)}{chr(97 + i // 26 % 26)}{chr(97 + i // 676)} x" for i in range(1500)
    ]
    result, _ = clean(pd.DataFrame({"source": "a", "text": words, "intent": "order_status"}))
    assert len(result) == MAX_PER_SOURCE_AND_INTENT


def test_near_duplicates_and_templates_share_a_group() -> None:
    texts = ["where is my refund today", "where is my refund todday", "cancel the order", "abc def"]
    groups = group_near_duplicates(texts, [None, None, "t", "t"], 0.8)
    assert groups[0] == groups[1]
    assert groups[2] == groups[3]
    assert groups[0] != groups[2]


def test_resembling_flags_only_close_texts() -> None:
    mask = resembling(["where is my refund now", "cancel my order"], ["where is my refund"], 0.7)
    assert mask.tolist() == [True, False]


def test_templates_are_reproducible_and_cover_every_intent() -> None:
    first, second = expand_templates(3, 1), expand_templates(3, 1)
    assert first.equals(second)
    assert set(first["source_label"]) == set(INTENTS)
    assert not first["text"].str.contains(r"[{}]").any()


def test_validation_detects_leakage() -> None:
    rows = [
        (f"s{i}", "a", f"a:{i}", "l", text, "order_status", group, split)
        for i, (text, group, split) in enumerate(
            [
                ("where is my parcel right now", 1, "train"),
                ("where is my parcel right noww", 2, "test"),
                ("has it been shipped yet", 3, "validation"),
            ]
        )
    ]
    problems = find_problems(pd.DataFrame(rows, columns=COLUMNS))
    assert any("cross splits" in problem for problem in problems)
