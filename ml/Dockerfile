FROM python:3.13-slim AS base
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

FROM base AS dev
COPY requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY . .
CMD ["sh", "-c", "ruff check . && ruff format --check . && mypy && pytest -q"]

FROM base AS runtime
RUN useradd --system --no-create-home app
COPY src ./src
# The trained model ships in the image: nothing is trained or downloaded at startup.
COPY models ./models
USER app
EXPOSE 8000
# Hosting platforms assign the port through PORT.
CMD ["sh", "-c", "exec uvicorn src.inference.app:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
