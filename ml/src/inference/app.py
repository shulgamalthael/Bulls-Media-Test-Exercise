"""HTTP API of the ML service."""

import json
import logging
import re
import sys
import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Annotated, Any, Literal

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from src.inference.model import IntentModel, load_model, model_dir

REQUEST_ID_HEADER = "x-request-id"
SAFE_REQUEST_ID = re.compile(r"[A-Za-z0-9_-]{8,64}")

logger = logging.getLogger("abol.ml")
logger.setLevel(logging.INFO)
logger.addHandler(logging.StreamHandler(sys.stdout))
logger.propagate = False


class ApiModel(BaseModel):
    model_config = ConfigDict(protected_namespaces=(), extra="forbid")


class HealthResponse(ApiModel):
    model_status: Literal["ready", "not_trained"]
    model_version: str | None


class PredictRequest(ApiModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class Alternative(ApiModel):
    intent: str
    confidence: float


class PredictResponse(ApiModel):
    intent: str
    confidence: float
    low_confidence: bool
    alternatives: list[Alternative]
    model_version: str


class ModelResponse(ApiModel):
    metadata: dict[str, Any]
    metrics: dict[str, Any] | None


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Load the model once per process. A corrupt model stops startup instead of being served."""
    app.state.model = load_model(model_dir())
    yield


app = FastAPI(title="AI Business Operations Lab: ML service", version="0.2.0", lifespan=lifespan)


def resolve_request_id(header: str | None) -> str:
    """Keep a caller's correlation ID only if it is safe to log."""
    if header is not None and SAFE_REQUEST_ID.fullmatch(header):
        return header
    return f"req_{uuid.uuid4()}"


@app.middleware("http")
async def correlate_and_log(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    request_id = resolve_request_id(request.headers.get(REQUEST_ID_HEADER))
    started = time.perf_counter()
    response = await call_next(request)
    response.headers[REQUEST_ID_HEADER] = request_id
    logger.info(
        json.dumps(
            {
                "requestId": request_id,
                "method": request.method,
                "path": request.url.path,
                "statusCode": response.status_code,
                "durationMs": round((time.perf_counter() - started) * 1000, 2),
            }
        )
    )
    return response


def require_model(request: Request) -> IntentModel:
    model: IntentModel | None = request.app.state.model
    if model is None:
        raise HTTPException(status_code=503, detail="No trained model is available")
    return model


@app.get("/health")
def health(request: Request) -> HealthResponse:
    model: IntentModel | None = request.app.state.model
    if model is None:
        return HealthResponse(model_status="not_trained", model_version=None)
    return HealthResponse(model_status="ready", model_version=model.version)


@app.get("/model")
def model_info(request: Request) -> ModelResponse:
    model = require_model(request)
    return ModelResponse(metadata=model.metadata, metrics=model.metrics)


@app.post("/predict")
def predict(request: Request, body: PredictRequest) -> PredictResponse:
    model = require_model(request)
    result = model.predict(body.text)
    return PredictResponse(
        intent=result.intent,
        confidence=round(result.confidence, 4),
        low_confidence=result.low_confidence,
        alternatives=[
            Alternative(intent=name, confidence=round(value, 4))
            for name, value in result.alternatives
        ],
        model_version=model.version,
    )
