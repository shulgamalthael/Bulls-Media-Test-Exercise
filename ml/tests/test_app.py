import json
import logging
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from src.inference.app import app, resolve_request_id
from src.inference.model import MODEL_VERSION
from src.taxonomy import INTENTS


@pytest.fixture(scope="module")
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


def test_health_reports_the_loaded_model(client: TestClient) -> None:
    assert client.get("/health").json() == {
        "model_status": "ready",
        "model_version": MODEL_VERSION,
    }


def test_correlation_id_is_echoed_and_logged(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    service_logger = logging.getLogger("abol.ml")
    service_logger.addHandler(caplog.handler)
    try:
        response = client.get("/health", headers={"x-request-id": "trace-12345"})
    finally:
        service_logger.removeHandler(caplog.handler)
    assert response.headers["x-request-id"] == "trace-12345"
    assert json.loads(caplog.messages[-1])["requestId"] == "trace-12345"


@pytest.mark.parametrize("header", [None, "short", "a" * 65, "trace-1234\nforged"])
def test_unsafe_correlation_id_is_replaced(header: str | None) -> None:
    assert resolve_request_id(header).startswith("req_")


def test_predict_returns_ranked_known_intents(client: TestClient) -> None:
    response = client.post("/predict", json={"text": "Where is my refund for order ord_1?"})
    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == "refund_status"
    assert body["model_version"] == MODEL_VERSION
    scores = [body["confidence"], *(item["confidence"] for item in body["alternatives"])]
    assert scores == sorted(scores, reverse=True)
    assert {item["intent"] for item in body["alternatives"]} <= set(INTENTS)


def test_gibberish_is_low_confidence(client: TestClient) -> None:
    assert client.post("/predict", json={"text": "qwxz vbnk"}).json()["low_confidence"] is True


@pytest.mark.parametrize("body", [{}, {"text": "  "}, {"text": "a" * 2001}, {"text": "a", "x": 1}])
def test_invalid_requests_are_rejected(client: TestClient, body: dict[str, object]) -> None:
    assert client.post("/predict", json=body).status_code == 422


def test_without_a_model_the_service_says_so(client: TestClient) -> None:
    loaded, app.state.model = app.state.model, None
    try:
        assert client.get("/health").json()["model_status"] == "not_trained"
        assert client.post("/predict", json={"text": "hello there"}).status_code == 503
        assert client.get("/model").status_code == 503
    finally:
        app.state.model = loaded
